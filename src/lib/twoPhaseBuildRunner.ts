/**
 * 2-Phase build runner — triggered from the Action Panel "Build" button.
 *
 * Phase 1 (setup): ZIP source → build-apk action="setup" → poll status.
 * Phase 2 (AI wiring): stream ai-wire-plugins → patch in-memory file tree.
 * Phase 3 (rebuild): re-ZIP modified source → build-apk action="rebuild".
 *
 * Streams progress back through buildStore (thinkingCaption, phaseGroups,
 * ciSteps, isBuildActive, buildButtonState) so the Action Panel updates live.
 */

import JSZip from "jszip";
import { supabase } from "@/integrations/supabase/client";
import { useProjectStore, type ProjectFile } from "@/stores/projectStore";
import { useBuildStore } from "@/stores/buildStore";
import { getSecretsForBuild, loadPluginSecrets, arePluginSecretsComplete } from "@/lib/pluginSecretsService";
import { PLUGIN_NPM_MAP } from "@/lib/generators/pluginMapping";
import { runRepair, isRepairable } from "@/lib/buildRepairRunner";
import { parseBuildError } from "@/lib/tools/buildErrorParser";
import { toast } from "sonner";
import { startRun, updateRun, endRun } from "@/lib/buildRunPersistence";
import { normalizeCapacitor, normalizeResultToLogs } from "@/lib/tools/capacitorNormalizer";
import { wireEdgeToEdge, wiringToLogs } from "@/lib/plugins/edgeToEdge";

/**
 * Resolve a list of internal plugin IDs (e.g. "geo", "camera") to their
 * actual npm package names (e.g. "@capacitor/geolocation"). IDs without a
 * mapping entry are kept as-is so custom packages still flow through.
 */
function resolvePluginNpmNames(ids: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (!id) continue;
    const entry = PLUGIN_NPM_MAP[id];
    const npmName = entry?.npm || (id.startsWith("@") || id.includes("/") ? id : `@capacitor/${id}`);
    if (!seen.has(npmName)) {
      seen.add(npmName);
      out.push(npmName);
    }
  }
  return out;
}

const flatten = (files: ProjectFile[]): ProjectFile[] => {
  const out: ProjectFile[] = [];
  const walk = (nodes: ProjectFile[]) => { for (const n of nodes) { out.push(n); if (n.children) walk(n.children); } };
  walk(files);
  return out;
};

async function bundleSourceZip(files: ProjectFile[]): Promise<{ blob: Blob; base64: string }> {
  const zip = new JSZip();
  for (const f of flatten(files)) {
    if (f.type !== "file") continue;
    if (f.isBinary && f.binaryContent) zip.file(f.path, f.binaryContent);
    else if (f.content) zip.file(f.path, f.content);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const arr = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < arr.byteLength; i += 8192) bin += String.fromCharCode(...arr.subarray(i, i + 8192));
  return { blob, base64: btoa(bin) };
}

/**
 * After a successful Phase 3 build, download GitHub artifacts (apk/aab), unzip,
 * upload to Supabase Storage, and create a `builds` row tied to the project.
 * If an artifact is too large (>50MB inline limit), store the GitHub run URL
 * instead so the user can download directly from GitHub.
 */
