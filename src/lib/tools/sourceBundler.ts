/**
 * TOOL 6: Source Bundler
 * Bundles user source files into a ZIP, strips unnecessary files,
 * adds config files and icons.
 */

import JSZip from "jszip";

interface FileEntry {
  path: string;
  type: "file" | "folder";
  content?: string;
  isBinary?: boolean;
  binaryContent?: ArrayBuffer;
}

export interface BundleResult {
  zip: Blob;
  fileCount: number;
  sizeKB: number;
  skippedFiles: string[];
  addedConfigs: string[];
}

// Files/dirs to exclude from the bundle
const EXCLUDE_PATTERNS = [
  "node_modules/",
  ".git/",
  ".DS_Store",
  "Thumbs.db",
  ".env.local",
  ".env.production",
  "dist/",
  "build/",
  ".next/",
  ".nuxt/",
  ".output/",
];

function shouldExclude(path: string): boolean {
  return EXCLUDE_PATTERNS.some(p => path.includes(p));
}

export async function bundleSource(
  files: FileEntry[],
  extraFiles?: { path: string; content: string | ArrayBuffer }[]
): Promise<BundleResult> {
  const zip = new JSZip();
  let fileCount = 0;
  const skippedFiles: string[] = [];
  const addedConfigs: string[] = [];

  for (const f of files) {
    if (f.type !== "file") continue;
    if (shouldExclude(f.path)) {
      skippedFiles.push(f.path);
      continue;
    }

    if (f.isBinary && f.binaryContent) {
      zip.file(f.path, f.binaryContent);
    } else if (f.content) {
      zip.file(f.path, f.content);
    }
    fileCount++;
  }

  // Add extra config/generated files
  if (extraFiles) {
    for (const ef of extraFiles) {
      zip.file(ef.path, ef.content);
      addedConfigs.push(ef.path);
    }
  }

  const blob = await zip.generateAsync({ type: "blob" });
  return {
    zip: blob,
    fileCount,
    sizeKB: Math.round(blob.size / 1024 * 10) / 10,
    skippedFiles,
    addedConfigs,
  };
}

export function bundleResultToLogs(result: BundleResult): string[] {
  const logs: string[] = [];
  logs.push(`Bundled ${result.fileCount} source files`);
  logs.push(`ZIP size: ${result.sizeKB} KB`);
  if (result.skippedFiles.length > 0) {
    logs.push(`Skipped ${result.skippedFiles.length} excluded files (node_modules, .git, etc.)`);
  }
  for (const c of result.addedConfigs) logs.push(`+ ${c}`);
  return logs;
}
