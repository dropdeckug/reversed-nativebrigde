import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { ANDROID_KNOWLEDGE } from "../_shared/androidKnowledge.ts";
import { fetchUrl, webSearch } from "../_shared/webFetch.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const CAPAWESOME_DOCS = [
  { id: "app-update", pluginName: "App Update", npm: "@capawesome/capacitor-app-update", importName: "AppUpdate", androidPermissions: [], setupNotes: "Play Core in-app update flow. App must be installed from Play Store.", usageSnippet: "import { AppUpdate } from '@capawesome/capacitor-app-update';", docsUrl: "https://capawesome.io/plugins/app-update/" },
  { id: "file-picker", pluginName: "File Picker", npm: "@capawesome/capacitor-file-picker", importName: "FilePicker", androidPermissions: ["android.permission.READ_EXTERNAL_STORAGE"], usageSnippet: "import { FilePicker } from '@capawesome/capacitor-file-picker';", docsUrl: "https://capawesome.io/plugins/file-picker/" },
  { id: "android-edge-to-edge", pluginName: "True Android Edge-to-Edge", npm: "@capacitor/status-bar", importName: "StatusBar", androidPermissions: [], setupNotes: "NativeBridge patches MainActivity.java directly with WindowCompat.setDecorFitsSystemWindows(getWindow(), false) immediately after super.onCreate(savedInstanceState). Do not install edge-to-edge wrapper plugins for this behavior.", usageSnippet: "import { StatusBar } from '@capacitor/status-bar';", docsUrl: "https://developer.android.com/develop/ui/views/layout/edge-to-edge" },
  { id: "background-task", pluginName: "Background Task", npm: "@capawesome/capacitor-background-task", importName: "BackgroundTask", androidPermissions: [], usageSnippet: "import { BackgroundTask } from '@capawesome/capacitor-background-task';", docsUrl: "https://capawesome.io/plugins/background-task/" },
  { id: "screen-orientation", pluginName: "Screen Orientation", npm: "@capacitor/screen-orientation", importName: "ScreenOrientation", androidPermissions: [], docsUrl: "https://capacitorjs.com/docs/apis/screen-orientation" },
  { id: "geolocation", pluginName: "Geolocation", npm: "@capacitor/geolocation", importName: "Geolocation", androidPermissions: ["android.permission.ACCESS_COARSE_LOCATION","android.permission.ACCESS_FINE_LOCATION"], docsUrl: "https://capacitorjs.com/docs/apis/geolocation" },
  { id: "camera", pluginName: "Camera", npm: "@capacitor/camera", importName: "Camera", androidPermissions: ["android.permission.CAMERA","android.permission.READ_MEDIA_IMAGES"], docsUrl: "https://capacitorjs.com/docs/apis/camera" },
  { id: "push-notifications", pluginName: "Push Notifications", npm: "@capacitor/push-notifications", importName: "PushNotifications", androidPermissions: ["android.permission.POST_NOTIFICATIONS"], setupNotes: "Requires google-services.json in android/app and com.google.gms.google-services Gradle plugin.", docsUrl: "https://capacitorjs.com/docs/apis/push-notifications" },
  { id: "filesystem", pluginName: "Filesystem", npm: "@capacitor/filesystem", importName: "Filesystem", androidPermissions: [], docsUrl: "https://capacitorjs.com/docs/apis/filesystem" },
  { id: "haptics", pluginName: "Haptics", npm: "@capacitor/haptics", importName: "Haptics", androidPermissions: ["android.permission.VIBRATE"], docsUrl: "https://capacitorjs.com/docs/apis/haptics" },
  { id: "share", pluginName: "Share", npm: "@capacitor/share", importName: "Share", androidPermissions: [], docsUrl: "https://capacitorjs.com/docs/apis/share" },
];

/**
 * Default chat model is google/gemini-2.5-pro for the 1M-token context window
 * required by deep multi-file analysis. The user can still pick any other
 * gateway-supported model from the UI.
 */
const DEFAULT_MODEL = "google/gemini-2.5-pro";
const FALLBACK_MODEL = "google/gemini-3-flash-preview";
const MAX_HISTORY_MESSAGES = 14;
const MAX_MESSAGE_CHARS = 8000;