async function persistBuildArtifacts(args: {
  projectId: string;
  appName: string;
  packageName: string;
  repoName: string;
  runId: number | null;
  signingMode: "debug" | "release";
}): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Not authenticated");
  const userId = session.user.id;

  // Create the builds row first so we always have a record on the right project
  const { data: buildRow, error: insertErr } = await supabase
    .from("builds")
    .insert({
      user_id: userId,
      project_id: args.projectId,
      app_name: args.appName,
      package_name: args.packageName,
      engine: "capacitor",
      status: "success",
      stage: "Downloading artifacts",
      repo_name: args.repoName,
      repo_url: `https://github.com/${args.repoName}`,
      source_repo_name: args.repoName,
      started_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      build_metadata: { runId: args.runId, signingMode: args.signingMode },
    })
    .select("id")
    .single();
  if (insertErr || !buildRow) throw new Error(insertErr?.message || "Failed to record build");
  const jobId = buildRow.id;

  // Ask edge function for artifacts (or runUrl fallback for >50MB)
  const { data: artifactData, error: dlErr } = await supabase.functions.invoke("build-apk", {
    body: { action: "download", repoName: args.repoName, runId: args.runId },
  });
  if (dlErr || !artifactData) throw new Error(dlErr?.message || "Artifact download failed");

  const runUrl: string | undefined = artifactData.runUrl;
  const updates: { apk_url?: string; aab_url?: string; build_metadata?: any } = {
    build_metadata: { runId: args.runId, signingMode: args.signingMode, runUrl },
  };

  const extractAndUpload = async (
    meta: { base64: string | null; tooLarge?: boolean; runUrl?: string; size?: number } | null,
    ext: "apk" | "aab",
    contentType: string,
  ): Promise<string | undefined> => {
    if (!meta) return undefined;
    // Too large → store the GitHub run URL so user can grab it from GitHub UI
    if (meta.tooLarge || !meta.base64) {
      return meta.runUrl || runUrl;
    }
    try {
      const bin = atob(meta.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const zip = await JSZip.loadAsync(bytes);
      const entry = Object.keys(zip.files).find((n) => n.endsWith(`.${ext}`));
      if (!entry) return undefined;
      const blob = await zip.files[entry].async("blob");
      const path = `${userId}/${jobId}/app.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("build-artifacts")
        .upload(path, blob, { upsert: true, contentType });
      if (upErr) {
        console.warn(`[build] ${ext} upload failed, falling back to runUrl:`, upErr.message);
        return meta.runUrl || runUrl;
      }
      return path;
    } catch (e) {
      console.warn(`[build] ${ext} extract failed:`, e);
      return meta.runUrl || runUrl;
    }
  };

  const apkUrl = await extractAndUpload(artifactData.apk, "apk", "application/vnd.android.package-archive");
  const aabUrl = await extractAndUpload(artifactData.aab, "aab", "application/octet-stream");
  if (apkUrl) updates.apk_url = apkUrl;
  if (aabUrl) updates.aab_url = aabUrl;

  await supabase.from("builds").update(updates as any).eq("id", jobId);
}

async function pollPhaseStatus(repoName: string, runId: number | null, commitSha?: string | null) {
  const buildStore = useBuildStore.getState();
  const maxPolls = 90;
  let poll = 0;
  let lastStepCount = 0;
  let resolvedRunId: number | null = runId;
  let lastDiagnostic: string | null = null;
  while (poll < maxPolls) {
    await new Promise((r) => setTimeout(r, poll < 3 ? 4000 : 8000));
    poll++;
    const { data, error } = await supabase.functions.invoke("build-apk", {
      body: { action: "status", repoName, runId: resolvedRunId, commitSha: commitSha || undefined },
    });
    if (error) { console.error("[build] status invoke error:", error); continue; }
    if (!data) continue;
    if (data.diagnostic && data.diagnostic !== lastDiagnostic) {
      lastDiagnostic = data.diagnostic;
      console.warn("[build] workflow diagnostic:", data.diagnostic);
    }
    if (!resolvedRunId && data.runId) resolvedRunId = data.runId;
    const steps = Array.isArray(data.allSteps) ? data.allSteps : Array.isArray(data.steps) ? data.steps : null;
    if (steps) {
      buildStore.setActiveCiSteps(steps);
      const activeStep = steps.find((s: any) => s.status === "in_progress");
      if (activeStep) buildStore.setThinkingCaption(activeStep.name);
      if (steps.length !== lastStepCount) lastStepCount = steps.length;
    }
    if (data.status === "success") return { success: true, runId: data.runId || resolvedRunId };
    if (data.status === "failure") {
      const ei = data.errorInfo || {};
      const detail = [
        ei.errorType && `${ei.errorType}: ${ei.errorDetail || ""}`.trim(),
        ei.failedStep && `Failed step: ${ei.failedStep}`,
        ei.suggestedFix && `Fix: ${ei.suggestedFix}`,
        data.buildLogs && `\nLogs:\n${String(data.buildLogs).split("\n").slice(-15).join("\n")}`,
        data.runUrl && `\nRun: ${data.runUrl}`,
      ].filter(Boolean).join("\n");
      console.error("[build] GitHub Actions failed:", { errorInfo: ei, runUrl: data.runUrl, buildLogs: data.buildLogs });
      return { success: false, runId: data.runId || resolvedRunId, error: detail || "GitHub Actions failed" };
    }
  }
  return { success: false, runId: resolvedRunId, error: `Build timed out${lastDiagnostic ? ` — ${lastDiagnostic}` : ""}` };
}

interface RunBuildOptions {
  projectId: string;
  appName: string;
  packageName: string;
  signingMode?: "debug" | "release";
  platform?: "android" | "ios";
}

export async function runTwoPhaseBuild(opts: RunBuildOptions) {
  if (opts.platform === "ios") {
    return runIosBuild(opts);
  }
  const projectStore = useProjectStore.getState();
  const buildStore = useBuildStore.getState();

  const { files, enabledPlugins } = projectStore;
  const enabled = Array.from(enabledPlugins);
  const enabledNpm = resolvePluginNpmNames(enabled);

  if (files.length === 0) {
    toast.error("Upload source code before building.");
    return;
  }

  buildStore.setIsBuildActive(true);
  buildStore.setBuildButtonState("validating");
  buildStore.setThinkingCaption("Validating plugin configuration");
  await startRun(opts.projectId);

  // ── Pre-build gate: validate plugin configs ──
  try {
    const savedSecrets = await loadPluginSecrets(opts.projectId);
    const missing: string[] = [];
    for (const pluginId of enabled) {
      if (!arePluginSecretsComplete(pluginId, savedSecrets)) missing.push(pluginId);
    }
    if (missing.length > 0) {
      toast.error(`Plugin config required: ${missing.join(", ")}`, {
        description: "Open the Plugins tab and provide the missing credentials.",
      });
      buildStore.setIsBuildActive(false);
      buildStore.setBuildButtonState("failed");
      buildStore.setThinkingCaption(null);
      endRun("failed", "Plugin config missing");
      return;
    }
  } catch (e) {
    console.warn("Plugin config validation skipped:", e);
  }
  // ── Static-site preflight: synthesize package.json & capacitor config for plain HTML/CSS/JS projects ──
  try {
    const state = useProjectStore.getState();
    const allFiles = flatten(state.files);
    const hasPkg = allFiles.some(f => f.type === "file" && (f.path === "package.json" || f.path.endsWith("/package.json")));
    const hasIndex = allFiles.some(f => f.type === "file" && (f.path === "index.html" || f.path.endsWith("/index.html")));
    if (!hasPkg && hasIndex) {
      buildStore.setThinkingCaption("Static project detected — generating Capacitor scaffold");
      const pkgJson = {
        name: (opts.appName || "static-app").toLowerCase().replace(/[^a-z0-9-]/g, "-"),
        version: "1.0.0",
        private: true,
        scripts: {
          build: "echo 'Static site — no build step'",
        },
        dependencies: {
          "@capacitor/core": "^6.0.0",
          "@capacitor/android": "^6.0.0",
        },
        devDependencies: {
          "@capacitor/cli": "^6.0.0",
        },
      };
      const capConfig = `import type { CapacitorConfig } from '@capacitor/cli';\n\nconst config: CapacitorConfig = {\n  appId: '${opts.packageName}',\n  appName: '${opts.appName}',\n  webDir: 'www',\n};\n\nexport default config;\n`;
      state.addFile("package.json", JSON.stringify(pkgJson, null, 2));
      state.addFile("capacitor.config.ts", capConfig);
      // Move html/css/js under www/ if not already there
      const rootIndex = allFiles.find(f => f.type === "file" && f.path === "index.html");
      if (rootIndex) {
        // Copy top-level static assets into www/
        const staticExt = /\.(html|css|js|png|jpg|jpeg|gif|svg|ico|webp|json|txt|woff2?|ttf|otf|mp4|webm|mp3|wav)$/i;
        for (const f of allFiles) {
          if (f.type !== "file") continue;
          if (f.path.includes("/")) continue; // only root-level
          if (!staticExt.test(f.path)) continue;
          state.addFile(`www/${f.path}`, f.content || "");
        }
      }
      console.info("[static] Injected package.json + capacitor.config.ts + www/ mirror");
    }
  } catch (e) {
    console.warn("Static preflight skipped:", e);
  }


  // ── Phase 0: Capacitor Normalization ──
  // Detect & clean partial Capacitor installs so Phase 1 starts from a known baseline.
  try {
    buildStore.setThinkingCaption("Scanning for prior Capacitor artifacts");
    const norm = normalizeCapacitor(useProjectStore.getState().files, {
      removeFile: (p) => useProjectStore.getState().removeFile(p),
      updateFileContent: (p, c) => useProjectStore.getState().updateFileContent(p, c),
    });
    for (const line of normalizeResultToLogs(norm)) console.info(`[normalize] ${line}`);
    if (norm.state === "partial") {
      toast.success(`Cleaned partial Capacitor install`, {
        description: `${norm.removedFiles.length} files, ${norm.removedDeps.length} deps removed`,
      });
    } else if (norm.state === "fully-configured") {
      buildStore.setThinkingCaption(`Preserving existing Capacitor ${norm.preservedVersion || "config"}`);
    }
  } catch (e) {
    console.warn("Capacitor normalization skipped:", e);
  }

  // ── Phase 1: Setup ──
  buildStore.setBuildButtonState("phase1-setup");
  buildStore.setThinkingCaption("Phase 1: Provisioning Ubuntu runner");

  let phase1Repo: string | null = null;
  let phase1Run: number | null = null;
  try {
    const { base64 } = await bundleSourceZip(useProjectStore.getState().files);
    const { data, error } = await supabase.functions.invoke("build-apk", {
      body: {
        action: "setup",
        projectName: opts.appName,
        appName: opts.appName,
        packageName: opts.packageName,
        plugins: enabledNpm,
        projectZip: base64,
        existingRepoName: buildStore.phase1RepoName || undefined,
      },
    });
    if (error || data?.error) throw new Error(error?.message || data?.error || "Setup failed");
    phase1Repo = data.repoName;
    phase1Run = data.runId || null;
    if (data.diagnostic) console.warn("[build] Phase 1 setup diagnostic:", data.diagnostic);
    buildStore.setPhase1RepoName(phase1Repo);
    updateRun({ phase: "phase1-setup", repo_name: phase1Repo, run_id: phase1Run, commit_sha: data.commitSha || null });
    buildStore.setThinkingCaption("Phase 1: Setting up Node & JDK on runner");
    const result = await pollPhaseStatus(phase1Repo!, phase1Run, data.commitSha);
    if (!result.success) throw new Error(result.error || "Phase 1 failed");
    phase1Run = result.runId || phase1Run;

    // ── Sync GitHub-installed files (android/, package-lock.json, manifest) back to platform ──
    buildStore.setThinkingCaption("Syncing installed files into editor");
    try {
      const { data: srcData } = await supabase.functions.invoke("build-apk", {
        body: { action: "download-phase1-source", repoName: phase1Repo, runId: phase1Run },
      });
      if (srcData?.base64) {
        const bin = atob(srcData.base64);
        const buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        // GitHub artifact downloads as a zip-of-zip; unwrap.
        const outerZip = await JSZip.loadAsync(buf);
        let innerZipFile: JSZip.JSZipObject | null = null;
        outerZip.forEach((_p, entry) => { if (!entry.dir && entry.name.endsWith(".zip")) innerZipFile = entry; });
        const targetZip = innerZipFile
          ? await JSZip.loadAsync(await innerZipFile.async("uint8array"))
          : outerZip;
        const incoming: { path: string; content?: string; binaryContent?: ArrayBuffer; isBinary?: boolean }[] = [];
        const collectPromises: Promise<void>[] = [];
        targetZip.forEach((relPath, entry) => {
          if (entry.dir) return;
          // Skip noise
          if (relPath.includes("node_modules/")) return;
          const ext = relPath.split(".").pop()?.toLowerCase() || "";
          const isText = ["json","ts","tsx","js","jsx","html","css","scss","md","xml","yml","yaml","gradle","properties","kt","java","swift","txt","gitignore","pro","cfg"].includes(ext);
          if (isText) {
            collectPromises.push(entry.async("string").then((c) => { incoming.push({ path: relPath, content: c }); }));
          } else {
            collectPromises.push(entry.async("arraybuffer").then((b) => {
              incoming.push({ path: relPath, content: `[Binary: ${ext}, ${(b.byteLength/1024).toFixed(1)} KB]`, binaryContent: b, isBinary: true });
            }));
          }
        });
        await Promise.all(collectPromises);
        if (incoming.length > 0) {
          projectStore.mergeFiles(incoming);
          const androidCount = incoming.filter(i => i.path.startsWith("android/")).length;
          toast.success(`Synced ${incoming.length} file${incoming.length === 1 ? "" : "s"} from GitHub`, {
            description: androidCount > 0 ? `Includes ${androidCount} android/ files` : undefined,
          });

          // Surface plugin-install outcome from Phase 1 so the user sees
          // exactly which plugins (if any) did not land in package.json.
          try {
            const manifestEntry = incoming.find((i) => i.path === "phase1-manifest.json" || i.path.endsWith("/phase1-manifest.json"));
            if (manifestEntry?.content) {
              const m = JSON.parse(manifestEntry.content);
              const failed: string[] = m.pluginsFailed || [];
              const installed: string[] = m.pluginsInstalled || [];
              if (failed.length > 0) {
                toast.error(`Phase 1: ${failed.length} plugin${failed.length === 1 ? "" : "s"} failed to install`, {
                  description: failed.join(", ") + " — these will be skipped during AI wiring.",
                });
              } else if (installed.length > 0) {
                buildStore.setThinkingCaption(`Phase 1 done — ${installed.length} plugin${installed.length === 1 ? "" : "s"} installed`);
              }
            }
          } catch (e) {
            console.warn("Could not parse phase1-manifest.json:", e);
          }
        }
      }
    } catch (e) {
      console.warn("Phase 1 source sync skipped:", e);
    }
  } catch (err: any) {
    toast.error(`Phase 1 failed: ${err.message || err}`);
    buildStore.setIsBuildActive(false);
    buildStore.setBuildButtonState("failed");
    buildStore.setThinkingCaption(null);
    endRun("failed", String(err?.message || err).slice(0, 240));
    return;
  }

  // ── Phase 1.5: Deterministic plugin wiring (Edge-to-Edge etc.) ──
  // Runs BEFORE the AI wiring step so AI sees a base that already builds.
  if (enabled.includes("edge-to-edge")) {
    try {
      buildStore.setThinkingCaption("Wiring Edge-to-Edge (native + safe-area)");
      const wiring = wireEdgeToEdge(useProjectStore.getState().files);
      for (const line of wiringToLogs(wiring)) console.info(`[edge-to-edge] ${line}`);
      const store = useProjectStore.getState();
      let applied = 0;
      for (const patch of wiring.patches) {
        const existing = flatten(store.files).find((f) => f.path === patch.path);
        if (existing?.content) store.markAiChanged(patch.path, existing.content);
        store.updateFileContent(patch.path, patch.content);
        applied++;
      }
      if (applied > 0) {
        toast.success(`Edge-to-Edge: wired ${applied} file${applied === 1 ? "" : "s"}`, {
          description: "Transparent system bars, safe-area CSS vars, dynamic status-bar icons.",
        });
      }
      for (const w of wiring.warnings) console.warn(`[edge-to-edge] ${w}`);
    } catch (e) {
      console.warn("Edge-to-Edge wiring failed:", e);
    }
  }

  // ── Phase 2: AI Wiring (in-platform, agentic) ──
  buildStore.setBuildButtonState("ai-wiring");
  buildStore.setActiveCiSteps([]);
  buildStore.clearAiTimeline();
  buildStore.setThinkingCaption("AI wiring plugins into your code");

  try {
    // Use the FRESH file tree (post-Phase-1 sync) so the AI sees plugin files just installed.
    const freshFiles = useProjectStore.getState().files;
    const sourceForAI = flatten(freshFiles)
      .filter((f) => f.type === "file" && f.content && !f.isBinary)
      .slice(0, 200)
      .map((f) => ({ path: f.path, content: (f.content || "").slice(0, 8000) }));
    const { textSecrets } = await getSecretsForBuild(opts.projectId).catch(() => ({ textSecrets: {} }));

    // Resolve preferred model from project record
    let model = "google/gemini-3-flash-preview";
    try {
      const { data: proj } = await supabase
        .from("projects")
        .select("preferred_ai_model" as any)
        .eq("id", opts.projectId)
        .maybeSingle();
      if (proj && (proj as any).preferred_ai_model) model = (proj as any).preferred_ai_model;
    } catch {}

    const AI_WIRING_TIMEOUT_MS = 180_000; // 3-minute hard cap so Phase 3 always runs
    const aiAbort = new AbortController();
    const aiTimer = setTimeout(() => aiAbort.abort(), AI_WIRING_TIMEOUT_MS);

    const resp = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-wire-plugins`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify({
          manifest: { framework: projectStore.scanResult?.framework, installedPlugins: enabled },
          sourceFiles: sourceForAI,
          enabledPlugins: enabled,
          pluginConfigs: textSecrets,
          model,
        }),
        signal: aiAbort.signal,
      }
    );

    if (!resp.ok || !resp.body) throw new Error(`AI wiring failed (${resp.status})`);

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let appliedCount = 0;
    let sawDone = false;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n\n")) !== -1) {
          const chunk = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 2);
          if (!chunk.startsWith("data:")) continue;
          const json = chunk.slice(5).trim();
          try {
            const evt = JSON.parse(json);
            if (evt.type === "caption") {
              buildStore.setThinkingCaption(evt.text);
              const id = buildStore.pushAiEvent({ op: "thinking", title: evt.text, status: "active" });
              setTimeout(() => buildStore.completeAiEvent(id), 600);
            } else if (evt.type === "tool") {
              const op = evt.op as "read" | "search" | "edit";
              const title =
                op === "read" ? `Reading ${evt.path}` :
                op === "search" ? `Searching: "${evt.query}" (${evt.count ?? 0})` :
                op === "edit" ? `Editing ${evt.path}` :
                "Working";
              const id = buildStore.pushAiEvent({ op, title, detail: evt.reason, status: "active" });
              setTimeout(() => buildStore.completeAiEvent(id), 400);
            } else if (evt.type === "patch") {
              buildStore.setThinkingCaption(`Editing ${evt.path}`);
            } else if (evt.type === "done") {
              sawDone = true;
              for (const p of evt.patches || []) {
                const existing = flatten(useProjectStore.getState().files).find((f) => f.path === p.path);
                const oldContent = existing?.content || "";
                projectStore.markAiChanged(p.path, oldContent);
                projectStore.updateFileContent(p.path, p.content);
                appliedCount++;
                const eid = buildStore.pushAiEvent({
                  op: "edit",
                  title: `Edited ${p.path.split("/").pop()}`,
                  detail: p.path,
                  status: "done",
                  path: p.path,
                  oldContent,
                  newContent: p.content,
                });
                buildStore.completeAiEvent(eid, "done");
              }
              if (appliedCount > 0) {
                toast.success(`AI wired ${appliedCount} file${appliedCount === 1 ? "" : "s"}`, {
                  description: "Switched to Code view — modified files are highlighted with a green/red diff.",
                });
                try {
                  const url = new URL(window.location.href);
                  url.searchParams.set("section", "code");
                  url.searchParams.set("item", "source-code");
                  window.history.pushState({}, "", url.toString());
                  window.dispatchEvent(new PopStateEvent("popstate"));
                } catch {}
              }
              buildStore.setThinkingCaption(`Proceeding with Phase 3 — ${appliedCount} file${appliedCount === 1 ? "" : "s"} edited`);
            } else if (evt.type === "error") throw new Error(evt.error);
          } catch {
            // ignore parse errors mid-stream
          }
        }
      }
    } finally {
      clearTimeout(aiTimer);
    }
    if (!sawDone) {
      console.warn("AI wiring stream ended without 'done' event — proceeding to Phase 3 anyway.");
      buildStore.setThinkingCaption("AI wiring finished — proceeding with Phase 3");
    }
  } catch (err: any) {
    if (err?.name === "AbortError") {
      toast.warning("AI wiring timed out — continuing to Phase 3.");
    } else {
      console.error("AI wiring error:", err);
      toast.warning(`AI wiring skipped: ${err.message || err}`);
    }
  }

  // ── Phase 2.6: AI Android Native Configuration ──
  // Patches AndroidManifest.xml, MainActivity, styles.xml, strings.xml,
  // app/build.gradle for the enabled plugins. Hard-capped at 3 minutes;
  // failures fall through to Phase 3 (real Gradle will surface real issues).
  try {
    buildStore.setThinkingCaption("AI is configuring Android native files");
    const freshFiles2 = useProjectStore.getState().files;
    const androidPaths = [
      "android/app/src/main/AndroidManifest.xml",
      "android/app/src/main/res/values/styles.xml",
      "android/app/src/main/res/values/strings.xml",
      "android/app/build.gradle",
    ];
    const flat2 = flatten(freshFiles2);
    const mainActivity = flat2.find(
      (f) => f.type === "file" && !f.isBinary &&
        (f.path.endsWith("MainActivity.java") || f.path.endsWith("MainActivity.kt"))
    );
    const pickedFiles = flat2.filter(
      (f) => f.type === "file" && !f.isBinary && f.content && androidPaths.includes(f.path)
    );
    if (mainActivity) pickedFiles.push(mainActivity);

    if (pickedFiles.length === 0) {
      console.info("[phase2.6] No android/ files present yet — skipping native config.");
    } else {
      const androidFiles = pickedFiles.map((f) => ({ path: f.path, content: f.content || "" }));

      // Resolve preferred model (fast Pro default for Android config)
      let androidModel = "google/gemini-3.1-pro-preview";
      try {
        const { data: proj } = await supabase
          .from("projects")
          .select("preferred_ai_model" as any)
          .eq("id", opts.projectId)
          .maybeSingle();
        if (proj && (proj as any).preferred_ai_model) androidModel = (proj as any).preferred_ai_model;
      } catch {}

      const ANDROID_TIMEOUT_MS = 180_000;
      const aAbort = new AbortController();
      const aTimer = setTimeout(() => aAbort.abort(), ANDROID_TIMEOUT_MS);

      const resp = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-configure-android`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify({
            androidFiles,
            enabledPlugins: enabled,
            appName: opts.appName,
            packageName: opts.packageName,
            model: androidModel,
          }),
          signal: aAbort.signal,
        }
      );

      if (resp.ok && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let abuf = "";
        let aApplied = 0;
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            abuf += decoder.decode(value, { stream: true });
            let idx;
            while ((idx = abuf.indexOf("\n\n")) !== -1) {
              const chunk = abuf.slice(0, idx).trim();
              abuf = abuf.slice(idx + 2);
              if (!chunk.startsWith("data:")) continue;
              try {
                const evt = JSON.parse(chunk.slice(5).trim());
                if (evt.type === "caption") {
                  buildStore.setThinkingCaption(evt.text);
                  const id = buildStore.pushAiEvent({ op: "thinking", title: evt.text, status: "active" });
                  setTimeout(() => buildStore.completeAiEvent(id), 600);
                } else if (evt.type === "tool" && evt.op === "edit") {
                  const id = buildStore.pushAiEvent({ op: "edit", title: `Editing ${evt.path}`, detail: evt.reason, status: "active" });
                  setTimeout(() => buildStore.completeAiEvent(id), 400);
                } else if (evt.type === "done") {
                  for (const p of evt.patches || []) {
                    const existing = flatten(useProjectStore.getState().files).find((f) => f.path === p.path);
                    const oldContent = existing?.content || "";
                    projectStore.markAiChanged(p.path, oldContent);
                    projectStore.updateFileContent(p.path, p.content);
                    aApplied++;
                    const eid = buildStore.pushAiEvent({
                      op: "edit",
                      title: `Edited ${p.path.split("/").pop()}`,
                      detail: p.path,
                      status: "done",
                      path: p.path,
                      oldContent,
                      newContent: p.content,
                    });
                    buildStore.completeAiEvent(eid, "done");
                  }
                  if (aApplied > 0) {
                    toast.success(`AI configured ${aApplied} Android file${aApplied === 1 ? "" : "s"}`);
                  }
                } else if (evt.type === "error") {
                  console.warn("[phase2.6] AI Android config error:", evt.error);
                }
              } catch { /* ignore parse */ }
            }
          }
        } finally {
          clearTimeout(aTimer);
        }
      } else {
        console.warn("[phase2.6] ai-configure-android returned non-OK:", resp.status);
      }
    }
  } catch (err: any) {
    if (err?.name === "AbortError") {
      toast.warning("Android config timed out — continuing to Phase 3.");
    } else {
      console.warn("[phase2.6] Android config skipped:", err);
    }
  }



  // ── Phase 3: Rebuild on GitHub Actions (cache reused) ──
  buildStore.setBuildButtonState("phase2-build");
  buildStore.setThinkingCaption("Phase 3: Verifying build prerequisites");
  buildStore.setActiveCiSteps([]);

  try {
    const updatedFiles = useProjectStore.getState().files;

    // ── Pre-Phase-3 verification: plugin install + signing-key awareness ──
    const flatList = flatten(updatedFiles);
    const pkgFile = flatList.find((f) => f.path === "package.json" || f.path.endsWith("/package.json"));
    let pkgJson: any = null;
    try { pkgJson = pkgFile?.content ? JSON.parse(pkgFile.content) : null; } catch { pkgJson = null; }
    const installed = new Set<string>([
      ...Object.keys(pkgJson?.dependencies || {}),
      ...Object.keys(pkgJson?.devDependencies || {}),
    ]);
    const missingPlugins = enabledNpm.filter((npmName) => !installed.has(npmName));
    if (missingPlugins.length > 0) {
      console.warn("Phase 3 verification: plugins enabled but not in package.json:", missingPlugins);
      toast.warning(`Phase 3 warning: ${missingPlugins.length} plugin${missingPlugins.length === 1 ? "" : "s"} not in package.json — relying on Phase 1 install cache.`, {
        description: missingPlugins.slice(0, 4).join(", "),
      });
    }

    // ── Pre-flight: deterministic alias rewrites only (no blocking scan) ──
    // Our regex-based "unresolved import" scan produced too many false positives
    // (Vite aliases, subpath exports, type-only imports, monorepo packages,
    // virtual modules). We now trust GitHub's `npm ci` + `npm run build` as the
    // source of truth and rely on the post-Phase-3 AI repair loop (which has
    // real build logs) to fix real failures. We still auto-rewrite known stale
    // packages here because that transformation is deterministic and safe.
    const NODE_BUILTINS = new Set(["fs","path","os","crypto","http","https","url","util","stream","events","buffer","child_process","zlib","net","tls","querystring","assert"]);
    const importRe = /(?:import\s+(?:[\s\S]*?)from\s*|require\s*\(\s*)["']([^"']+)["']/g;
    const ALIAS_REWRITES: Record<string, { npm: string; namedRewrite?: Array<[RegExp, string]> }> = {
      "@codetrix-studio/capacitor-google-auth": {
        npm: "@capawesome/capacitor-google-sign-in",
        namedRewrite: [
          [/\bGoogleAuth\b/g, "GoogleSignIn"],
          [/GoogleSignIn\.initialize\(\s*\{([^}]*?)scopes\s*:[^,}]+,?/g, "GoogleSignIn.initialize({$1"],
        ],
      },
    };

    const isScannableSource = (p: string) =>
      !p.includes("node_modules/") &&
      !p.startsWith("supabase/functions/") &&
      !p.startsWith("android/") &&
      !p.startsWith("ios/") &&
      !p.startsWith("dist/") &&
      !p.startsWith("build/") &&
      !p.startsWith("www/") &&
      !p.startsWith(".next/") &&
      !p.includes("/assets/public/") &&
      !/\.min\.(js|mjs|cjs)$/.test(p);

    const sourceFiles = flatList.filter((f) =>
      f.type === "file" && !f.isBinary && f.content &&
      /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(f.path) &&
      isScannableSource(f.path)
    );
    let rewriteCount = 0;
    const notInPackageJson = new Set<string>();

    for (const f of sourceFiles) {
      let content = f.content!;
      let changed = false;
      const matches = [...content.matchAll(importRe)];
      for (const m of matches) {
        const spec = m[1];
        if (!spec || spec.startsWith(".") || spec.startsWith("/") || spec.startsWith("@/") || NODE_BUILTINS.has(spec)) continue;
        const parts = spec.split("/");
        const pkg = spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
        if (installed.has(pkg)) continue;
        const alias = ALIAS_REWRITES[pkg];
        if (alias && installed.has(alias.npm)) {
          content = content.split(`"${spec}"`).join(`"${alias.npm}"`).split(`'${spec}'`).join(`'${alias.npm}'`);
          for (const [re, repl] of alias.namedRewrite || []) content = content.replace(re, repl);
          changed = true;
          rewriteCount++;
          console.info(`[phase3] Rewrote ${pkg} → ${alias.npm} in ${f.path}`);
        } else {
          notInPackageJson.add(pkg);
        }
      }
      if (changed) useProjectStore.getState().updateFileContent(f.path, content);
    }

    if (rewriteCount > 0) {
      toast.success(`Auto-fixed ${rewriteCount} stale import${rewriteCount === 1 ? "" : "s"}`, {
        description: "Rewrote unmaintained packages to their stable replacements.",
      });
    }

    if (notInPackageJson.size > 0) {
      // Non-blocking — let GitHub's real build decide. Vite aliases, subpath
      // exports, type-only imports, and monorepo packages frequently look
      // "unresolved" to our regex but resolve fine at build time.
      console.info(
        `[phase3] ${notInPackageJson.size} import(s) not found in package.json — relying on GitHub install / Phase 1 cache:`,
        [...notInPackageJson]
      );
    }


    // Signing-key awareness: if a release build was requested but no keystore exists, fall back to debug.
    let effectiveSigningMode = opts.signingMode || "debug";
    if (effectiveSigningMode === "release") {
      try {
        const { data: keystores } = await supabase
          .from("keystores")
          .select("id")
          .eq("project_id", opts.projectId)
          .limit(1);
        if (!keystores || keystores.length === 0) {
          toast.warning("No release keystore found — building a debug APK instead.", {
            description: "Add a keystore in Project Settings to build a release-signed APK.",
          });
          effectiveSigningMode = "debug";
        }
      } catch (e) {
        console.warn("Keystore lookup failed, defaulting to debug:", e);
        effectiveSigningMode = "debug";
      }
    }

    buildStore.setThinkingCaption("Phase 3: Building APK on GitHub");
    const { base64 } = await bundleSourceZip(updatedFiles);

    // Pull plugin file secrets (e.g. google-services.json) and inline them in the rebuild request
    let pluginConfigFiles: { path: string; contentBase64: string }[] = [];
    try {
      const { fileSecrets } = await getSecretsForBuild(opts.projectId);
      for (const fs of fileSecrets) {
        const { data: blob } = await supabase.storage.from("build-artifacts").download(fs.storagePath);
        if (!blob) continue;
        const ab = await blob.arrayBuffer();
        const bytes = new Uint8Array(ab);
        let bin = "";
        for (let i = 0; i < bytes.byteLength; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
        const targetPath = fs.key === "google-services.json" ? "google-services.json"
          : fs.key === "GoogleService-Info.plist" ? "GoogleService-Info.plist"
          : fs.storagePath.split("/").pop() || fs.key;
        pluginConfigFiles.push({ path: targetPath, contentBase64: btoa(bin) });
      }
    } catch (e) {
      console.warn("Could not attach plugin config files:", e);
    }

    // ── Phase 3 invoke + poll, with one AI-repair retry on code-level failures ──
     const invokeAndPoll = async (zipBase64: string) => {
      const { data, error } = await supabase.functions.invoke("build-apk", {
        body: {
          action: "rebuild",
          repoName: phase1Repo,
          projectZip: zipBase64,
          appName: opts.appName,
          packageName: opts.packageName,
          signingMode: effectiveSigningMode,
          plugins: enabledNpm,
          pluginConfigFiles,
        },
      });
      if (error || data?.error) throw new Error(error?.message || data?.error || "Rebuild failed");
      if (data.diagnostic) console.warn("[build] Phase 3 rebuild diagnostic:", data.diagnostic);
      const result = await pollPhaseStatus(data.repoName, data.runId || null, data.commitSha);
      return result;
    };

    let result = await invokeAndPoll(base64);
    const MAX_PHASE3_REPAIRS = 3;
    let repairAttempt = 0;
    while (!result.success && repairAttempt < MAX_PHASE3_REPAIRS) {
      const failingStep = useBuildStore.getState().activeCiSteps.find((s: any) => s.conclusion === "failure");
      const excerpt = failingStep?.logExcerpt || "";
      const fullErr = (result.error || "Phase 3 failed") + (excerpt ? `\n\nFailing step: ${failingStep?.name}\n${excerpt}` : "");

      const parsed = parseBuildError([excerpt, result.error || ""], fullErr);
      if (!isRepairable(parsed)) {
        // Not auto-fixable — surface the error and stop (do NOT restart from Phase 1).
        throw new Error(fullErr);
      }

      repairAttempt++;
      toast.info(`Phase 3 failed — AI repair attempt ${repairAttempt}/${MAX_PHASE3_REPAIRS}…`, {
        description: parsed?.title?.slice(0, 120),
      });
      buildStore.setBuildButtonState("ai-wiring");
      const repair = await runRepair(fullErr, [excerpt, result.error || ""], {
        phaseName: `Phase 3 rebuild (attempt ${repairAttempt})`,
      });
      if (!repair.patched) {
        throw new Error(fullErr);
      }
      buildStore.setBuildButtonState("phase2-build");
      buildStore.setThinkingCaption(`Retrying Phase 3 with AI patches (attempt ${repairAttempt}/${MAX_PHASE3_REPAIRS})…`);
      const refreshed = useProjectStore.getState().files;
      const { base64: retryBase64 } = await bundleSourceZip(refreshed);
      buildStore.setActiveCiSteps([]);
      result = await invokeAndPoll(retryBase64);
    }
    if (!result.success) {
      throw new Error(result.error || "Phase 3 failed after maximum AI repair attempts");
    }


    buildStore.setBuildButtonState("ready");
    updateRun({ phase: "ready" });
    buildStore.setThinkingCaption("Downloading artifacts from GitHub…");

    // ── Post-success: download artifacts, unzip, upload to storage, persist builds row ──
    try {
      await persistBuildArtifacts({
        projectId: opts.projectId,
        appName: opts.appName,
        packageName: opts.packageName,
        repoName: phase1Repo,
        runId: result.runId || null,
        signingMode: effectiveSigningMode,
      });
      toast.success("Build finished. Artifacts saved — open the Builds tab to download.");
    } catch (e: any) {
      console.error("[build] artifact persistence failed:", e);
      toast.warning("Build succeeded but saving artifacts failed.", {
        description: String(e?.message || e).slice(0, 200),
      });
    }
    buildStore.setThinkingCaption("Build complete");
    endRun("success");
  } catch (err: any) {
    const detail = String(err.message || err);
    toast.error(`Phase 3 failed: ${detail.slice(0, 240)}`, {
      description: detail.length > 240 ? "See the action panel for the full failing-step log." : undefined,
    });
    buildStore.setBuildButtonState("failed");
    buildStore.setThinkingCaption(null);
    endRun("failed", detail.slice(0, 240));
  } finally {
    buildStore.setIsBuildActive(false);
    setTimeout(() => buildStore.setThinkingCaption(null), 4000);
  }
}

/**
 * iOS build pipeline. Runs on GitHub Actions macOS runners via the `build-ios`
 * edge function. Debug mode builds an unsigned Simulator .app; Release mode
 * expects GH Actions secrets (IOS_CERT_P12_BASE64, IOS_CERT_PASSWORD,
 * IOS_PROVISIONING_PROFILE_BASE64, IOS_TEAM_ID) and produces a signed .ipa.
 */
async function pollIosStatus(repoName: string) {
  const buildStore = useBuildStore.getState();
  const maxPolls = 120;
  for (let poll = 0; poll < maxPolls; poll++) {
    await new Promise((r) => setTimeout(r, poll < 3 ? 4000 : 8000));
    const { data, error } = await supabase.functions.invoke("build-ios", {
      body: { action: "status", repoName },
    });
    if (error || !data) continue;
    if (Array.isArray(data.logs)) {
      const active = data.logs.find((l: string) => l.startsWith("⟳"));
      if (active) buildStore.setThinkingCaption(active.replace(/^⟳\s*/, "").slice(0, 50));
    }
    if (data.status === "success") return { success: true, runId: data.runId };
    if (data.status === "failure" || data.status === "cancelled") {
      return {
        success: false,
        runId: data.runId,
        error: data.buildLogs || `iOS build ${data.status}`,
      };
    }
  }
  return { success: false, runId: null, error: "iOS build timed out" };
}

async function runIosBuild(opts: RunBuildOptions) {
  const projectStore = useProjectStore.getState();
  const buildStore = useBuildStore.getState();
  const { files, enabledPlugins } = projectStore;
  if (files.length === 0) { toast.error("Upload source code before building."); return; }
  const enabled = Array.from(enabledPlugins);
  const enabledNpm = resolvePluginNpmNames(enabled);

  buildStore.setIsBuildActive(true);
  buildStore.setBuildButtonState("phase1-setup");
  buildStore.setThinkingCaption("iOS: bundling source");
  await startRun(opts.projectId);

  try {
    const { base64 } = await bundleSourceZip(files);
    buildStore.setThinkingCaption("iOS: dispatching to macOS runner");
    const { data, error } = await supabase.functions.invoke("build-ios", {
      body: {
        action: "start",
        projectName: opts.appName,
        appName: opts.appName,
        packageName: opts.packageName, // iOS bundle identifier
        plugins: enabledNpm,
        projectZip: base64,
        signingMode: opts.signingMode || "debug",
      },
    });
    if (error || data?.error) throw new Error(error?.message || data?.error || "iOS start failed");

    buildStore.setBuildButtonState("phase2-build");
    buildStore.setThinkingCaption("iOS: xcodebuild running on macos-latest");
    const result = await pollIosStatus(data.repoName);
    if (!result.success) throw new Error(result.error || "iOS build failed");

    buildStore.setThinkingCaption("iOS: downloading artifact");
    const { data: dl } = await supabase.functions.invoke("build-ios", {
      body: { action: "download", repoName: data.repoName, runId: result.runId },
    });

    // Persist a minimal build record.
    const { data: { session } } = await supabase.auth.getSession();
    const userId = session?.user.id;
    if (userId) {
      const ext = (opts.signingMode === "release") ? "ipa" : "zip";
      let storedPath: string | undefined;
      try {
        if (dl?.artifactBase64) {
          const bin = atob(dl.artifactBase64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const path = `${userId}/${data.repoName}-${result.runId}/app.${ext}`;
          const { error: upErr } = await supabase.storage
            .from("build-artifacts")
            .upload(path, new Blob([bytes]), { upsert: true, contentType: "application/octet-stream" });
          if (!upErr) storedPath = path;
        }
      } catch (e) { console.warn("[ios] artifact upload failed:", e); }

      await supabase.from("builds").insert({
        user_id: userId,
        project_id: opts.projectId,
        app_name: opts.appName,
        package_name: opts.packageName,
        engine: "capacitor",
        status: "success",
        stage: "iOS artifact ready",
        repo_name: data.repoName,
        repo_url: `https://github.com/${data.repoName}`,
        source_repo_name: data.repoName,
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        apk_url: storedPath || null, // reuse apk_url column for the iOS artifact path
        build_metadata: {
          runId: result.runId,
          signingMode: opts.signingMode || "debug",
          platform: "ios",
          artifactExt: ext,
        },
      });
    }

    buildStore.setBuildButtonState("ready");
    buildStore.setThinkingCaption("iOS build complete");
    endRun("success");
    toast.success(`iOS ${opts.signingMode === "release" ? ".ipa" : "Simulator .app"} ready — open the Builds tab to download.`);
  } catch (err: any) {
    console.error("[ios] build failed:", err);
    buildStore.setBuildButtonState("failed");
    buildStore.setThinkingCaption(null);
    endRun("failed", String(err?.message || err).slice(0, 500));
    toast.error("iOS build failed", { description: String(err?.message || err).slice(0, 200) });
  } finally {
    buildStore.setIsBuildActive(false);
  }
}
