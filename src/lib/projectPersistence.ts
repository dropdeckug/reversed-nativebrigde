/**
 * Project Persistence Layer
 * Handles saving/loading project source code and snapshots to/from Supabase Storage.
 */

import { supabase } from "@/integrations/supabase/client";
import JSZip from "jszip";
import type { ProjectFile } from "@/stores/projectStore";

export interface ProjectSnapshot {
  id: string;
  project_id: string;
  user_id: string;
  file_hash: string;
  file_count: number;
  size_kb: number;
  plugin_state: string[];
  config_state: Record<string, unknown>;
  storage_path: string;
  created_at: string;
}

/** Compute a simple hash of project files for diffing */
export function computeFileHash(files: ProjectFile[]): string {
  const flat = flattenForHash(files);
  const content = flat.map(f => `${f.path}:${f.size || 0}`).join("|");
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const chr = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + chr;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function flattenForHash(files: ProjectFile[]): ProjectFile[] {
  const result: ProjectFile[] = [];
  const walk = (nodes: ProjectFile[]) => {
    for (const node of nodes) {
      if (node.type === "file") result.push(node);
      if (node.children) walk(node.children);
    }
  };
  walk(files);
  return result;
}

/** Bundle project files into a ZIP blob */
export async function filesToZip(files: ProjectFile[]): Promise<Blob> {
  const zip = new JSZip();
  const addFiles = (nodes: ProjectFile[]) => {
    for (const node of nodes) {
      if (node.type === "file") {
        if (node.isBinary && node.binaryContent) {
          zip.file(node.path, node.binaryContent);
        } else if (node.content) {
          zip.file(node.path, node.content);
        }
      }
      if (node.children) addFiles(node.children);
    }
  };
  addFiles(files);
  return zip.generateAsync({ type: "blob" });
}

/** Save project source to Supabase Storage + create snapshot record */
export async function persistProject(
  projectId: string,
  files: ProjectFile[],
  plugins: string[],
  config: Record<string, unknown> = {}
): Promise<ProjectSnapshot | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const userId = session.user.id;
  const storagePath = `${userId}/${projectId}/source.zip`;
  const zipBlob = await filesToZip(files);
  const flat = flattenForHash(files);
  const fileHash = computeFileHash(files);
  const sizeKB = Math.round(zipBlob.size / 1024 * 10) / 10;

  // Upload ZIP to project-files bucket
  const { error: uploadError } = await supabase.storage
    .from("project-files")
    .upload(storagePath, zipBlob, { upsert: true });

  if (uploadError) {
    console.error("Failed to upload project files:", uploadError);
    return null;
  }

  // Also update the legacy source_url on projects table
  await supabase.from("projects").update({ source_url: storagePath }).eq("id", projectId);

  // Create snapshot record
  const { data: snapshot, error: snapshotError } = await supabase
    .from("project_snapshots")
    .insert([{
      project_id: projectId,
      user_id: userId,
      file_hash: fileHash,
      file_count: flat.length,
      size_kb: sizeKB,
      plugin_state: plugins as unknown as import("@/integrations/supabase/types").Json,
      config_state: config as unknown as import("@/integrations/supabase/types").Json,
      storage_path: storagePath,
    }])
    .select()
    .single();

  if (snapshotError) {
    console.error("Failed to create snapshot:", snapshotError);
    return null;
  }

  return snapshot as unknown as ProjectSnapshot;
}

/** Get latest snapshot for a project */
export async function getLatestSnapshot(projectId: string): Promise<ProjectSnapshot | null> {
  const { data } = await supabase
    .from("project_snapshots")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data as unknown as ProjectSnapshot | null;
}

/** Download and parse project ZIP from storage */
export async function loadProjectFromStorage(storagePath: string): Promise<Blob | null> {
  // Try project-files bucket first, then build-artifacts as fallback
  let result = await supabase.storage.from("project-files").download(storagePath);
  
  if (result.error) {
    // Fallback: try build-artifacts bucket (legacy)
    result = await supabase.storage.from("build-artifacts").download(storagePath);
  }

  if (result.error || !result.data) {
    console.error("Failed to download project:", result.error);
    return null;
  }

  return result.data;
}
