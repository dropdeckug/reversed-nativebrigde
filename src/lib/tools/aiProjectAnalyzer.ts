/**
 * Unzips a project upload and asks the AI gateway (analyze-with-ai) for
 * structured framework / build / engine / plugin metadata — the same
 * pipeline used by the Build flow, so the wizard's results are equally good.
 */
import JSZip from "jszip";

const ANALYZE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analyze-with-ai`;

export interface AIProjectMetadata {
  appName: string;
  description?: string;
  framework: string;
  packageManager?: string;
  hasFavicon?: boolean;
  faviconPath?: string;
  suggestedEngine: string;
  engineReason?: string;
  suggestedPlugins?: string[];
  issues?: { severity: string; message: string; file?: string }[];
  analysisSteps?: { action: string; finding: string }[];
  assurance: "high" | "medium" | "low";
  assuranceMessage: string;
  buildCommand?: string;
  outputDir?: string;
  entryPoint?: string;
}

interface AnalyzeInputs {
  fileList: string[];
  indexHtmlContent: string | null;
  packageJsonContent: string | null;
  totalFiles: number;
  totalSize: string;
}

async function readZip(file: File): Promise<AnalyzeInputs> {
  const zip = await JSZip.loadAsync(file);
  const fileList: string[] = [];
  let packageJsonContent: string | null = null;
  let indexHtmlContent: string | null = null;
  let totalBytes = 0;
  const reads: Promise<void>[] = [];

  zip.forEach((relativePath, entry) => {
    if (entry.dir) return;
    if (relativePath.includes("node_modules/") || relativePath.includes("__MACOSX")) return;
    if (relativePath.split("/").some((p) => p === ".DS_Store")) return;

    fileList.push(relativePath);
    totalBytes += (entry as any)._data?.uncompressedSize ?? 0;

    const lower = relativePath.toLowerCase();
    if (lower.endsWith("/package.json") || lower === "package.json") {
      reads.push(entry.async("string").then((c) => { if (!packageJsonContent) packageJsonContent = c; }));
    }
    if (lower.endsWith("/index.html") || lower === "index.html") {
      reads.push(entry.async("string").then((c) => { if (!indexHtmlContent) indexHtmlContent = c; }));
    }
  });

  await Promise.all(reads);

  const totalSize = totalBytes > 1024 * 1024
    ? `${(totalBytes / (1024 * 1024)).toFixed(1)} MB`
    : `${(totalBytes / 1024).toFixed(1)} KB`;

  return { fileList, indexHtmlContent, packageJsonContent, totalFiles: fileList.length, totalSize };
}

export async function analyzeUploadWithAI(file: File): Promise<AIProjectMetadata> {
  const inputs = await readZip(file);
  return callAnalyze(inputs);
}

export async function analyzeGitRepoWithAI(opts: {
  fileList: string[];
  packageJsonContent: string | null;
  indexHtmlContent: string | null;
}): Promise<AIProjectMetadata> {
  return callAnalyze({
    fileList: opts.fileList,
    packageJsonContent: opts.packageJsonContent,
    indexHtmlContent: opts.indexHtmlContent,
    totalFiles: opts.fileList.length,
    totalSize: `${opts.fileList.length} files`,
  });
}

async function callAnalyze(inputs: AnalyzeInputs): Promise<AIProjectMetadata> {
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
  const resp = await fetch(ANALYZE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      apikey: key,
    },
    body: JSON.stringify(inputs),
  });
  if (!resp.ok) {
    const t = await resp.text().catch(() => "");
    let detail = t.slice(0, 240);
    try {
      const j = JSON.parse(t);
      if (j?.error) detail = typeof j.error === "string" ? j.error : JSON.stringify(j.error);
    } catch { /* ignore */ }
    throw new Error(`AI analysis failed (${resp.status}): ${detail}`);
  }
  return resp.json();
}

export const frameworkIconFor = (framework: string): string => {
  const f = (framework || "").toLowerCase();
  if (f.includes("next")) return "next";
  if (f.includes("nuxt")) return "nuxt";
  if (f.includes("svelte")) return "svelte";
  if (f.includes("vue")) return "vue";
  if (f.includes("angular")) return "angular";
  if (f.includes("react")) return "react";
  if (f.includes("vite")) return "vite";
  return "unknown";
};