function compactMessages(messages: any[] = []) {
  return (Array.isArray(messages) ? messages : [])
    .filter((m) => (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string")
    .slice(-MAX_HISTORY_MESSAGES)
    .map((m) => {
      const trimmed = m.content.includes("> **Tool:")
        ? m.content.replace(/\n?> \*\*Tool:[\s\S]*$/g, "\n\n> Prior tool output omitted.")
        : m.content;
      return { role: m.role, content: trimmed.slice(0, MAX_MESSAGE_CHARS) };
    });
}

function searchDocs(query: string, limit = 5) {
  const q = (query || "").toLowerCase();
  return CAPAWESOME_DOCS
    .map(d => ({ d, score: (d.id.includes(q) ? 5 : 0) + (d.pluginName.toLowerCase().includes(q) ? 4 : 0) + (d.npm.includes(q) ? 4 : 0) + (d.importName.toLowerCase().includes(q) ? 3 : 0) + ((d.setupNotes || "").toLowerCase().includes(q) ? 1 : 0) }))
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(x => x.d);
}

interface SourceFile { path: string; content: string }

const TOOLS = [
  // ── CODE GROUNDING (locate before touching) ──
  { type: "function", function: { name: "projectMap", description: "GROUNDING STEP 1 (Orient). High-level project map: every file path with its line count, size and top-level export names. Call this FIRST on any new task to build a mental model before searching or editing.", parameters: { type: "object", properties: { glob: { type: "string", description: "Optional glob filter, e.g. 'src/**' or '*.kt'" }, limit: { type: "number" } } } } },
  { type: "function", function: { name: "fileOutline", description: "GROUNDING STEP 4 (Structure). Structural outline of a single file: every import, export, function, class, interface with its line number. Call this before editing any file so you understand the whole file first.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } } },
  { type: "function", function: { name: "readLines", description: "GROUNDING STEP 3 (Read Context). Read a precise line range from a file. Use this instead of readSourceCode when you already know the target line — never read the whole file when you only need part of it.", parameters: { type: "object", properties: { path: { type: "string" }, start: { type: "number", description: "1-indexed start line" }, end: { type: "number", description: "1-indexed inclusive end line" } }, required: ["path", "start", "end"] } } },
  { type: "function", function: { name: "readAround", description: "GROUNDING STEP 3 (Read Context). Read N lines of context around a specific line number in a file — the surgeon's magnifier.", parameters: { type: "object", properties: { path: { type: "string" }, line: { type: "number" }, context: { type: "number", description: "Lines of context on each side (default 15)" } }, required: ["path", "line"] } } },
  { type: "function", function: { name: "findExports", description: "GROUNDING STEP 2 (Locate). Find every export of a symbol across the project. Handles ES module `export`, `export default`, `export {x}`, and CommonJS `module.exports` / `exports.x`.", parameters: { type: "object", properties: { name: { type: "string", description: "Exported symbol name; omit to list all exports" }, glob: { type: "string" } } } } },
  { type: "function", function: { name: "findImports", description: "GROUNDING STEP 2 (Locate). Find every place a package or local module is imported. Handles ES `import`, dynamic `import()` and CommonJS `require`.", parameters: { type: "object", properties: { module: { type: "string", description: "Package name or path fragment, e.g. '@capacitor/camera' or './utils'" }, inFile: { type: "string", description: "Restrict to imports inside this single file" } }, required: ["module"] } } },
  { type: "function", function: { name: "findUsages", description: "GROUNDING STEP 2 (Locate). Find every call site or reference of a symbol AFTER its declaration. Use before changing a function's signature to see the blast radius.", parameters: { type: "object", properties: { name: { type: "string" }, glob: { type: "string" }, maxResults: { type: "number" } }, required: ["name"] } } },

  // ── CODEBASE EXPLORATION ──
  { type: "function", function: { name: "readSourceCode", description: "Read a whole file. Prefer readLines / readAround when you know the target line.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } } },
  { type: "function", function: { name: "readFiles", description: "Batch-read multiple files in one call. Prefer this when exploring related files.", parameters: { type: "object", properties: { paths: { type: "array", items: { type: "string" } } }, required: ["paths"] } } },
  { type: "function", function: { name: "searchFiles", description: "Substring search across all project files.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } },
  { type: "function", function: { name: "searchCode", description: "Regex/glob-aware codebase search. Use this for symbol-aware lookups, scoped to a glob like 'android/**' or '*.kt'.", parameters: { type: "object", properties: { pattern: { type: "string" }, isRegex: { type: "boolean" }, glob: { type: "string" }, maxResults: { type: "number" } }, required: ["pattern"] } } },
  { type: "function", function: { name: "findSymbol", description: "Find where a function/class/interface/const is DECLARED (not used). Pair with findUsages to see call sites.", parameters: { type: "object", properties: { name: { type: "string" }, kind: { type: "string", enum: ["function", "class", "interface", "const", "type", "any"] } }, required: ["name"] } } },
  { type: "function", function: { name: "fileTree", description: "Structured directory listing rooted at a path with depth limit.", parameters: { type: "object", properties: { root: { type: "string" }, depth: { type: "number" } } } } },
  { type: "function", function: { name: "listFiles", description: "Flat list of every file path in the project.", parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "npmRunBuild", description: "Inspect package.json scripts and infer whether the build command would succeed.", parameters: { type: "object", properties: {} } } },

  // ── ANDROID / NATIVE ──
  { type: "function", function: { name: "readManifest", description: "Read android/app/src/main/AndroidManifest.xml.", parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "readGradle", description: "Read app, project, or properties Gradle file.", parameters: { type: "object", properties: { which: { type: "string", enum: ["app", "project", "properties", "wrapper"] } }, required: ["which"] } } },
  { type: "function", function: { name: "readMainActivity", description: "Read the Java or Kotlin MainActivity source.", parameters: { type: "object", properties: {} } } },

  // ── EDITS ──
  { type: "function", function: { name: "writeSourceCode", description: "Overwrite an existing file. AVOID for small changes — prefer replaceLines / insertBeforeLine / insertAfterLine / deleteLines.", parameters: { type: "object", properties: { filePath: { type: "string" }, content: { type: "string" } }, required: ["filePath", "content"] } } },
  { type: "function", function: { name: "createFile", description: "Create a brand new file.", parameters: { type: "object", properties: { filePath: { type: "string" }, content: { type: "string" } }, required: ["filePath", "content"] } } },
  { type: "function", function: { name: "deleteFile", description: "Delete a file from the project.", parameters: { type: "object", properties: { filePath: { type: "string" } }, required: ["filePath"] } } },
  { type: "function", function: { name: "editFile", description: "Surgical replace of `oldText` with `newText` in a file. Prefer replaceLines when you already have exact line numbers from grounding.", parameters: { type: "object", properties: { filePath: { type: "string" }, oldText: { type: "string" }, newText: { type: "string" } }, required: ["filePath", "oldText", "newText"] } } },
  { type: "function", function: { name: "replaceLines", description: "GROUNDING STEP 5 (Precision Edit). Replace an exact line range with new content. Only call AFTER readLines/fileOutline has given you the confirmed line numbers.", parameters: { type: "object", properties: { filePath: { type: "string" }, start: { type: "number", description: "1-indexed start line" }, end: { type: "number", description: "1-indexed inclusive end line" }, newContent: { type: "string", description: "Replacement text (no trailing newline needed)" } }, required: ["filePath", "start", "end", "newContent"] } } },
  { type: "function", function: { name: "insertBeforeLine", description: "GROUNDING STEP 5 (Precision Edit). Insert text before a specific 1-indexed line — e.g. add an import above line 1.", parameters: { type: "object", properties: { filePath: { type: "string" }, line: { type: "number" }, content: { type: "string" } }, required: ["filePath", "line", "content"] } } },
  { type: "function", function: { name: "insertAfterLine", description: "GROUNDING STEP 5 (Precision Edit). Insert text after a specific 1-indexed line — e.g. add a new export after the last existing export.", parameters: { type: "object", properties: { filePath: { type: "string" }, line: { type: "number" }, content: { type: "string" } }, required: ["filePath", "line", "content"] } } },
  { type: "function", function: { name: "deleteLines", description: "GROUNDING STEP 5 (Precision Edit). Delete an exact 1-indexed line range.", parameters: { type: "object", properties: { filePath: { type: "string" }, start: { type: "number" }, end: { type: "number" } }, required: ["filePath", "start", "end"] } } },
  { type: "function", function: { name: "batchEdit", description: "Apply multiple edits in one call.", parameters: { type: "object", properties: { edits: { type: "array", items: { type: "object", properties: { path: { type: "string" }, oldText: { type: "string" }, newText: { type: "string" } } } } }, required: ["edits"] } } },
  { type: "function", function: { name: "enablePlugin", description: "Enable or disable a Capacitor plugin.", parameters: { type: "object", properties: { pluginId: { type: "string" }, enabled: { type: "boolean" } }, required: ["pluginId", "enabled"] } } },
  { type: "function", function: { name: "suggestCodeChange", description: "Suggest an edit with a diff for user review.", parameters: { type: "object", properties: { filePath: { type: "string" }, description: { type: "string" }, addedLines: { type: "array", items: { type: "string" } }, removedLines: { type: "array", items: { type: "string" } } }, required: ["filePath", "description"] } } },
  { type: "function", function: { name: "triggerRebuild", description: "Trigger a new build.", parameters: { type: "object", properties: { reason: { type: "string" } }, required: ["reason"] } } },

  // ── BUILD / RUNTIME DEBUG (client-side state) ──
  { type: "function", function: { name: "getBuildLogs", description: "Fetch the tail of the latest build's logs from the active build job.", parameters: { type: "object", properties: { tail: { type: "number" } } } } },
  { type: "function", function: { name: "getCiStepLog", description: "Get the log excerpt of a specific GitHub Actions step by name.", parameters: { type: "object", properties: { stepName: { type: "string" } }, required: ["stepName"] } } },
  { type: "function", function: { name: "parseLastError", description: "Returns parsed errorInfo from the most recent failed build (errorType, failedStep, suggestedFix).", parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "listArtifacts", description: "List APK/AAB artifacts produced by recent builds.", parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "getConsoleLogs", description: "Read the user's preview browser console (most recent entries).", parameters: { type: "object", properties: { level: { type: "string", enum: ["all", "log", "info", "warn", "error", "debug"] }, limit: { type: "number" } } } } },
  { type: "function", function: { name: "getNetworkRequests", description: "Read recent network requests from the user's preview.", parameters: { type: "object", properties: { status: { type: "number" }, urlContains: { type: "string" }, errorsOnly: { type: "boolean" }, limit: { type: "number" } } } } },
  { type: "function", function: { name: "getRuntimeErrors", description: "Read recent uncaught errors and unhandled rejections from the preview.", parameters: { type: "object", properties: { limit: { type: "number" } } } } },

  // ── DOCS / WEB ──
  { type: "function", function: { name: "webSearch", description: "Search the web (DuckDuckGo) for documentation, error messages, or examples.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } },
  { type: "function", function: { name: "fetchUrl", description: "Fetch a URL from an allow-list of dev/docs sites (developer.android.com, capacitorjs.com, capawesome.io, github.com, gradle.org, kotlinlang.org, stackoverflow.com).", parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] } } },
  { type: "function", function: { name: "searchCapawesomeDocs", description: "Search the curated Capawesome/Capacitor plugin docs index.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } },
  { type: "function", function: { name: "readCapawesomeDoc", description: "Fetch full metadata for a single plugin id.", parameters: { type: "object", properties: { pluginId: { type: "string" } }, required: ["pluginId"] } } },
];

const CLIENT_TOOLS = new Set([
  "writeSourceCode", "createFile", "deleteFile", "editFile", "batchEdit",
  "replaceLines", "insertBeforeLine", "insertAfterLine", "deleteLines",
  "enablePlugin", "suggestCodeChange", "triggerRebuild",
  "getBuildLogs", "getCiStepLog", "parseLastError", "listArtifacts",
  "getConsoleLogs", "getNetworkRequests", "getRuntimeErrors",
]);

const ANDROID_TOOLS = new Set(["readManifest", "readGradle", "readMainActivity"]);

function buildContextBlock(projectContext: any): string {
  if (!projectContext) return "";
  const parts: string[] = [];
  if (projectContext.engine) parts.push(`Selected engine: ${projectContext.engine}`);
  if (projectContext.appName) parts.push(`App name: ${projectContext.appName}`);
  if (projectContext.packageName) parts.push(`Package name: ${projectContext.packageName}`);
  if (projectContext.repoUrl) parts.push(`GitHub repo: ${projectContext.repoUrl}`);
  if (projectContext.enabledPlugins?.length) parts.push(`Enabled plugins: ${projectContext.enabledPlugins.join(", ")}`);
  if (projectContext.framework) parts.push(`Detected framework: ${projectContext.framework}`);
  if (projectContext.totalFiles) parts.push(`Total files: ${projectContext.totalFiles}`);
  if (projectContext.dependencies?.length) parts.push(`Dependencies: ${projectContext.dependencies.slice(0, 50).join(", ")}`);
  if (projectContext.issues?.length) parts.push(`Project issues:\n${projectContext.issues.map((i: any) => `- [${i.severity}] ${i.message} (${i.file || "general"})`).join("\n")}`);
  if (projectContext.fileList?.length) parts.push(`File manifest (${projectContext.fileList.length} files):\n${projectContext.fileList.slice(0, 400).join("\n")}`);
  if (projectContext.sourceFiles && Object.keys(projectContext.sourceFiles).length) {
    for (const [p, c] of Object.entries(projectContext.sourceFiles)) {
      parts.push(`\n### Pinned file: ${p}\n\`\`\`\n${(c as string).slice(0, 3000)}\n\`\`\``);
    }
  }
  if (projectContext.currentFile) {
    parts.push(`\n### Currently Open File: ${projectContext.currentFile.path}\n\`\`\`\n${(projectContext.currentFile.content || "").slice(0, 5000)}\n\`\`\``);
  }
  return parts.length ? `\n\n## Current Project Context\n${parts.join("\n")}` : "";
}

function findFile(files: SourceFile[], path: string): SourceFile | undefined {
  return files.find((f) => f.path === path) || files.find((f) => f.path.endsWith("/" + path));
}

function globToRegex(glob: string): RegExp {
  const esc = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "::DOUBLESTAR::")
    .replace(/\*/g, "[^/]*")
    .replace(/::DOUBLESTAR::/g, ".*")
    .replace(/\?/g, ".");
  return new RegExp("^" + esc + "$");
}

async function execServerTool(name: string, args: any, files: SourceFile[]): Promise<string> {
  // ── GROUNDING TOOLS ──
  if (name === "projectMap") {
    const globRe = args.glob ? globToRegex(String(args.glob)) : null;
    const limit = Math.min(Number(args.limit) || 300, 800);
    const rows = files
      .filter((f) => !globRe || globRe.test(f.path))
      .slice(0, limit)
      .map((f) => {
        const lines = f.content.split("\n").length;
        const exportMatches = f.content.match(/^\s*(?:export\s+(?:default\s+)?(?:function|class|const|interface|type|enum)\s+([A-Za-z0-9_$]+)|module\.exports\.([A-Za-z0-9_$]+)|exports\.([A-Za-z0-9_$]+))/gm) || [];
        const exports = exportMatches
          .map((m) => (m.match(/([A-Za-z0-9_$]+)\s*$/) || [])[1])
          .filter(Boolean)
          .slice(0, 6);
        return `${f.path}  (${lines}L${exports.length ? `, exports: ${exports.join(", ")}` : ""})`;
      });
    return rows.length ? `Project map (${rows.length} files):\n${rows.join("\n")}` : "No files match.";
  }
  if (name === "fileOutline") {
    const f = findFile(files, String(args.path || ""));
    if (!f) return `File not found: ${args.path}`;
    const lines = f.content.split("\n");
    const out: string[] = [];
    const re = /^\s*(?:(import\s.+?from\s+['"][^'"]+['"])|(?:export\s+(?:default\s+)?)?(function|class|interface|type|enum|const|let|var|fun|public\s+class)\s+([A-Za-z0-9_$]+)|(module\.exports)|(exports\.[A-Za-z0-9_$]+))/;
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(re);
      if (m) out.push(`L${i + 1}: ${lines[i].trim().slice(0, 140)}`);
      if (out.length >= 200) break;
    }
    return `### Outline: ${f.path} (${lines.length} lines)\n${out.join("\n") || "(no top-level declarations found)"}`;
  }
  if (name === "readLines") {
    const f = findFile(files, String(args.path || ""));
    if (!f) return `File not found: ${args.path}`;
    const lines = f.content.split("\n");
    const start = Math.max(1, Number(args.start) || 1);
    const end = Math.min(lines.length, Number(args.end) || start);
    const slice = lines.slice(start - 1, end);
    const numbered = slice.map((l, i) => `${String(start + i).padStart(4, " ")}: ${l}`).join("\n");
    return `### ${f.path} L${start}-L${end} of ${lines.length}\n${numbered.slice(0, 12000)}`;
  }
  if (name === "readAround") {
    const f = findFile(files, String(args.path || ""));
    if (!f) return `File not found: ${args.path}`;
    const lines = f.content.split("\n");
    const line = Math.max(1, Number(args.line) || 1);
    const ctx = Math.min(Number(args.context) || 15, 80);
    const start = Math.max(1, line - ctx);
    const end = Math.min(lines.length, line + ctx);
    const numbered = lines.slice(start - 1, end)
      .map((l, i) => `${start + i === line ? "▶" : " "} ${String(start + i).padStart(4, " ")}: ${l}`).join("\n");
    return `### ${f.path} ±${ctx} around L${line} (of ${lines.length})\n${numbered.slice(0, 12000)}`;
  }
  if (name === "findExports") {
    const target = String(args.name || "").trim();
    const globRe = args.glob ? globToRegex(String(args.glob)) : null;
    const out: string[] = [];
    for (const f of files) {
      if (globRe && !globRe.test(f.path)) continue;
      const lines = f.content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const isExport =
          /^\s*export\s+(?:default\s+)?(?:function|class|const|let|var|interface|type|enum)\s+([A-Za-z0-9_$]+)/.exec(line) ||
          /^\s*export\s*\{\s*([^}]+)\s*\}/.exec(line) ||
          /^\s*module\.exports(?:\s*=|\.([A-Za-z0-9_$]+))/.exec(line) ||
          /^\s*exports\.([A-Za-z0-9_$]+)/.exec(line);
        if (!isExport) continue;
        if (target && !line.includes(target)) continue;
        out.push(`${f.path}:${i + 1}  ${line.trim().slice(0, 140)}`);
        if (out.length >= 40) break;
      }
      if (out.length >= 40) break;
    }
    return out.length ? out.join("\n") : target ? `No exports of "${target}" found.` : "No exports found.";
  }
  if (name === "findImports") {
    const mod = String(args.module || "").trim();
    if (!mod) return "Empty module.";
    const inFile = args.inFile ? String(args.inFile) : null;
    const escaped = mod.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(?:import[^;]*?from\\s*['"]${escaped}['"]|import\\s*\\(\\s*['"]${escaped}['"]|require\\(\\s*['"]${escaped}['"])`);
    const out: string[] = [];
    for (const f of files) {
      if (inFile && !f.path.endsWith(inFile)) continue;
      const lines = f.content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (re.test(lines[i])) {
          out.push(`${f.path}:${i + 1}  ${lines[i].trim().slice(0, 140)}`);
          if (out.length >= 30) break;
        }
      }
      if (out.length >= 30) break;
    }
    return out.length ? out.join("\n") : `No imports of "${mod}" found.`;
  }
  if (name === "findUsages") {
    const sym = String(args.name || "").trim();
    if (!sym) return "Empty symbol.";
    const max = Math.min(Number(args.maxResults) || 40, 80);
    const globRe = args.glob ? globToRegex(String(args.glob)) : null;
    const declRe = new RegExp(`\\b(?:function|class|interface|const|let|var|type|enum|fun)\\s+${sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    const useRe = new RegExp(`\\b${sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    const out: string[] = [];
    for (const f of files) {
      if (globRe && !globRe.test(f.path)) continue;
      const lines = f.content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (declRe.test(lines[i])) continue;
        if (useRe.test(lines[i])) {
          out.push(`${f.path}:${i + 1}  ${lines[i].trim().slice(0, 140)}`);
          if (out.length >= max) break;
        }
      }
      if (out.length >= max) break;
    }
    return out.length ? `Usages of "${sym}" (${out.length}):\n${out.join("\n")}` : `No usages of "${sym}" found.`;
  }

  if (name === "readSourceCode") {
    const f = findFile(files, args.path || "");
    return f ? f.content.slice(0, 12000) : `File not found: ${args.path}`;
  }
  if (name === "readFiles") {
    const paths: string[] = Array.isArray(args.paths) ? args.paths : [];
    return paths.map((p) => {
      const f = findFile(files, p);
      return `### ${p}\n${f ? f.content.slice(0, 6000) : "(not found)"}`;
    }).join("\n\n");
  }
  if (name === "searchFiles") {
    const q = String(args.query || "").toLowerCase();
    if (!q) return "Empty query";
    const out: string[] = [];
    for (const f of files) {
      if (!f.content.toLowerCase().includes(q)) continue;
      const lines = f.content.split("\n");
      const hits = lines
        .map((l, i) => l.toLowerCase().includes(q) ? `  L${i + 1}: ${l.trim().slice(0, 120)}` : null)
        .filter(Boolean)
        .slice(0, 5);
      out.push(`${f.path}:\n${hits.join("\n")}`);
      if (out.length >= 15) break;
    }
    return out.length ? out.join("\n\n") : `No matches for "${args.query}"`;
  }
  if (name === "searchCode") {
    const pattern = String(args.pattern || "");
    if (!pattern) return "Empty pattern";
    const max = Math.min(Number(args.maxResults) || 25, 60);
    let re: RegExp;
    try {
      re = args.isRegex ? new RegExp(pattern, "gm") : new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gm");
    } catch (e: any) {
      return `Invalid regex: ${e?.message || String(e)}`;
    }
    const globRe = args.glob ? globToRegex(String(args.glob)) : null;
    const out: string[] = [];
    for (const f of files) {
      if (globRe && !globRe.test(f.path)) continue;
      const lines = f.content.split("\n");
      const hits: string[] = [];
      for (let i = 0; i < lines.length && hits.length < 5; i++) {
        if (re.test(lines[i])) hits.push(`  L${i + 1}: ${lines[i].trim().slice(0, 140)}`);
        re.lastIndex = 0;
      }
      if (hits.length) out.push(`${f.path}:\n${hits.join("\n")}`);
      if (out.length >= max) break;
    }
    return out.length ? out.join("\n\n") : `No matches for /${pattern}/`;
  }
  if (name === "findSymbol") {
    const sym = String(args.name || "");
    if (!sym) return "Empty symbol";
    const kind = String(args.kind || "any");
    const kindRe = kind === "any"
      ? `(?:function|class|interface|const|let|var|type|enum|fun|public\\s+class)`
      : kind === "function" ? `(?:function|fun|public\\s+\\w+\\s+)`
      : kind;
    const re = new RegExp(`\\b${kindRe}\\s+${sym.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    const out: string[] = [];
    for (const f of files) {
      const lines = f.content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (re.test(lines[i])) {
          out.push(`${f.path}:${i + 1}  ${lines[i].trim().slice(0, 140)}`);
          if (out.length >= 20) break;
        }
      }
      if (out.length >= 20) break;
    }
    return out.length ? out.join("\n") : `Symbol "${sym}" not found.`;
  }
  if (name === "fileTree") {
    const root = String(args.root || "");
    const depth = Math.min(Number(args.depth) || 3, 6);
    const subset = files.filter((f) => !root || f.path.startsWith(root));
    const seen = new Set<string>();
    const out: string[] = [];
    for (const f of subset) {
      const parts = f.path.split("/");
      const cap = Math.min(parts.length, depth);
      for (let i = 1; i <= cap; i++) {
        const p = parts.slice(0, i).join("/");
        if (!seen.has(p)) { seen.add(p); out.push(p); }
      }
    }
    return out.slice(0, 400).sort().join("\n");
  }
  if (name === "listFiles") {
    return files.map((f) => f.path).join("\n");
  }
  if (name === "readManifest") {
    const f = files.find((x) => x.path.endsWith("AndroidManifest.xml"));
    return f ? `### ${f.path}\n${f.content.slice(0, 12000)}` : "AndroidManifest.xml not found in project source.";
  }
  if (name === "readGradle") {
    const which = String(args.which || "app");
    const target =
      which === "app" ? files.find((x) => x.path.endsWith("android/app/build.gradle") || x.path.endsWith("app/build.gradle")) :
      which === "project" ? files.find((x) => x.path.endsWith("android/build.gradle") && !x.path.includes("/app/")) :
      which === "properties" ? files.find((x) => x.path.endsWith("gradle.properties") || x.path.endsWith("variables.gradle")) :
      which === "wrapper" ? files.find((x) => x.path.endsWith("gradle-wrapper.properties")) : undefined;
    return target ? `### ${target.path}\n${target.content.slice(0, 12000)}` : `Gradle file (${which}) not found.`;
  }
  if (name === "readMainActivity") {
    const f = files.find((x) => /MainActivity\.(java|kt)$/.test(x.path));
    return f ? `### ${f.path}\n${f.content}` : "MainActivity not found.";
  }
  if (name === "npmRunBuild") {
    const pkg = findFile(files, "package.json");
    if (!pkg) return "No package.json found — cannot infer build behaviour.";
    try {
      const json = JSON.parse(pkg.content);
      const scripts = json.scripts || {};
      const deps = { ...json.dependencies, ...json.devDependencies };
      return [
        `Detected scripts: ${Object.keys(scripts).join(", ") || "(none)"}`,
        `Build script: ${scripts.build || "(missing)"}`,
        `Bundler: ${deps.vite ? "vite" : deps.webpack ? "webpack" : deps.next ? "next" : "unknown"}`,
      ].join("\n");
    } catch {
      return "package.json is not valid JSON.";
    }
  }
  if (name === "webSearch") {
    return await webSearch(String(args.query || ""));
  }
  if (name === "fetchUrl") {
    return await fetchUrl(String(args.url || ""));
  }
  if (name === "searchCapawesomeDocs") {
    const docs = searchDocs(args.query || "");
    return docs.length === 0
      ? `No docs found for "${args.query}".`
      : docs.map(d => `- ${d.id} · ${d.npm} · ${d.androidPermissions.join(", ") || "no permissions"}`).join("\n");
  }
  if (name === "readCapawesomeDoc") {
    const doc = CAPAWESOME_DOCS.find(d => d.id === (args.pluginId || "") || d.npm === (args.pluginId || ""));
    return doc
      ? `# ${doc.pluginName}\nnpm: ${doc.npm}\nimport: ${doc.importName}\npermissions: ${doc.androidPermissions.join(", ") || "none"}\n${doc.setupNotes ? `\nsetup: ${doc.setupNotes}` : ""}${doc.usageSnippet ? `\n\n${doc.usageSnippet}` : ""}`
      : `No doc found for "${args.pluginId}".`;
  }
  return `Unknown tool: ${name}`;
}

function buildRequestBody(modelId: string, messages: any[], tools: any[]): Record<string, unknown> {
  const isGpt5 = modelId.startsWith("openai/gpt-5");
  const body: Record<string, unknown> = {
    model: modelId,
    messages,
    tools,
    stream: false,
  };
  if (isGpt5) {
    // GPT-5 family rejects custom temperature and uses max_completion_tokens.
    body.max_completion_tokens = 8192;
  } else {
    body.max_tokens = 8192;
    body.temperature = 0.4;
  }
  return body;
}

async function callGateway(model: string, messages: any[], tools: any[], key: string) {
  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(buildRequestBody(model, messages, tools)),
  });
  return resp;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!LOVABLE_API_KEY) {
    return new Response(JSON.stringify({ error: "LOVABLE_API_KEY not configured" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: any;
  try { body = await req.json(); }
  catch { return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }); }

  const { messages, projectContext, model, mode, agentSpeed, agentMode } = body;

  // Direct doc lookup shortcuts
  if (mode === "docs-search") {
    return new Response(JSON.stringify({ results: searchDocs((messages?.[0]?.content) || "") }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (mode === "docs-read") {
    const pluginId = (messages?.[0]?.content || "").trim();
    const doc = CAPAWESOME_DOCS.find(d => d.id === pluginId || d.npm === pluginId) || null;
    return new Response(JSON.stringify({ doc }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Combine pinned sourceFiles + fullSourceFiles into a flat array for tool execution.
  const sourceFilesMap: Record<string, string> = { ...(projectContext?.sourceFiles || {}) };
  const fullSourceFiles: SourceFile[] = Array.isArray(projectContext?.fullSourceFiles) ? projectContext.fullSourceFiles : [];
  for (const f of fullSourceFiles) {
    if (f && typeof f.path === "string" && typeof f.content === "string" && !sourceFilesMap[f.path]) {
      sourceFilesMap[f.path] = f.content;
    }
  }
  const allFiles: SourceFile[] = Object.entries(sourceFilesMap).map(([path, content]) => ({ path, content }));

  const isAgent = mode === "agent" || agentMode === "agent";
  const speedLoops = isAgent
    ? (agentSpeed === "fast" ? 12 : agentSpeed === "deep" ? 50 : 24)
    : (agentSpeed === "fast" ? 4 : agentSpeed === "deep" ? 12 : 8);

  // Lazy-inject Android knowledge only when the conversation already mentions Android-specific files.
  const convoText = JSON.stringify(messages || []).toLowerCase();
  const wantsAndroid = /android|gradle|manifest|kotlin|\.kt|\.java|capacitor/.test(convoText);
  const knowledgePack = wantsAndroid ? `\n\n${ANDROID_KNOWLEDGE}` : "";

  const systemPrompt = `You are NativeBridge Agent, an autonomous engineer embedded in a platform that turns web projects into native Android/iOS apps.

CODE GROUNDING — the six-step workflow you follow on EVERY task, no exceptions:
  1. ORIENT   — Start with projectMap (optionally filtered by glob) to build a mental model of the codebase.
  2. LOCATE   — Use searchCode / findSymbol / findExports / findImports / findUsages to pinpoint the exact file AND line number. Never guess paths, never guess line numbers.
  3. READ CTX — Use readAround (or readLines) to read ~15 lines around the target. Do not read whole files when you only need part of them.
  4. STRUCTURE — Before editing any file, call fileOutline on it so you know every function, class, import and export in it.
  5. EDIT PRECISELY — Use replaceLines / insertBeforeLine / insertAfterLine / deleteLines with the exact line numbers you found. Only fall back to editFile (oldText/newText) when line numbers are impractical, and to writeSourceCode only for full-file rewrites of small files.
  6. VERIFY   — After editing, re-run findSymbol / readAround on your target to confirm the change is present and syntactically clean. For behavioural changes, call parseLastError, getBuildLogs, getConsoleLogs or getRuntimeErrors.

AUTONOMY RULES — non-negotiable:
- PLAN FIRST but keep it silent. Ground → edit → verify. Do not narrate plans you don't execute.
- MULTI-FILE BY DEFAULT. Real fixes touch many files — findUsages before you change a symbol's signature, then batchEdit or per-file replaceLines across every call site.
- NEVER SAY "I would do X" — DO IT via tools.
- USE THE WEB. When a Capacitor/Android/Gradle question is uncertain, call webSearch or fetchUrl to read official docs.
- NATIVE WORK. For Android, prefer readManifest / readGradle / readMainActivity over raw paths.

PROGRESS LABELS — required: BEFORE every tool call, write a single line beginning with "[[progress]] " then a SHORT verb-led title (max 10 words). It powers the live spinner caption and is stripped from the visible answer.

When you finish, write a concise Markdown summary: what you changed, why, and any next step the user should take. For every edit, cite file:line so the user can audit.

Available tools (call them — do not just describe them):
  Grounding: projectMap, fileOutline, readLines, readAround, findExports, findImports, findUsages, findSymbol, searchCode
  Codebase:  readSourceCode, readFiles, searchFiles, fileTree, listFiles, npmRunBuild
  Native:    readManifest, readGradle, readMainActivity
  Edits:     replaceLines, insertBeforeLine, insertAfterLine, deleteLines, editFile, batchEdit, writeSourceCode, createFile, deleteFile, enablePlugin, suggestCodeChange, triggerRebuild
  Debug:     getBuildLogs, getCiStepLog, parseLastError, listArtifacts, getConsoleLogs, getNetworkRequests, getRuntimeErrors
  Docs/Web:  webSearch, fetchUrl, searchCapawesomeDocs, readCapawesomeDoc${knowledgePack}${buildContextBlock(projectContext)}`;

  const safeMessages = compactMessages(messages);
  const conv: any[] = [{ role: "system", content: systemPrompt }, ...safeMessages];

  const selectedModel = typeof model === "string" && model.trim() ? model : DEFAULT_MODEL;

  // SSE stream the agent loop's output to the client.
  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (obj: any) => controller.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
      const sendDelta = (text: string) => {
        // Mimic OpenAI streaming format so the existing client SSE parser keeps working.
        send({ choices: [{ delta: { content: text } }] });
      };

      let activeModel = selectedModel;
      const clientActions: any[] = [];

      // ── HARD GROUNDING GUARD ──
      // Tracks per-file grounding evidence gathered during this response:
      //   outlined: fileOutline was called
      //   readRanges: line ranges the model has actually read via readLines/readAround
      // Editing tools (replaceLines / insertBeforeLine / insertAfterLine / deleteLines /
      // editFile / writeSourceCode / batchEdit) are BLOCKED unless the guard is satisfied.
      // Rejections come back as tool results so the model can self-correct in the same loop.
      const grounding = new Map<string, { outlined: boolean; readRanges: Array<[number, number]> }>();
      const normalizeGroundingPath = (p: string): string => {
        if (!p) return "";
        const hit = findFile(allFiles, p);
        return hit?.path || p;
      };
      const markOutlined = (p: string) => {
        const k = normalizeGroundingPath(p);
        if (!k) return;
        const g = grounding.get(k) || { outlined: false, readRanges: [] };
        g.outlined = true;
        grounding.set(k, g);
      };
      const markRead = (p: string, start: number, end: number) => {
        const k = normalizeGroundingPath(p);
        if (!k) return;
        const g = grounding.get(k) || { outlined: false, readRanges: [] };
        g.readRanges.push([Math.max(1, start), Math.max(start, end)]);
        grounding.set(k, g);
      };
      const rangeCovered = (p: string, start: number, end: number): boolean => {
        const g = grounding.get(normalizeGroundingPath(p));
        if (!g) return false;
        return g.readRanges.some(([a, b]) => a <= start && b >= end);
      };
      const isGrounded = (p: string) => grounding.get(normalizeGroundingPath(p))?.outlined === true;
      const guardEdit = (name: string, args: any): string | null => {
        const filePath = args.filePath || args.path;
        if (!filePath) return null;
        // File creation is exempt (nothing to ground yet).
        const exists = !!findFile(allFiles, String(filePath));
        if (!exists) return null;
        if (!isGrounded(filePath)) {
          return `BLOCKED by grounding guard: you must call fileOutline("${filePath}") before editing this file. Then use readLines or readAround to inspect the exact lines you're about to modify, then retry.`;
        }
        if (name === "replaceLines" || name === "deleteLines") {
          const s = Number(args.start), e = Number(args.end);
          if (!Number.isFinite(s) || !Number.isFinite(e)) return `BLOCKED: replaceLines/deleteLines require numeric start/end.`;
          if (!rangeCovered(filePath, s, e)) {
            return `BLOCKED by grounding guard: you have not read L${s}-${e} of "${filePath}". Call readLines("${filePath}", ${s}, ${e}) or readAround with sufficient context, then retry.`;
          }
        } else if (name === "insertBeforeLine" || name === "insertAfterLine") {
          const l = Number(args.line);
          if (!Number.isFinite(l)) return `BLOCKED: insert requires a numeric line.`;
          if (!rangeCovered(filePath, Math.max(1, l - 3), l + 3)) {
            return `BLOCKED by grounding guard: read ~5 lines around L${l} of "${filePath}" first (readAround), then retry the insert.`;
          }
        }
        return null;
      };

      try {
        for (let loop = 0; loop < speedLoops; loop++) {
          let resp = await callGateway(activeModel, conv, TOOLS, LOVABLE_API_KEY);

          // Fall back from a failing model (e.g. gpt-5 unavailable) to gemini-3-flash-preview.
          if (!resp.ok && activeModel !== FALLBACK_MODEL) {
            const errText = await resp.text();
            sendDelta(`\n\n> ⚠️ Model **${activeModel}** failed (${resp.status}). Falling back to ${FALLBACK_MODEL}.\n> ${errText.slice(0, 240)}\n\n`);
            activeModel = FALLBACK_MODEL;
            resp = await callGateway(activeModel, conv, TOOLS, LOVABLE_API_KEY);
          }

          if (!resp.ok) {
            const errText = await resp.text();
            if (resp.status === 429) {
              sendDelta(`\n\n❌ **Rate limit reached.** Please wait a moment and try again.`);
            } else if (resp.status === 402) {
              sendDelta(`\n\n❌ **AI credits exhausted.** Add credits in your Lovable workspace settings.`);
            } else {
              sendDelta(`\n\n❌ **AI service error (${resp.status}).** ${errText.slice(0, 400)}`);
            }
            break;
          }

          const data = await resp.json();
          const choice = data?.choices?.[0];
          const msg = choice?.message;
          if (!msg) {
            sendDelta(`\n\n❌ Empty response from AI.`);
            break;
          }

          // Stream visible text first — but extract any "[[progress]] ..." lines as live caption events
          // and strip them from the user-visible markdown.
          if (msg.content && typeof msg.content === "string" && msg.content.trim()) {
            const lines = msg.content.split("\n");
            const visibleLines: string[] = [];
            for (const line of lines) {
              const m = line.match(/^\s*\[\[progress\]\]\s*(.+?)\s*$/);
              if (m) {
                const title = m[1].split(/\s+/).slice(0, 10).join(" ");
                send({ type: "progress", title });
              } else {
                visibleLines.push(line);
              }
            }
            const visible = visibleLines.join("\n");
            if (visible.trim()) sendDelta(visible);
          }

          conv.push({
            role: "assistant",
            content: msg.content || "",
            tool_calls: msg.tool_calls || undefined,
          });

          const toolCalls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
          if (toolCalls.length === 0) {
            // Final answer reached.
            break;
          }

          // Execute each tool, push results back into the conversation.
          for (const tc of toolCalls) {
            const name = tc.function?.name || "";
            let args: any = {};
            try { args = JSON.parse(tc.function?.arguments || "{}"); } catch {}

            // Server-side progress fallback: short verb-led title derived from the tool call.
            const fallbackTitle =
              name === "projectMap" ? "Orienting: mapping project" :
              name === "fileOutline" ? `Outlining ${args.path || "file"}` :
              name === "readLines" ? `Reading ${args.path || "file"} L${args.start}-${args.end}` :
              name === "readAround" ? `Reading around L${args.line} in ${args.path || "file"}` :
              name === "findExports" ? `Locating exports${args.name ? ` of ${args.name}` : ""}` :
              name === "findImports" ? `Locating imports of ${args.module || "module"}` :
              name === "findUsages" ? `Locating usages of ${args.name || "symbol"}` :
              name === "findSymbol" ? `Locating symbol ${args.name || ""}` :
              name === "searchCode" ? `Grounding search "${(args.pattern || "").slice(0, 30)}"` :
              name === "readSourceCode" ? `Reading ${args.path || "file"}` :
              name === "readFiles" ? `Reading ${(args.paths || []).length} files` :
              name === "searchFiles" ? `Searching "${(args.query || "").slice(0, 30)}"` :
              name === "listFiles" ? "Mapping project files" :
              name === "writeSourceCode" ? `Writing ${args.filePath || "file"}` :
              name === "createFile" ? `Creating ${args.filePath || "file"}` :
              name === "editFile" ? `Editing ${args.filePath || "file"}` :
              name === "replaceLines" ? `Replacing L${args.start}-${args.end} in ${args.filePath || "file"}` :
              name === "insertBeforeLine" ? `Inserting before L${args.line} in ${args.filePath || "file"}` :
              name === "insertAfterLine" ? `Inserting after L${args.line} in ${args.filePath || "file"}` :
              name === "deleteLines" ? `Deleting L${args.start}-${args.end} in ${args.filePath || "file"}` :
              name === "batchEdit" ? `Editing ${(args.edits || []).length} files` :
              name === "deleteFile" ? `Deleting ${args.filePath || "file"}` :
              name === "enablePlugin" ? `Enabling ${args.pluginId || "plugin"}` :
              name === "searchCapawesomeDocs" ? `Looking up docs` :
              name === "readCapawesomeDoc" ? `Reading docs` :
              name === "npmRunBuild" ? "Checking build" :
              name === "triggerRebuild" ? "Triggering rebuild" :
              `Running ${name}`;
            send({ type: "progress", title: fallbackTitle.split(/\s+/).slice(0, 10).join(" ") });

            // Tell the client which tool is running so the timeline updates.
            send({ type: "tool", name, arguments: args, id: tc.id });

            let result = "";
            // ── Record grounding evidence from read-only tools ──
            if (name === "fileOutline" && args.path) {
              markOutlined(String(args.path));
            } else if (name === "readLines" && args.path) {
              markRead(String(args.path), Number(args.start) || 1, Number(args.end) || Number(args.start) || 1);
              // fileOutline is not strictly required if the model has explicitly read lines,
              // but we treat readLines as also satisfying the outline requirement for simple edits.
              markOutlined(String(args.path));
            } else if (name === "readAround" && args.path) {
              const line = Number(args.line) || 1;
              const ctx = Number(args.context) || 15;
              markRead(String(args.path), Math.max(1, line - ctx), line + ctx);
              markOutlined(String(args.path));
            } else if ((name === "readSourceCode" || name === "readFiles") && (args.path || args.paths)) {
              const paths: string[] = args.paths || [args.path];
              for (const p of paths) {
                const f = findFile(allFiles, String(p));
                if (f) {
                  markOutlined(f.path);
                  markRead(f.path, 1, f.content.split("\n").length);
                }
              }
            }

            // ── Enforce the guard on all mutation tools ──
            const EDIT_TOOLS = new Set([
              "replaceLines", "insertBeforeLine", "insertAfterLine", "deleteLines",
              "editFile", "writeSourceCode",
            ]);
            let blockReason: string | null = null;
            if (EDIT_TOOLS.has(name)) {
              blockReason = guardEdit(name, args);
            } else if (name === "batchEdit" && Array.isArray(args.edits)) {
              for (const edit of args.edits) {
                const editName = edit.op || edit.type || "editFile";
                const reason = guardEdit(editName, edit);
                if (reason) { blockReason = `batchEdit[${edit.filePath || edit.path}]: ${reason}`; break; }
              }
            }

            if (blockReason) {
              // Do NOT queue on the client. Return the block reason as the tool result
              // so the model can call the grounding tools it missed and retry the edit.
              result = blockReason;
              send({ type: "progress", title: "Blocked: grounding required" });
            } else if (CLIENT_TOOLS.has(name)) {
              // Defer to client; tell the model it succeeded so the loop can proceed.
              clientActions.push({ id: tc.id, name, arguments: args });
              send({ type: "client-action", call_id: tc.id, name, arguments: args });
              result = `Queued ${name} on the client. The user's app will apply it after the response.`;
            } else {
              result = await execServerTool(name, args, allFiles);
            }

            conv.push({
              role: "tool",
              tool_call_id: tc.id,
              content: result.slice(0, 16000),
            });
          }
          // Continue the loop so the model can read the tool results and produce a final answer.
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error("forge-ai-chat agent loop error:", msg);
        sendDelta(`\n\n❌ Internal error: ${msg.slice(0, 300)}`);
      }

      // Emit a final summary event with the queued client actions so the UI can apply them.
      if (clientActions.length > 0) {
        send({ type: "actions-complete", actions: clientActions });
      }
      controller.enqueue(enc.encode(`data: [DONE]\n\n`));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
});
