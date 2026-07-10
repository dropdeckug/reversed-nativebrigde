import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const GITHUB_API = "https://api.github.com";

/**
 * NativeBridge custom Android asset generator script.
 * Inlined into the workflow YAML so the runner can produce exact-size icons
 * without depending on @capacitor/assets.
 */
function getAssetGeneratorScript(): string {
  return [
    "const fs = require('fs');",
    "const path = require('path');",
    "let sharp; try { sharp = require('sharp'); } catch { console.error('sharp missing'); process.exit(1); }",
    "function parseArgs(a){ const o={iconBackground:'#FFFFFF'}; for(let i=2;i<a.length;i++){const x=a[i]; if(x==='--source')o.source=a[++i]; else if(x==='--foreground')o.foreground=a[++i]; else if(x==='--res')o.res=a[++i]; else if(x==='--background')o.background=a[++i]; else if(x==='--iconBackground')o.iconBackground=a[++i]; else if(x==='--splash')o.splash=a[++i];} return o; }",
    "function walk(d,r=[]){ if(!fs.existsSync(d)) return r; for(const e of fs.readdirSync(d,{withFileTypes:true})){ const f=path.join(d,e.name); if(e.isDirectory()) walk(f,r); else if(e.isFile()&&e.name.toLowerCase().endsWith('.png')) r.push(f);} return r; }",
    "function role(p){ const n=path.basename(p).toLowerCase(); const dir=path.basename(path.dirname(p)); if(n.includes('foreground')) return 'adaptiveForeground'; if(n.includes('background')) return 'adaptiveBackground'; if(n.includes('round')) return 'launcherRound'; if(n.includes('splash')) return 'splash'; if(dir.startsWith('mipmap')) return 'launcher'; if(dir.startsWith('drawable')&&n.startsWith('ic_')) return 'launcher'; return 'other'; }",
    "function hexToRgb(h){ h=(h||'').replace('#',''); if(h.length===3) h=h.split('').map(c=>c+c).join(''); if(h.length===8) h=h.slice(0,6); const n=parseInt(h,16); if(!Number.isFinite(n)) return {r:255,g:255,b:255,alpha:1}; return {r:(n>>16)&255,g:(n>>8)&255,b:n&255,alpha:1}; }",
    "function roundedMaskSvg(w,h,rPct){ const r=Math.round(Math.min(w,h)*(rPct/100)); return Buffer.from(`<svg width=\"${w}\" height=\"${h}\"><rect x=\"0\" y=\"0\" width=\"${w}\" height=\"${h}\" rx=\"${r}\" ry=\"${r}\" fill=\"white\"/></svg>`); }",
    "function circleMaskSvg(w,h){ return Buffer.from(`<svg width=\"${w}\" height=\"${h}\"><circle cx=\"${w/2}\" cy=\"${h/2}\" r=\"${Math.min(w,h)/2}\" fill=\"white\"/></svg>`); }",
    "async function flattenedLauncher(fgBuf, w, h, iconBg, maskSvg){",
    "  const scale=0.78; const inner=Math.round(Math.min(w,h)*scale);",
    "  const fgFit=await sharp(fgBuf).resize(inner,inner,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer();",
    "  const off=Math.round((w-inner)/2);",
    "  const base=await sharp({create:{width:w,height:h,channels:4,background:hexToRgb(iconBg)}}).composite([{input:fgFit,left:off,top:off}]).png().toBuffer();",
    "  return await sharp(base).composite([{input:maskSvg,blend:'dest-in'}]).png().toBuffer();",
    "}",
    "async function gen(buf, fgBuf, role, w, h, opts){ const bg=opts.background||'#FFFFFF'; const iconBg=opts.iconBackground||'#FFFFFF';",
    "  const fg = fgBuf || buf;",
    "  if(role==='launcher'){ return await flattenedLauncher(fg, w, h, iconBg, roundedMaskSvg(w,h,22)); }",
    "  if(role==='launcherRound'){ return await flattenedLauncher(fg, w, h, iconBg, circleMaskSvg(w,h)); }",
    "  if(role==='adaptiveForeground'){ const inner=Math.round(w*0.5); const off=Math.round((w-inner)/2); return await sharp({create:{width:w,height:h,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).composite([{input: await sharp(fg).resize(inner,inner,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer(), left:off, top:off}]).png().toBuffer(); }",
    "  if(role==='adaptiveBackground') return await sharp({create:{width:w,height:h,channels:4,background:hexToRgb(iconBg)}}).png().toBuffer();",
    "  if(role==='splash'){ const ss=opts.splashBuffer||fg; return await sharp({create:{width:w,height:h,channels:4,background:hexToRgb(bg)}}).composite([{input: await sharp(ss).resize(Math.round(Math.min(w,h)*0.35),Math.round(Math.min(w,h)*0.35),{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toBuffer(), gravity:'center'}]).png().toBuffer(); }",
    "  return await sharp(buf).resize(w,h,{fit:'cover'}).png().toBuffer();",
    "}",
    "(async()=>{ const a=parseArgs(process.argv);",
    "  // Resolve background from appearance.json if present (single source of truth)",
    "  try { if(fs.existsSync('appearance.json')){ const ap=JSON.parse(fs.readFileSync('appearance.json','utf8')); if(ap && ap.splash && ap.splash.bg && !a.background) a.background=ap.splash.bg; if(ap && ap.icon && ap.icon.bg) a.iconBackground=ap.icon.bg; } } catch(e){}",
    "  // Auto-detect foreground file if not passed explicitly",
    "  if(!a.foreground && fs.existsSync('icon_fg.png')) a.foreground='icon_fg.png';",
    "  if(!fs.existsSync(a.source)||!fs.existsSync(a.res)){ console.error('Missing source or res'); process.exit(1);}",
    "  const buf=fs.readFileSync(a.source);",
    "  const fgBuf=a.foreground&&fs.existsSync(a.foreground)?fs.readFileSync(a.foreground):null;",
    "  const splashBuffer=a.splash&&fs.existsSync(a.splash)?fs.readFileSync(a.splash):null;",
    "  console.log(`[assets] iconBg=${a.iconBackground} splashBg=${a.background} foreground=${fgBuf?'yes':'no'}`);",
    "  const pngs=walk(a.res); console.log(`[assets] Found ${pngs.length} PNG(s)`);",
    "  let n=0; for(const f of pngs){ try{ const m=await sharp(f).metadata(); if(!m.width||!m.height) continue; const r=role(f); const out=await gen(buf,fgBuf,r,m.width,m.height,{background:a.background,iconBackground:a.iconBackground,splashBuffer}); fs.writeFileSync(f,out); n++; }catch(e){ console.warn('skip',f,e.message); } }",
    "  console.log(`[assets] Replaced ${n}/${pngs.length}`);",
    "})().catch(e=>{ console.error(e); process.exit(1); });",
  ].join("\n");
}

/** UTF-8 safe base64 encoding — handles characters outside Latin1 range */
function utf8ToBase64(str: string): string {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

interface BuildRequest {
  action: "start" | "setup" | "rebuild" | "status" | "download" | "download-phase1-source" | "cleanup" | "delete-repo" | "generate-keystore";
  projectZip?: string;
  projectName?: string;
  runId?: number;
  repoName?: string;
  commitSha?: string;
  buildMode?: "capacitor-source" | "prebuilt-project" | "github-repo";
  appName?: string;
  packageName?: string;
  plugins?: string[];
  sourceRepoUrl?: string;
  sourceBranch?: string;
  signingMode?: "debug" | "release";
  keystorePassword?: string;
  keyAlias?: string;
  keyPassword?: string;
  keystoreBase64?: string;
  iconDataUrl?: string;
  iconForegroundDataUrl?: string;
  iconBackgroundColor?: string;
  splashDataUrl?: string;
  appearanceJson?: string;
  existingRepoName?: string;
  pluginConfigFiles?: { path: string; contentBase64: string }[];
  modifiedFiles?: { path: string; contentBase64: string }[];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const githubToken = normalizeGitHubToken(Deno.env.get("GITHUB_TOKEN"));
    if (!githubToken) {
      return new Response(
        JSON.stringify({
          error: "GITHUB_TOKEN not configured",
          message:
            "A GitHub Personal Access Token is required for cloud builds. Add it as a secret named GITHUB_TOKEN.",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body: BuildRequest = await req.json();

    if (body.action === "start") {
      return await startBuild(body, githubToken);
    } else if (body.action === "setup") {
      return await setupPhase(body, githubToken);
    } else if (body.action === "rebuild") {
      return await rebuildPhase(body, githubToken);
    } else if (body.action === "status") {
      return await checkStatus(body, githubToken);
    } else if (body.action === "download") {
      return await downloadArtifact(body, githubToken);
    } else if (body.action === "download-phase1-source") {
      return await downloadPhase1Source(body, githubToken);
    } else if (body.action === "cleanup" || body.action === "delete-repo") {
      return await cleanupRepo(body, githubToken);
    } else if (body.action === "generate-keystore") {
      return await generateKeystoreAction(body, githubToken);
    }

    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("build-apk error:", message);
    return new Response(
      JSON.stringify({ error: message }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

// ── GitHub API helpers ──

async function githubFetch(
  path: string,
  token: string,
  options: RequestInit = {}
) {
  const url = path.startsWith("http") ? path : `${GITHUB_API}${path}`;
  const headers: Record<string, string> = {
    Authorization: `token ${token}`,
    Accept: "application/vnd.github.v3+json",
    ...(options.headers as Record<string, string> || {}),
  };
  if (options.body) {
    headers["Content-Type"] = "application/json";
  }
  return await fetch(url, { ...options, headers });
}

function normalizeGitHubToken(value?: string | null): string {
  return (value || "")
    .trim()
    .replace(/^['"]|['"]$/g, "")
    .replace(/^(bearer|token)\s+/i, "")
    .trim();
}

async function getAuthenticatedUser(token: string): Promise<string> {
  const res = await githubFetch("/user", token);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Invalid GitHub token: ${res.status} ${text}`);
  }
  const user = await res.json();
  return user.login;
}

// Unique repo name with timestamp to avoid stale repo issues
function getRepoName(projectName: string): string {
  const slug = projectName
    .replace(/[^a-zA-Z0-9]/g, "-")
    .toLowerCase()
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 30);
  return `nb-${slug}-${Date.now()}`;
}

// ── YAML helpers ──

/** Sanitize a string for safe interpolation into YAML / shell commands */
function sanitizeForYaml(value: string): string {
  return value
    .replace(/[`$\\]/g, "")
    .replace(/[\x00-\x1f\x7f]/g, "")
    .replace(/['"]/g, "")
    .trim();
}

function indentBlock(value: string, spaces: number): string {
  const pad = " ".repeat(spaces);
  return value.split("\n").map((line) => `${pad}${line}`).join("\n");
}

/** Build a plugin install step block with correct 6-space YAML indentation */
function buildPluginInstallStep(plugins: string[]): string {
  if (plugins.length === 0) return "";
  // Filter out known invalid/non-existent npm packages
  const INVALID_PACKAGES = new Set([
    "@capacitor/edge-to-edge",
    "@capawesome/capacitor-android-edge-to-edge-support",
  ]);
  const validPlugins = plugins.filter(p => !INVALID_PACKAGES.has(p));
  const skippedPlugins = plugins.filter(p => INVALID_PACKAGES.has(p));

  // Per-plugin install with one retry; record outcome to plugin-install-report.txt
  // so the platform can read why a package didn't land in package.json.
  const lines = validPlugins.flatMap((p) => {
    const safe = sanitizeForYaml(p);
    return [
      `          echo ">>> ${safe}"`,
      `          if npm install "${safe}" --legacy-peer-deps --save 2>&1 | tee -a plugin-install.log; then`,
      `            echo "OK ${safe}" >> plugin-install-report.txt`,
      `          else`,
      `            echo "Retrying ${safe}..."; sleep 2;`,
      `            if npm install "${safe}" --legacy-peer-deps --save 2>&1 | tee -a plugin-install.log; then`,
      `              echo "OK ${safe}" >> plugin-install-report.txt`,
      `            else`,
      `              echo "FAIL ${safe}" >> plugin-install-report.txt`,
      `            fi`,
      `          fi`,
    ];
  });
  const skippedLines = skippedPlugins.map(p => `          echo "SKIP ${sanitizeForYaml(p)}" >> plugin-install-report.txt`);
  return [
    "",
    "      - name: Install Capacitor plugins",
    "        run: |",
    `          echo "=== Installing ${validPlugins.length} Capacitor plugin(s) ==="`,
    `          : > plugin-install-report.txt`,
    ...skippedLines,
    ...lines,
    `          echo "=== Plugin install report ==="`,
    `          cat plugin-install-report.txt`,
    `          # Verify each plugin actually landed in package.json — fail loudly otherwise`,
    `          MISSING=""`,
    ...validPlugins.map(p => {
      const safe = sanitizeForYaml(p);
      return `          node -e "const p=require('./package.json');const d={...(p.dependencies||{}),...(p.devDependencies||{})};process.exit(d['${safe}']?0:1)" || MISSING="$MISSING ${safe}"`;
    }),
    `          if [ -n "$MISSING" ]; then echo "ERROR: plugins missing from package.json after install:$MISSING"; echo "MISSING_FROM_PKG:$MISSING" >> plugin-install-report.txt; fi`,
    "          npx cap sync android || echo 'cap sync warning (non-fatal in Phase 1)'",
    `          echo "=== Plugins synced ==="`,
    "",
  ].join("\n");
}


/**
 * Pre-flight workflow YAML validator. Throws on hard failures so we never
 * push a broken workflow file to GitHub Actions (which would otherwise show
 * the user a cryptic "Workflow failed before any job could start" error).
 */
function validateWorkflowYaml(yaml: string, label: string): void {
  const errors: string[] = [];
  const warnings: string[] = [];
  const lines = yaml.split("\n");

  // Hard error: tabs are illegal in YAML
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes("\t")) {
      errors.push(`Line ${i + 1}: contains tab character (YAML requires spaces)`);
    }
  }

  // Hard error: required top-level keys
  const topLevelKeys = lines
    .filter((l) => /^[A-Za-z_]/.test(l))
    .map((l) => l.split(":")[0].trim());
  for (const required of ["name", "on", "jobs"]) {
    if (!topLevelKeys.includes(required)) {
      errors.push(`Missing required top-level key: "${required}:"`);
    }
  }

  // Indent sanity: every non-empty, non-block-scalar line must be a multiple of 2 spaces
  let inBlockScalar = false;
  let blockIndent = -1;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim()) continue;
    const indent = raw.length - raw.trimStart().length;
    if (inBlockScalar) {
      if (indent <= blockIndent) inBlockScalar = false; else continue;
    }
    if (/[|>][-+]?\s*$/.test(raw.trimEnd())) {
      inBlockScalar = true;
      blockIndent = indent;
      continue;
    }
    if (indent % 2 !== 0) {
      errors.push(`Line ${i + 1}: odd indentation (${indent} spaces) — "${raw.trim().slice(0, 60)}"`);
    }
    if (indent === 0 && !/^#/.test(raw.trim()) && !/^[A-Za-z_][A-Za-z0-9_-]*:\s*($|.)/.test(raw)) {
      errors.push(`Line ${i + 1}: invalid top-level YAML content — "${raw.trim().slice(0, 60)}"`);
    }
    // unmatched single quote (skip if line uses double-quote wrap)
    const sq = (raw.match(/'/g) || []).length;
    const dq = (raw.match(/"/g) || []).length;
    if (sq % 2 !== 0) warnings.push(`Line ${i + 1}: unmatched single quote`);
    if (dq % 2 !== 0) warnings.push(`Line ${i + 1}: unmatched double quote`);
  }

  if (warnings.length) console.warn(`[${label}] YAML warnings:\n  - ${warnings.join("\n  - ")}`);
  if (errors.length) {
    const msg = `Workflow YAML validation failed (${label}):\n  - ${errors.join("\n  - ")}`;
    console.error(msg);
    throw new Error(msg);
  }
  console.log(`[${label}] Workflow validated: ${lines.length} lines, ${warnings.length} warnings, 0 errors`);
}

// ── Step failure classifier ──

interface StepClassification {
  category: string;
  detail: string;
  suggestedFix: string;
}

function classifyFailedStep(stepName: string, logExcerpt: string): StepClassification {
  const lowerStep = stepName.toLowerCase();
  const lowerLog = logExcerpt.toLowerCase();

  if (lowerStep.includes("set up jdk") || lowerStep.includes("setup-java") || lowerStep.includes("java")) {
    return { category: "JDK Setup", detail: `Java setup failed at step: ${stepName}`, suggestedFix: "Check JDK version compatibility. The build uses JDK 21 with Temurin distribution." };
  }
  if (lowerStep.includes("set up node") || lowerStep.includes("setup-node") || lowerStep.includes("node")) {
    return { category: "Node Setup", detail: `Node.js setup failed at step: ${stepName}`, suggestedFix: "Check Node.js version compatibility. The build uses Node 18." };
  }
  if (lowerStep.includes("extract source") || lowerStep.includes("checkout") || lowerStep.includes("clone")) {
    return { category: "Source Extraction", detail: `Source code extraction/checkout failed at step: ${stepName}`, suggestedFix: "Check that the ZIP file contains a valid project with package.json." };
  }
  if (lowerStep.includes("install dep") || lowerStep.includes("npm install")) {
    if (lowerLog.includes("eresolve") || lowerLog.includes("peer dep")) {
      return { category: "Dependency Conflict", detail: "npm peer dependency conflict during install", suggestedFix: "Check package.json for conflicting peer dependencies. Try removing lock files." };
    }
    return { category: "Dependency Install", detail: `npm install failed at step: ${stepName}`, suggestedFix: "Check that all dependencies in package.json are valid and available on npm." };
  }
  if (lowerStep.includes("build web") || lowerStep.includes("build project")) {
    const webBuildLooksSuccessful = lowerLog.includes("built in") || lowerLog.includes("web build complete") || lowerLog.includes("found:");
    if (webBuildLooksSuccessful && lowerLog.includes("process completed with exit code 1")) {
      return {
        category: "Workflow Script",
        detail: `Web build succeeded, but the workflow shell exited non-zero in the post-build output check: ${stepName}`,
        suggestedFix: "Ensure every successful shell step ends with a zero-status command after diagnostic loops, and validate the detected web output directory explicitly."
      };
    }
    if (lowerLog.includes("module not found") || lowerLog.includes("cannot find module")) {
      return { category: "Missing Module", detail: "A required module was not found during web build", suggestedFix: "Ensure all imports exist and dependencies are listed in package.json." };
    }
    if (lowerLog.includes("typescript") || lowerLog.includes("ts(")) {
      return { category: "TypeScript Error", detail: "TypeScript compilation errors during web build", suggestedFix: "Fix TypeScript errors in your source code before building." };
    }
    return { category: "Web Build", detail: `Web project build failed at step: ${stepName}`, suggestedFix: "Check that 'npm run build' works locally. Ensure build output goes to dist/ or build/." };
  }
  if (lowerStep.includes("capacitor") || lowerStep.includes("cap sync") || lowerStep.includes("cap init") || lowerStep.includes("cap add")) {
    return { category: "Capacitor", detail: `Capacitor setup failed at step: ${stepName}`, suggestedFix: "Ensure your project builds successfully and has a valid output directory (dist/build/www)." };
  }
  if (lowerStep.includes("sdk") || lowerStep.includes("sdkmanager")) {
    return { category: "Android SDK", detail: `Android SDK setup failed at step: ${stepName}`, suggestedFix: "SDK platform installation issue. This is usually transient — try rebuilding." };
  }
  if (lowerStep.includes("patch agp") || lowerStep.includes("patch") || lowerStep.includes("variables.gradle")) {
    return { category: "Gradle Config", detail: `Gradle configuration patching failed at step: ${stepName}`, suggestedFix: "Build configuration mismatch. Check AGP and SDK version compatibility." };
  }
  if (lowerStep.includes("gradle") || lowerStep.includes("build debug") || lowerStep.includes("build release") || lowerStep.includes("assemble")) {
    if (lowerLog.includes("checkdebugaarmetadata") || lowerLog.includes("aar metadata") || lowerLog.includes("compilesdk")) {
      return { category: "AAR Metadata", detail: "A dependency requires a higher compileSdk than configured", suggestedFix: "Update compileSdk in variables.gradle to match the required version." };
    }
    if (lowerLog.includes("manifest merger") || lowerLog.includes("manifest merge")) {
      return { category: "Manifest Merge", detail: "AndroidManifest.xml has conflicting entries", suggestedFix: "Add tools:replace attributes to resolve conflicting manifest entries." };
    }
    if (lowerLog.includes("outofmemoryerror") || lowerLog.includes("out of memory")) {
      return { category: "Out of Memory", detail: "Gradle ran out of memory during compilation", suggestedFix: "Reduce project size or increase Gradle heap: org.gradle.jvmargs=-Xmx4g" };
    }
    if (lowerLog.includes("bouncycastle") || lowerLog.includes("bcprov-jdk") || lowerLog.includes("failed to create jar file") || lowerLog.includes("failed to process the entry")) {
      return { category: "Gradle Cache Corruption", detail: "BouncyCastle JAR processing failed — likely a corrupted Gradle cache or Java 21 bytecode incompatibility with JDK 17", suggestedFix: "The Gradle JAR cache has been cleared automatically. Try rebuilding. If it persists, update BouncyCastle to 1.80+ or check plugin dependencies." };
    }
    return { category: "Gradle Build", detail: `Gradle compilation failed at step: ${stepName}`, suggestedFix: "Check the build logs for specific Gradle errors. Ensure SDK versions are compatible." };
  }
  if (lowerStep.includes("upload") || lowerStep.includes("artifact")) {
    return { category: "Artifact Upload", detail: `Artifact upload failed at step: ${stepName}`, suggestedFix: "The APK may not have been generated. Check previous build steps for errors." };
  }
  if (lowerStep.includes("plugin") || lowerStep.includes("capacitor plugin")) {
    if (lowerLog.includes("404") || lowerLog.includes("not found") || lowerLog.includes("e404")) {
      return { category: "Plugin Not Found", detail: `One or more Capacitor plugins do not exist on npm. Failed at step: ${stepName}`, suggestedFix: "Check that all enabled plugins have valid npm package names. Remove any plugins that return 404 errors." };
    }
    return { category: "Plugin Install", detail: `Plugin installation failed at step: ${stepName}`, suggestedFix: "One or more Capacitor plugins could not be installed. Check plugin compatibility." };
  }

  // Generic fallback
  return { category: "Build Error", detail: `Failed at step: ${stepName}`, suggestedFix: "Check the build logs for specific error details." };
}

// ── Workflow YAML generators ──

/**
 * Generates the GitHub Actions workflow for Capacitor source builds.
 * Uses Node 18 + JDK 21 + AGP 8.7.3 + Gradle 8.10.2 (matching versionMatrix.ts).
 */
function getCapacitorSourceWorkflow(appName: string, packageName: string, plugins: string[], signingMode: string = "debug", keystorePassword: string = "android", keyAlias: string = "release-key", keyPassword: string = "android"): string {
  const safeAppName = sanitizeForYaml(appName);
  const safePackageName = sanitizeForYaml(packageName);
  const pluginInstallStep = buildPluginInstallStep(plugins);
  const isRelease = signingMode === "release";
  const nonce = crypto.randomUUID();

  return `name: Build APK (Capacitor Source)

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  actions: write

env:
  CI: "true"
  VITE_SUPABASE_URL: "https://placeholder.supabase.co"
  VITE_SUPABASE_PUBLISHABLE_KEY: "placeholder"
  VITE_SUPABASE_ANON_KEY: "placeholder"
  VITE_SUPABASE_PROJECT_ID: "placeholder"

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4

      - name: Preflight diagnostics
        run: |
          echo "=== Preflight Diagnostics ==="
          echo "OS: \$(uname -a)"
          echo "Runner: \$RUNNER_OS"
          echo "ANDROID_HOME: \${ANDROID_HOME:-not set}"
          echo "Working directory: \$(pwd)"
          echo "Contents:"
          ls -la
          echo "Disk space:"
          df -h /
          echo "=== End Diagnostics ==="

      - name: Set up Node.js 18
        uses: actions/setup-node@v4
        with:
          node-version: '18'

      - name: Set up JDK 21
        uses: actions/setup-java@v4
        with:
          java-version: '21'
          distribution: 'temurin'

      - name: Clean Gradle cache
        run: |
          rm -rf ~/.gradle/caches/jars-9 || true
          rm -rf ~/.gradle/caches/transforms-* || true
          echo "Gradle JAR and transform caches cleared"

      - name: Verify environment
        run: |
          echo "Node: \$(node --version)"
          echo "npm: \$(npm --version)"
          echo "Java: \$(java -version 2>&1 | head -1)"
          echo "ANDROID_HOME: \$ANDROID_HOME"

      - name: Extract source code
        run: |
          echo "=== Extracting source code ==="
          unzip -o source.zip -d project-src
          # Monorepo-aware project root picker — scores candidates by Capacitor/build presence.
          node -e "const fs=require('fs'),path=require('path');function walk(d,depth,out){if(depth>3||!fs.existsSync(d))return;for(const e of fs.readdirSync(d,{withFileTypes:true})){if(e.name==='node_modules'||e.name.startsWith('.'))continue;const p=path.join(d,e.name);if(e.isDirectory())walk(p,depth+1,out);}if(fs.existsSync(path.join(d,'package.json')))out.push(d);}const c=[];walk('project-src',0,c);function s(p){try{const j=JSON.parse(fs.readFileSync(path.join(p,'package.json'),'utf8'));const d={...j.dependencies,...j.devDependencies};let x=0;if(d['@capacitor/core'])x+=100;if(j.scripts&&j.scripts.build)x+=50;if(d.vite||d.next||d['react-scripts']||d['@angular/core']||d.nuxt||d.svelte)x+=20;if(Array.isArray(j.workspaces))x-=200;return x-p.split('/').length;}catch(e){return -999;}}c.sort((a,b)=>s(b)-s(a));console.log(c[0]||'');" > .project-root.txt
          PROJECT_ROOT=\$(cat .project-root.txt); rm -f .project-root.txt
          if [ -n "\$PROJECT_ROOT" ]; then echo "[monorepo] picked workspace: \$PROJECT_ROOT"; fi
          if [ -z "\$PROJECT_ROOT" ]; then
            echo "No package.json found — checking for static HTML project..."
            STATIC_ROOT=\$(find project-src -maxdepth 3 -name "index.html" -not -path "*/node_modules/*" -exec dirname {} \\; | head -1)
            if [ -z "\$STATIC_ROOT" ]; then
              echo "ERROR: No package.json AND no index.html found in uploaded source!"
              exit 1
            fi
            PROJECT_ROOT="\$STATIC_ROOT"
            echo "Detected static HTML project at: \$PROJECT_ROOT (synthesizing package.json)"
            cat > "\$PROJECT_ROOT/package.json" <<'STATICPKG'
          {
            "name": "static-html-app",
            "version": "1.0.0",
            "private": true,
            "scripts": {
              "build": "node -e \"const fs=require('fs'),path=require('path');fs.mkdirSync('dist',{recursive:true});function cp(s,d){for(const e of fs.readdirSync(s,{withFileTypes:true})){if(e.name==='node_modules'||e.name==='dist'||e.name==='android'||e.name==='ios'||e.name.startsWith('.'))continue;const sp=path.join(s,e.name),dp=path.join(d,e.name);if(e.isDirectory()){fs.mkdirSync(dp,{recursive:true});cp(sp,dp);}else fs.copyFileSync(sp,dp);}}cp('.','dist');console.log('static copy → dist');\""
            }
          }
          STATICPKG
          fi
          echo "Found project root: \$PROJECT_ROOT"
          shopt -s dotglob
          cp -r "\$PROJECT_ROOT"/* ./ 2>/dev/null || true
          shopt -u dotglob
          rm -rf project-src source.zip
          rm -f capacitor.config.ts capacitor.config.js capacitor.config.json
          echo "=== Source extracted ==="
          ls -la
          echo "=== package.json contents ==="
          cat package.json | head -30


      - name: Install dependencies
        run: |
          echo "=== Installing project dependencies ==="
          rm -f bun.lockb bun.lock yarn.lock pnpm-lock.yaml
          npm install --legacy-peer-deps
          echo "=== Dependencies installed ==="

      - name: Build web project
        run: |
          echo "=== Building web project ==="
          npm run build 2>&1 || {
            echo "Build failed, checking for alternative build scripts..."
            npm run build:prod 2>&1 || npm run generate 2>&1 || {
              echo "ERROR: Could not build the project"
              exit 1
            }
          }
          echo "=== Checking build output directories ==="
          ls -la
          for dir in dist build www out .output/public .next/static public; do
            if [ -d "\$dir" ]; then
              echo "Found output directory: \$dir"
              ls -la "\$dir" | head -10
            fi
          done

      - name: Lint check (non-blocking)
        run: |
          echo "=== Running lint check ==="
          npx eslint . --ext .ts,.tsx,.js,.jsx --max-warnings 999 2>&1 || echo "Lint check completed with warnings (non-blocking)"
          echo "=== Lint check done ==="
        continue-on-error: true

      - name: TypeScript check (non-blocking)
        run: |
          echo "=== Running TypeScript check ==="
          npx tsc --noEmit 2>&1 || echo "TypeScript check completed with errors (non-blocking)"
          echo "=== TypeScript check done ==="
        continue-on-error: true

      - name: Inject plugin config files
        run: |
          echo "=== Injecting plugin config files ==="
          if [ -f google-services.json ]; then
            mkdir -p android/app
            cp google-services.json android/app/google-services.json
            echo "Copied google-services.json to android/app/"
          fi
          if [ -f GoogleService-Info.plist ]; then
            echo "Found GoogleService-Info.plist (iOS config)"
          fi
          echo "=== Plugin config injection done ==="

      - name: Install Capacitor
        run: |
          echo "=== Detecting Capacitor version ==="
          CAP_VERSION=\$(node -e "try{const p=require('./package.json');console.log((p.dependencies&&p.dependencies['@capacitor/core'])||(p.devDependencies&&p.devDependencies['@capacitor/core'])||'6.2.0')}catch(e){console.log('6.2.0')}" | sed 's/[\\^~>=<]//g')
          echo "Using Capacitor version: \$CAP_VERSION"
          npm install @capacitor/core@\$CAP_VERSION @capacitor/cli@\$CAP_VERSION --legacy-peer-deps
          
          WEB_DIR=""
          for dir in dist build www out .output/public; do
            if [ -d "\$dir" ] && [ "\$(ls -A \$dir 2>/dev/null)" ]; then
              WEB_DIR="\$dir"
              break
            fi
          done
          
          if [ -z "\$WEB_DIR" ]; then
            echo "WARNING: No build output directory found. Creating fallback dist/"
            WEB_DIR="dist"
            mkdir -p dist
            echo "<!DOCTYPE html><html><head><title>App</title></head><body><div id=root></div></body></html>" > dist/index.html
          fi
          
          echo "Using web-dir: \$WEB_DIR"
          rm -f capacitor.config.ts capacitor.config.js capacitor.config.json
          npx cap init "${safeAppName}" "${safePackageName}" --web-dir "\$WEB_DIR"
          echo "=== Cap init complete ==="
          cat capacitor.config.ts 2>/dev/null || cat capacitor.config.json 2>/dev/null || echo "No cap config found"
          
          npm install @capacitor/android@\$CAP_VERSION --legacy-peer-deps
          npx cap add android
          echo "=== Capacitor initialized ==="
${pluginInstallStep}
      - name: Inject back button handler
        run: |
          echo "=== Injecting back button handler ==="
          npm install @capacitor/app --legacy-peer-deps || echo "capacitor/app already present"
          MAIN_FILE=\$(find . -name "main.ts" -o -name "main.tsx" -o -name "index.ts" -o -name "index.tsx" | grep -v node_modules | head -1)
          if [ -n "\$MAIN_FILE" ]; then
            cat >> "\$MAIN_FILE" << 'BACKBUTTON'

          // Auto-injected: Capacitor back button handler
          import { App as CapApp } from '@capacitor/app';
          CapApp.addListener('backButton', ({ canGoBack }) => {
            if (canGoBack) { window.history.back(); }
            else { CapApp.exitApp(); }
          });
          BACKBUTTON
            echo "Back button handler injected into \$MAIN_FILE"
          else
            echo "No main entry file found, skipping back button injection"
          fi
          echo "=== Back button injection complete ==="

      - name: NativeBridge — Generate Exact-Size Android Assets
        run: |
          echo "=== NativeBridge custom asset generator ==="
          if [ ! -f icon.png ]; then
            echo "No icon.png found — skipping (Capacitor defaults will be used)."
            exit 0
          fi
          npm install --save-dev sharp --legacy-peer-deps || {
            echo "sharp install failed — leaving Capacitor default icons in place."
            exit 0
          }
          mkdir -p scripts
          cat > scripts/nativebridge-generate-android-assets.cjs <<'NBASSETS'
${indentBlock(getAssetGeneratorScript(), 10)}
          NBASSETS
          SPLASH_ARG=""; [ -f splash.png ] && SPLASH_ARG="--splash splash.png"
          FG_ARG=""; [ -f icon_fg.png ] && FG_ARG="--foreground icon_fg.png"
          node scripts/nativebridge-generate-android-assets.cjs --source icon.png \$FG_ARG \$SPLASH_ARG --res android/app/src/main/res || echo "Asset generator returned non-zero (continuing)"
          echo "=== Asset generation complete ==="
          find android/app/src/main/res/mipmap-* -type f 2>/dev/null | head -20 || echo "No mipmap files found"
          # Deduplicate launcher resources (PNG wins over XML) to avoid mergeDebugResources duplicate-resource errors
          find android/app/src/main/res -type d \\( -name 'drawable*' -o -name 'mipmap*' \\) 2>/dev/null | while IFS= read -r dir; do
            for base in ic_launcher_background ic_launcher_foreground ic_launcher ic_launcher_round; do
              if [ -f "\$dir/\$base.png" ] && [ -f "\$dir/\$base.xml" ]; then
                echo "[dedup] Removing \$dir/\$base.xml (PNG takes precedence)"
                rm -f "\$dir/\$base.xml"
              fi
            done
          done || true

      - name: NativeBridge — Apply Appearance Config
        run: |
          if [ ! -f appearance.json ]; then echo "No appearance.json — skipping"; exit 0; fi
          if [ -f splash.png ]; then
            for d in drawable drawable-port-mdpi drawable-port-hdpi drawable-port-xhdpi drawable-port-xxhdpi drawable-port-xxxhdpi drawable-land-mdpi drawable-land-hdpi drawable-land-xhdpi drawable-land-xxhdpi drawable-land-xxxhdpi; do
              [ -d "android/app/src/main/res/\$d" ] && cp splash.png "android/app/src/main/res/\$d/splash.png" || true
            done
          fi
          cat > /tmp/apply-appearance.cjs <<'NBAPP'
          const fs=require("fs"),path=require("path"),{execSync}=require("child_process");
          const cfg=JSON.parse(fs.readFileSync("appearance.json","utf8"));
          const sb=cfg.statusBar||{},sp=cfg.splash||{},ee=cfg.edgeToEdge||{};
          const wc=(dir,bg)=>{fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,"colors.xml"),'<?xml version="1.0" encoding="utf-8"?>\\n<resources>\\n  <color name="colorPrimary">'+(sb.color||"#000000")+'</color>\\n  <color name="colorPrimaryDark">'+(sb.color||"#000000")+'</color>\\n  <color name="colorAccent">'+(sb.color||"#000000")+'</color>\\n  <color name="ic_launcher_background">'+bg+'</color>\\n  <color name="splash_background">'+bg+'</color>\\n</resources>\\n');};
          wc("android/app/src/main/res/values",sp.bg||"#FFFFFF");
          wc("android/app/src/main/res/values-night",sp.bgDark||"#000000");
          const sp2="android/app/src/main/res/values/styles.xml";
          if(fs.existsSync(sp2)){let s=fs.readFileSync(sp2,"utf8");const lb='<item name="android:windowLightStatusBar">'+(sb.style==="dark"?"true":"false")+'</item>';const cb='<item name="android:statusBarColor">'+(sb.color||"#000000")+'</item>';s=s.replace(/<item name="android:statusBarColor">[\\s\\S]*?<\\/item>/g,"").replace(/<item name="android:windowLightStatusBar">[\\s\\S]*?<\\/item>/g,"");s=s.replace(/(<style name="AppTheme\\.NoActionBar"[^>]*>)/, "\$1\\n        "+cb+"\\n        "+lb);fs.writeFileSync(sp2,s);}
          const cap=["capacitor.config.ts","capacitor.config.json"].find(f=>fs.existsSync(f));
          if(cap&&!fs.readFileSync(cap,"utf8").includes("nativebridge-appearance")){let c=fs.readFileSync(cap,"utf8");const block='/* nativebridge-appearance */\\n  plugins: {\\n    StatusBar: { style: "'+((sb.style||"DEFAULT")+"").toUpperCase()+'", backgroundColor: "'+(sb.color||"#000000")+'", overlaysWebView: '+(ee.enabled?"true":"false")+' },\\n    SplashScreen: { launchShowDuration: '+(sp.durationMs||3000)+', backgroundColor: "'+(sp.bg||"#FFFFFF")+'", androidSplashResourceName: "splash", showSpinner: false }\\n  },';c=c.replace(/(appName:\\s*['"][^'"]+['"]\\s*,)/,"\$1\\n  "+block);fs.writeFileSync(cap,c);}
          if(ee.enabled){try{const bg="android/app/build.gradle";if(fs.existsSync(bg)){let g=fs.readFileSync(bg,"utf8");if(!g.includes("androidx.core:core")){const dep=g.includes("$androidxCoreVersion")?'    implementation "androidx.core:core:$androidxCoreVersion"':'    implementation "androidx.core:core:1.15.0"';g=g.replace(/(dependencies\\s*\\{)/,"$1\\n"+dep);fs.writeFileSync(bg,g);}}const main=execSync("find android/app/src -name MainActivity.java -o -name MainActivity.kt | head -1",{encoding:"utf8"}).trim();if(main){let m=fs.readFileSync(main,"utf8");m=m.replace(/\\n\\s*\\/\\/ True native edge-to-edge[\\s\\S]*?\\n\\s*WindowCompat\\.setDecorFitsSystemWindows\\(getWindow\\(\\),\\s*false\\);/g,"").replace(/\\n\\s*WindowCompat\\.setDecorFitsSystemWindows\\(getWindow\\(\\),\\s*false\\);/g,"");if(main.endsWith(".java")){if(!m.includes("import android.os.Bundle;"))m=m.replace(/(package\\s+[^;]+;\\s*)/,"$1\\nimport android.os.Bundle;\\n");if(!m.includes("import androidx.core.view.WindowCompat;"))m=m.replace(/(package\\s+[^;]+;\\s*)/,"$1\\nimport androidx.core.view.WindowCompat;\\n");m=m.replace(/(super\\.onCreate\\(savedInstanceState\\);)/,"$1\\n        // True native edge-to-edge. super.onCreate(...) must run first so Capacitor creates the WebView.\\n        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);");}else{if(!m.includes("androidx.core.view.WindowCompat"))m=m.replace("import com.getcapacitor.BridgeActivity","import com.getcapacitor.BridgeActivity\\nimport androidx.core.view.WindowCompat");m=m.replace(/(super\\.onCreate\\(savedInstanceState\\))/,"$1\\n        WindowCompat.setDecorFitsSystemWindows(window, false)");}fs.writeFileSync(main,m);console.log("true edge-to-edge applied:",main);}}catch(e){console.warn(e.message);}}
          console.log("Appearance applied.");
          NBAPP
          node /tmp/apply-appearance.cjs || echo "Appearance step warning (non-fatal)"

      - name: NativeBridge — Pre-sync hardening (strip server.url, relativize asset hrefs)
        run: |
          cat > /tmp/nb-presync.cjs <<'NBPRESYNC'
          const fs=require('fs'),path=require('path');
          // 1) Strip any dev server.url from capacitor.config — leaking it makes the APK blank offline.
          for (const f of ['capacitor.config.ts','capacitor.config.js','capacitor.config.json']) {
            if (!fs.existsSync(f)) continue;
            let s=fs.readFileSync(f,'utf8');
            const before=s;
            s=s.replace(/server\s*:\s*\{[^}]*\}\s*,?/g,'');
            s=s.replace(/"server"\s*:\s*\{[^}]*\}\s*,?/g,'');
            if (s!==before){fs.writeFileSync(f,s);console.log('[presync] stripped server.* from',f);}
          }
          // 2) Rewrite absolute asset hrefs in built web output (/assets/* → ./assets/*).
          //    Capacitor serves from http://localhost so root-relative usually works, but many
          //    setups (vite base:'./'/CRA homepage) need this to load on cold start.
          for (const dir of ['dist','build','www','out','.output/public']){
            const idx=path.join(dir,'index.html');
            if (!fs.existsSync(idx)) continue;
            let h=fs.readFileSync(idx,'utf8');
            const before=h;
            h=h.replace(/(src|href)="\/(?!\/)/g,'$1="./');
            if (h!==before){fs.writeFileSync(idx,h);console.log('[presync] relativized hrefs in',idx);}
          }
          NBPRESYNC
          node /tmp/nb-presync.cjs || echo "presync warning (non-fatal)"

      - name: Sync Capacitor
        run: |
          echo "=== Syncing Capacitor ==="
          npx cap sync android
          echo "=== Sync complete ==="

      - name: NativeBridge — Post-sync smoke check (fail fast on blank APK)
        run: |
          ASSETS=android/app/src/main/assets/public
          IDX="\$ASSETS/index.html"
          if [ ! -f "\$IDX" ]; then echo "::error::No index.html in \$ASSETS — APK will be blank."; exit 1; fi
          if ! grep -qE '<script[ >]' "\$IDX"; then
            echo "::warning::index.html has no <script> tags — likely blank APK. (Static HTML projects: ignore if intentional.)"
          fi
          BYTES=\$(wc -c < "\$IDX")
          echo "[smoke] index.html=\$BYTES bytes"
          if [ "\$BYTES" -lt 80 ]; then echo "::error::index.html is essentially empty (\$BYTES bytes) — failing build to avoid shipping a blank APK."; exit 1; fi
          # Verify each referenced local asset actually exists on disk.
          MISSING=0
          for ref in \$(grep -oE '(src|href)="[^"]+"' "\$IDX" | sed -E 's/.*="([^"]+)"/\\1/' | grep -vE '^(https?:|data:|#|mailto:)'); do
            REL=\$(echo "\$ref" | sed 's|^\\./||; s|^/||')
            if [ -n "\$REL" ] && [ ! -e "\$ASSETS/\$REL" ]; then
              echo "::warning::Asset referenced by index.html missing in bundle: \$REL"
              MISSING=\$((MISSING+1))
            fi
          done
          [ "\$MISSING" -gt 0 ] && echo "[smoke] \$MISSING missing asset(s) — APK may render blank." || echo "[smoke] all referenced assets present."



      - name: Install Android SDK platforms
        run: |
          echo "=== Installing Android SDK build-tools ==="
          \$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager --install "platforms;android-36" "build-tools;36.0.0" || echo "SDK install warning (non-fatal)"
          echo "=== SDK setup complete ==="

      - name: Cache Gradle dependencies
        uses: actions/cache@v4
        with:
          path: |
            ~/.gradle/caches
            ~/.gradle/wrapper
          key: gradle-\${{ runner.os }}-\${{ hashFiles('android/**/*.gradle*', 'android/gradle/wrapper/gradle-wrapper.properties') }}
          restore-keys: |
            gradle-\${{ runner.os }}-

      - name: Cache npm dependencies
        uses: actions/cache@v4
        with:
          path: ~/.npm
          key: npm-\${{ runner.os }}-\${{ hashFiles('package-lock.json') }}
          restore-keys: |
            npm-\${{ runner.os }}-

      - name: Patch SDK versions and Gradle wrapper
        run: |
          echo "=== Overwriting android/variables.gradle with versionMatrix values ==="
          printf '%s\\n' 'ext {' '    minSdkVersion = 24' '    compileSdkVersion = 36' '    targetSdkVersion = 36' "    androidxActivityVersion = '1.9.3'" "    androidxAppCompatVersion = '1.7.0'" "    androidxCoordinatorLayoutVersion = '1.2.0'" "    androidxCoreVersion = '1.15.0'" "    androidxFragmentVersion = '1.8.5'" "    coreSplashScreenVersion = '1.0.1'" "    androidxWebkitVersion = '1.12.1'" "    junitVersion = '4.13.2'" "    androidxJunitVersion = '1.2.1'" "    androidxEspressoCoreVersion = '3.6.1'" "    cordovaAndroidVersion = '10.1.1'" '}' > android/variables.gradle
          echo "=== variables.gradle overwritten ==="
          cat android/variables.gradle
          
          echo "=== Patching compileSdk/minSdk in all build.gradle files ==="
          BUILD_GRADLE_FILES=\$(find android -type f -name "build.gradle")
          if [ -z "\$BUILD_GRADLE_FILES" ]; then
            echo "WARNING: No build.gradle files found under android/"
          else
            while IFS= read -r file; do
              sed -i -E \
                -e 's/compileSdk[[:space:]]+[0-9]+/compileSdk 36/g' \
                -e 's/compileSdkVersion[[:space:]]+[0-9]+/compileSdkVersion 36/g' \
                -e 's/minSdk[[:space:]]+[0-9]+/minSdk 24/g' \
                -e 's/minSdkVersion[[:space:]]+[0-9]+/minSdkVersion 24/g' \
                -e 's/targetSdk[[:space:]]+[0-9]+/targetSdk 36/g' \
                -e 's/targetSdkVersion[[:space:]]+[0-9]+/targetSdkVersion 36/g' \
                "\$file" || echo "Warning: SDK patch failed for \$file"
            done <<< "\$BUILD_GRADLE_FILES"
          fi
          
          if [ -f android/gradle/wrapper/gradle-wrapper.properties ]; then
            sed -i 's|distributionUrl=.*|distributionUrl=https\\://services.gradle.org/distributions/gradle-8.10.2-bin.zip|' android/gradle/wrapper/gradle-wrapper.properties
            echo "=== Patched Gradle wrapper ==="
            cat android/gradle/wrapper/gradle-wrapper.properties
          fi
          
          echo "=== Printing app/build.gradle for diagnostics ==="
          cat android/app/build.gradle

      - name: ${isRelease ? "Build Release APK" : "Build Debug APK"}
        working-directory: android
${isRelease ? `        env:
          KEYSTORE_PASSWORD: '${sanitizeForYaml(keystorePassword)}'
          KEY_ALIAS: '${sanitizeForYaml(keyAlias)}'
          KEY_PASSWORD: '${sanitizeForYaml(keyPassword)}'
` : ""}        run: |
          chmod +x gradlew
          echo "=== Building APK with Gradle ==="
${isRelease ? `          # Decode keystore if provided
          if [ -f ../keystore.b64 ]; then
            base64 -d ../keystore.b64 > release.keystore
            echo "=== Release keystore decoded ==="
          else
            echo "=== Generating debug-signed release keystore ==="
            keytool -genkeypair -v -keystore release.keystore \\
              -alias "\$KEY_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 \\
              -storepass "\$KEYSTORE_PASSWORD" -keypass "\$KEY_PASSWORD" \\
              -dname "CN=NativeBridge, O=NativeBridge, L=Unknown, ST=Unknown, C=US"
          fi
          cat > key.properties <<KEYPROPS
          storeFile=release.keystore
          storePassword=\$KEYSTORE_PASSWORD
          keyAlias=\$KEY_ALIAS
          keyPassword=\$KEY_PASSWORD
          KEYPROPS
          if ! grep -q "NativeBridge signing config" app/build.gradle; then
            cat >> app/build.gradle <<'SIGNING'

          // NativeBridge signing config
          def keystoreProperties = new Properties()
          def keystorePropertiesFile = rootProject.file('key.properties')
          if (keystorePropertiesFile.exists()) {
              keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
          }

          android {
              signingConfigs {
                  if (findByName("release") == null) {
                      create("release")
                  }
                  release {
                      storeFile rootProject.file(keystoreProperties["storeFile"] ?: "release.keystore")
                      storePassword keystoreProperties["storePassword"]
                      keyAlias keystoreProperties["keyAlias"]
                      keyPassword keystoreProperties["keyPassword"]
                  }
              }
              buildTypes {
                  release {
                      signingConfig signingConfigs.release
                  }
              }
          }
          SIGNING
          fi
          echo "=== Release signing configured ==="
          ./gradlew assembleRelease --no-daemon --stacktrace
` : `          ./gradlew assembleDebug --no-daemon --stacktrace
`}          echo "=== APK Build complete ==="

      - name: ${isRelease ? "Build Release AAB" : "Build Debug AAB"}
        working-directory: android
        run: |
          echo "=== Building AAB ==="
${isRelease ? `          ./gradlew bundleRelease --no-daemon --stacktrace || echo "AAB build failed (non-fatal)"
` : `          ./gradlew bundleDebug --no-daemon --stacktrace || echo "AAB build failed (non-fatal)"
`}          echo "=== AAB Build complete ==="

      - name: Extract Signing Key Fingerprints
        if: always()
        working-directory: android
        run: |
          echo "=== Extracting Signing Key Fingerprints ==="
          KEYSTORE_FILE=""
          if [ -f "release.keystore" ]; then
            KEYSTORE_FILE="release.keystore"
          else
            KEYSTORE_FILE=\$(find . -name "debug.keystore" -o -name "*.jks" -o -name "*.keystore" 2>/dev/null | head -1)
          fi
          if [ -n "\$KEYSTORE_FILE" ]; then
            STORE_PASS="android"
            if [ -f "key.properties" ]; then
              STORE_PASS=\$(grep '^storePassword=' key.properties | cut -d= -f2-)
            fi
            echo "--- SHA-1 ---"
            keytool -list -v -keystore "\$KEYSTORE_FILE" -storepass "\$STORE_PASS" 2>/dev/null | grep "SHA1:" || echo "N/A"
            echo "--- SHA-256 ---"
            keytool -list -v -keystore "\$KEYSTORE_FILE" -storepass "\$STORE_PASS" 2>/dev/null | grep "SHA256:" || echo "N/A"
            echo "--- MD5 ---"
            keytool -list -v -keystore "\$KEYSTORE_FILE" -storepass "\$STORE_PASS" 2>/dev/null | grep "MD5:" || echo "N/A"
            base64 -w 0 "\$KEYSTORE_FILE" > ../keystore-export.b64 2>/dev/null || echo "Keystore export skipped"
          else
            echo "No keystore found"
          fi

      - name: Upload Keystore
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: keystore-export
          path: keystore-export.b64
          retention-days: 30
          if-no-files-found: warn

      - name: Upload APK
        uses: actions/upload-artifact@v4
        with:
          name: ${isRelease ? "release-apk" : "debug-apk"}
          path: android/app/build/outputs/apk/${isRelease ? "release" : "debug"}/*.apk
          retention-days: 7
          if-no-files-found: error

      - name: Upload AAB
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: ${isRelease ? "release-aab" : "debug-aab"}
          path: android/app/build/outputs/bundle/${isRelease ? "release" : "debug"}/*.aab
          retention-days: 7
          if-no-files-found: warn
# build-nonce: ${nonce}
`;
}

/**
 * Phase 1 Setup Workflow — installs deps, Capacitor + plugins, caches.
 */
function getSetupWorkflow(appName: string, packageName: string, plugins: string[]): string {
  const pluginInstallStep = buildPluginInstallStep(plugins);
  const nonce = crypto.randomUUID();
  return `name: Phase 1 - Setup
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
env:
  CI: "true"
jobs:
  setup:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - name: "Phase 1 - Set up Node.js 18"
        uses: actions/setup-node@v4
        with:
          node-version: "18"
      - name: "Phase 1 - Set up JDK 21"
        uses: actions/setup-java@v4
        with:
          java-version: "21"
          distribution: "temurin"
      - name: "Phase 1 - Extract source code"
        run: |
          unzip -o source.zip -d project-src
          node -e "const fs=require('fs'),path=require('path');function walk(d,depth,out){if(depth>3||!fs.existsSync(d))return;for(const e of fs.readdirSync(d,{withFileTypes:true})){if(e.name==='node_modules'||e.name.startsWith('.'))continue;const p=path.join(d,e.name);if(e.isDirectory())walk(p,depth+1,out);}if(fs.existsSync(path.join(d,'package.json')))out.push(d);}const c=[];walk('project-src',0,c);function s(p){try{const j=JSON.parse(fs.readFileSync(path.join(p,'package.json'),'utf8'));const d={...j.dependencies,...j.devDependencies};let x=0;if(d['@capacitor/core'])x+=100;if(j.scripts&&j.scripts.build)x+=50;if(d.vite||d.next||d['react-scripts']||d['@angular/core']||d.nuxt||d.svelte)x+=20;if(Array.isArray(j.workspaces))x-=200;return x-p.split('/').length;}catch(e){return -999;}}c.sort((a,b)=>s(b)-s(a));console.log(c[0]||'');" > .pr.txt
          PROJECT_ROOT=\$(cat .pr.txt); rm -f .pr.txt
          if [ -z "\$PROJECT_ROOT" ]; then
            STATIC_ROOT=\$(find project-src -maxdepth 3 -name "index.html" -not -path "*/node_modules/*" -exec dirname {} \\; | head -1)
            if [ -z "\$STATIC_ROOT" ]; then echo "No package.json AND no index.html in source.zip"; exit 1; fi
            PROJECT_ROOT="\$STATIC_ROOT"
            echo "Static HTML detected → synthesizing package.json at \$PROJECT_ROOT"
            cat > "\$PROJECT_ROOT/package.json" <<'STATICPKG'
          {"name":"static-html-app","version":"1.0.0","private":true,"scripts":{"build":"node -e \"const fs=require('fs'),path=require('path');fs.mkdirSync('dist',{recursive:true});function cp(s,d){for(const e of fs.readdirSync(s,{withFileTypes:true})){if(e.name==='node_modules'||e.name==='dist'||e.name==='android'||e.name==='ios'||e.name.startsWith('.'))continue;const sp=path.join(s,e.name),dp=path.join(d,e.name);if(e.isDirectory()){fs.mkdirSync(dp,{recursive:true});cp(sp,dp);}else fs.copyFileSync(sp,dp);}}cp('.','dist');console.log('static copy → dist');\""}}
          STATICPKG
          fi
          shopt -s dotglob
          cp -r "\$PROJECT_ROOT"/* ./ 2>/dev/null || true
          shopt -u dotglob
          rm -rf project-src source.zip
          rm -f capacitor.config.ts capacitor.config.js capacitor.config.json

      - name: "Phase 1 - Install npm dependencies"
        run: |
          rm -f bun.lockb bun.lock yarn.lock pnpm-lock.yaml
          npm install --legacy-peer-deps
      - name: "Phase 1 - Install Capacitor + Android platform"
        run: |
          CAP_VERSION=\$(node -e "try{const p=require('./package.json');console.log((p.dependencies&&p.dependencies['@capacitor/core'])||(p.devDependencies&&p.devDependencies['@capacitor/core'])||'6.2.0')}catch(e){console.log('6.2.0')}" | sed 's/[\\^~>=<]//g')
          npm install @capacitor/core@\$CAP_VERSION @capacitor/cli@\$CAP_VERSION @capacitor/android@\$CAP_VERSION --legacy-peer-deps
          # Build web output (best-effort) so cap add android does not complain
          if ! npm run build 2>/dev/null; then
            mkdir -p dist
            [ -f dist/index.html ] || echo "<!DOCTYPE html><html><body></body></html>" > dist/index.html
          fi
          rm -f capacitor.config.ts capacitor.config.js capacitor.config.json
          npx cap init "${sanitizeForYaml(appName)}" "${sanitizeForYaml(packageName)}" --web-dir "dist" || true
          npx cap add android || echo "cap add android may have failed (will retry in Phase 2)"
${pluginInstallStep}
      - name: "Phase 1 - Generate manifest"
        run: |
          cat > /tmp/gen-manifest.cjs <<'GENMANIFEST'
          const fs = require('fs');
          const path = require('path');
          const p = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
          const deps = { ...(p.dependencies || {}), ...(p.devDependencies || {}) };
          let report = '';
          try { report = fs.readFileSync('plugin-install-report.txt', 'utf8'); } catch (e) {}
          const reportLines = report.split('\\n').filter(Boolean);
          const pluginsInstalled = reportLines.filter(l => l.startsWith('OK ')).map(l => l.slice(3).trim());
          const pluginsFailed    = reportLines.filter(l => l.startsWith('FAIL ')).map(l => l.slice(5).trim());
          const pluginsSkipped   = reportLines.filter(l => l.startsWith('SKIP ')).map(l => l.slice(5).trim());
          const m = {
            appRoot: './',
            installedDeps: Object.keys(p.dependencies || {}).map(k => k + '@' + p.dependencies[k]),
            installedDevDeps: Object.keys(p.devDependencies || {}).map(k => k + '@' + p.devDependencies[k]),
            plugins: Object.keys(deps).filter(k => k.startsWith('@capacitor/') || k.startsWith('capacitor-') || k.startsWith('@capawesome/') || k.includes('cordova-plugin')),
            pluginsInstalled, pluginsFailed, pluginsSkipped,
            hasAndroidFolder: fs.existsSync('android'),
            buildOutputDir: fs.existsSync('dist') ? 'dist' : (fs.existsSync('build') ? 'build' : 'dist'),
          };
          fs.writeFileSync('phase1-manifest.json', JSON.stringify(m, null, 2));
          console.log(JSON.stringify(m, null, 2));
          GENMANIFEST
          node /tmp/gen-manifest.cjs
      - name: "Phase 1 - Bundle source artifact"
        run: |
          mkdir -p phase1-out
          cp package.json phase1-out/ 2>/dev/null || true
          cp package-lock.json phase1-out/ 2>/dev/null || true
          cp capacitor.config.json phase1-out/ 2>/dev/null || true
          cp capacitor.config.ts phase1-out/ 2>/dev/null || true
          cp phase1-manifest.json phase1-out/ 2>/dev/null || true
          cp plugin-install-report.txt phase1-out/ 2>/dev/null || true
          if [ -d android ]; then cp -r android phase1-out/android; fi
          cd phase1-out && zip -r ../phase1-source.zip . > /dev/null && cd ..
          ls -la phase1-source.zip
      - name: "Phase 1 - Cache npm"
        uses: actions/cache/save@v4
        continue-on-error: true
        with:
          path: |
            ~/.npm
            node_modules
          key: npm-setup-\${{ runner.os }}-\${{ hashFiles('package-lock.json') }}
      - name: "Phase 1 - Report installed"
        run: |
          echo "=== SETUP_COMPLETE ==="
          npm ls --depth=0 2>/dev/null | tail -30
      - name: "Phase 1 - Upload source artifact"
        uses: actions/upload-artifact@v4
        with:
          name: phase1-source
          path: phase1-source.zip
          retention-days: 1
# build-nonce: ${nonce}
`;
}

/**
 * Phase 3 Rebuild Workflow — restores caches, builds, Gradle.
 */
function getRebuildWorkflow(appName: string, packageName: string, signingMode: string = "debug", keystorePassword: string = "android", keyAlias: string = "release-key", keyPassword: string = "android", plugins: string[] = []): string {
  const safeAppName = sanitizeForYaml(appName);
  const safePackageName = sanitizeForYaml(packageName);
  const isRelease = signingMode === "release";
  const nonce = crypto.randomUUID();
  // Reconcile installed plugins with the CURRENT enabled list so toggling a
  // plugin OFF actually removes it on rebuild (instead of relying on the
  // stale package.json from Phase 1).
  const desiredSet = JSON.stringify(plugins);
  const reinstallStep = plugins.length > 0 ? buildPluginInstallStep(plugins) : "";
  return `name: Phase 3 - Build APK
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  actions: write
env:
  CI: "true"
  VITE_SUPABASE_URL: "https://placeholder.supabase.co"
  VITE_SUPABASE_PUBLISHABLE_KEY: "placeholder"
  VITE_SUPABASE_ANON_KEY: "placeholder"
  VITE_SUPABASE_PROJECT_ID: "placeholder"
jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4
      - name: Set up Node.js 18
        uses: actions/setup-node@v4
        with:
          node-version: '18'
      - name: Set up JDK 21
        uses: actions/setup-java@v4
        with:
          java-version: '21'
          distribution: 'temurin'
      - name: Extract source code
        run: |
          unzip -o source.zip -d project-src
          node -e "const fs=require('fs'),path=require('path');function walk(d,depth,out){if(depth>3||!fs.existsSync(d))return;for(const e of fs.readdirSync(d,{withFileTypes:true})){if(e.name==='node_modules'||e.name.startsWith('.'))continue;const p=path.join(d,e.name);if(e.isDirectory())walk(p,depth+1,out);}if(fs.existsSync(path.join(d,'package.json')))out.push(d);}const c=[];walk('project-src',0,c);function s(p){try{const j=JSON.parse(fs.readFileSync(path.join(p,'package.json'),'utf8'));const d={...j.dependencies,...j.devDependencies};let x=0;if(d['@capacitor/core'])x+=100;if(j.scripts&&j.scripts.build)x+=50;if(d.vite||d.next||d['react-scripts']||d['@angular/core']||d.nuxt||d.svelte)x+=20;if(Array.isArray(j.workspaces))x-=200;return x-p.split('/').length;}catch(e){return -999;}}c.sort((a,b)=>s(b)-s(a));console.log(c[0]||'');" > .pr.txt
          PROJECT_ROOT=\$(cat .pr.txt); rm -f .pr.txt
          if [ -z "\$PROJECT_ROOT" ]; then exit 1; fi
          shopt -s dotglob && cp -r "\$PROJECT_ROOT"/* ./ 2>/dev/null || true && shopt -u dotglob
          rm -rf project-src source.zip
          rm -f capacitor.config.ts capacitor.config.js capacitor.config.json
      - name: 'Phase 3 · Restore npm cache'
        id: npm-cache
        uses: actions/cache@v4
        continue-on-error: true
        with:
          path: |
            ~/.npm
            node_modules
          key: npm-rebuild-\${{ runner.os }}-\${{ hashFiles('package.json') }}
          restore-keys: |
            npm-rebuild-\${{ runner.os }}-
            npm-setup-\${{ runner.os }}-
      - name: 'Phase 3 · Restore Gradle cache'
        uses: actions/cache@v4
        continue-on-error: true
        with:
          path: |
            ~/.gradle/caches
            ~/.gradle/wrapper
          key: gradle-build-\${{ runner.os }}-\${{ hashFiles('package.json') }}
          restore-keys: |
            gradle-build-\${{ runner.os }}-
            gradle-setup-\${{ runner.os }}-
      - name: 'Phase 3 · Clean Gradle JAR cache'
        run: rm -rf ~/.gradle/caches/jars-9 ~/.gradle/caches/transforms-* || true
      - name: 'Phase 3 · Sync npm dependencies'
        run: |
          rm -f bun.lockb bun.lock yarn.lock pnpm-lock.yaml
          # Always ensure node_modules is present and matches package.json — never trust cache alone
          if [ ! -d "node_modules" ] || [ ! -d "node_modules/.bin" ]; then
            echo "=== Cache miss or incomplete — running fresh npm install ==="
            npm install --legacy-peer-deps --no-audit
          else
            echo "=== node_modules restored from cache, syncing ==="
            npm install --legacy-peer-deps --prefer-offline --no-audit 2>&1 || {
              echo "=== Sync failed, falling back to fresh install ==="
              rm -rf node_modules
              npm install --legacy-peer-deps --no-audit
            }
          fi
          echo "=== Dependencies ready ==="
          ls node_modules/.bin/ 2>/dev/null | head -10 || echo "WARNING: node_modules/.bin missing"
      - name: 'Phase 3 · Reconcile enabled plugins'
        run: |
          # Desired plugin set comes from the platform's current enabled list.
          # Any installed @capacitor/* / @capawesome/* / @capacitor-community/* package
          # NOT in this list (and not also a transitive dep) is uninstalled, so
          # toggling a plugin OFF in the UI actually changes the next build.
          cat > /tmp/desired-plugins.json <<'DPJSON'
          ${desiredSet}
          DPJSON
          node -e "
            const fs=require('fs');
            const desired=new Set(JSON.parse(fs.readFileSync('/tmp/desired-plugins.json','utf8')));
            const pkg=require('./package.json');
            const deps={...(pkg.dependencies||{}), ...(pkg.devDependencies||{})};
            const PLUGIN_PREFIXES=['@capacitor/','@capawesome/','@capawesome-team/','@capacitor-community/','@capacitor-mlkit/','@nicasource/capacitor-','@mozartec/capacitor-','@byteowls/capacitor-','@codetrix-studio/capacitor-'];
            const KEEP=new Set(['@capacitor/core','@capacitor/cli','@capacitor/android','@capacitor/ios','@capacitor/app']);
            const toRemove=Object.keys(deps).filter(k=>PLUGIN_PREFIXES.some(p=>k.startsWith(p)) && !KEEP.has(k) && !desired.has(k));
            fs.writeFileSync('/tmp/plugins-to-remove.txt', toRemove.join('\\n'));
            console.log('Desired:', [...desired]);
            console.log('Removing:', toRemove);
          "
          if [ -s /tmp/plugins-to-remove.txt ]; then
            xargs -a /tmp/plugins-to-remove.txt -r npm uninstall --legacy-peer-deps || echo 'uninstall warning (non-fatal)'
          fi
${reinstallStep}
      - name: 'Phase 3 · Auto-install missing Capacitor packages'
        run: |
          echo "=== Scanning source for @capacitor/* and @capawesome/* imports ==="
          cat > /tmp/scan-missing.cjs <<'SCAN_EOF'
          const fs = require('fs'), path = require('path');
          const pkg = require(process.cwd() + '/package.json');
          const have = new Set([...Object.keys(pkg.dependencies||{}), ...Object.keys(pkg.devDependencies||{})]);
          const found = new Set();
          const re = /(?:from|require\\(\\s*)['"]((?:@capacitor|@capawesome|@capacitor-community)\\/[a-z0-9-]+)['"]/g;
          const walk = (d) => {
            let entries;
            try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
            for (const e of entries) {
              if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
              const p = path.join(d, e.name);
              if (e.isDirectory()) walk(p);
              else if (/\\.(t|j)sx?$/.test(e.name)) {
                const c = fs.readFileSync(p, 'utf8');
                let m; while ((m = re.exec(c))) found.add(m[1]);
              }
            }
          };
          walk('src');
          console.log([...found].filter(p => !have.has(p)).join(' '));
          SCAN_EOF
          MISSING=\$(node /tmp/scan-missing.cjs)
          if [ -n "\$MISSING" ]; then
            echo "=== Installing missing plugin packages: \$MISSING ==="
            npm install \$MISSING --legacy-peer-deps --no-audit --save || echo "WARNING: Some packages failed to install — the build may still fail."
          else
            echo "=== All imported Capacitor packages are present in package.json ==="
          fi
      - name: 'Phase 3 · Build web project'
        run: |
          echo "=== Detecting build script ==="
          BUILD_SCRIPT=""
          for s in build build:prod generate; do
            if node -e "const p=require('./package.json');process.exit(p.scripts&&p.scripts['\$s']?0:1)" 2>/dev/null; then
              BUILD_SCRIPT="\$s"
              break
            fi
          done
          if [ -z "\$BUILD_SCRIPT" ]; then
            echo "WARNING: No build script found in package.json. Available scripts:"
            node -e "console.log(Object.keys(require('./package.json').scripts||{}).join(', '))"
          else
            echo "=== Running: npm run \$BUILD_SCRIPT ==="
            if ! npm run "\$BUILD_SCRIPT" 2>&1 | tee /tmp/nativebridge-web-build.log; then
              EXIT=\${PIPESTATUS[0]}
              echo "=== WEB BUILD FAILED (exit \$EXIT). Continuing with any existing output or a safe fallback. Last 80 lines: ==="
              tail -80 /tmp/nativebridge-web-build.log || true
            fi
          fi
          echo "=== Web build complete. Output dirs: ==="
          FOUND_WEB_OUTPUT=""
          for dir in dist build www out .output/public .next; do
            if [ -d "\$dir" ]; then
              FOUND_WEB_OUTPUT="\${FOUND_WEB_OUTPUT} \$dir"
              echo "  found: \$dir (\$(du -sh \$dir 2>/dev/null | cut -f1))"
            fi
          done
          if [ -z "\$FOUND_WEB_OUTPUT" ]; then
            echo "WARNING: No usable web output directory was found — creating minimal dist fallback so native build can continue."
            mkdir -p dist
            cat > dist/index.html <<'NBFALLBACK'
          <!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div></body></html>
          NBFALLBACK
          fi
          true
      - name: 'Phase 3 · Inject plugin config files'
        run: if [ -f google-services.json ]; then mkdir -p android/app && cp google-services.json android/app/google-services.json; fi
      - name: 'Phase 3 · Setup Capacitor'
        run: |
          CAP_VERSION=\$(node -e "try{const p=require('./package.json');console.log((p.dependencies&&p.dependencies['@capacitor/core'])||(p.devDependencies&&p.devDependencies['@capacitor/core'])||'6.2.0')}catch(e){console.log('6.2.0')}" | sed 's/[\\^~>=<]//g')
          npm install @capacitor/core@\$CAP_VERSION @capacitor/cli@\$CAP_VERSION @capacitor/android@\$CAP_VERSION --legacy-peer-deps
          WEB_DIR=""
          for dir in dist build www out .output/public; do if [ -d "\$dir" ] && [ "\$(ls -A \$dir 2>/dev/null)" ]; then WEB_DIR="\$dir"; break; fi; done
          if [ -z "\$WEB_DIR" ]; then WEB_DIR="dist"; mkdir -p dist; echo "<!DOCTYPE html><html><body></body></html>" > dist/index.html; fi
          if [ ! -f capacitor.config.ts ] && [ ! -f capacitor.config.json ] && [ ! -f capacitor.config.js ]; then
            npx cap init "${safeAppName}" "${safePackageName}" --web-dir "\$WEB_DIR"
          else
            echo "Reusing existing capacitor.config"
          fi
          if [ ! -d android ]; then
            npx cap add android
          else
            echo "Reusing existing android/ folder (preserving user mipmap icons & customizations)"
          fi
      - name: 'Phase 3 · Inject back button handler'
        run: |
          npm install @capacitor/app --legacy-peer-deps || true
          MAIN_FILE=\$(find . -name "main.ts" -o -name "main.tsx" -o -name "index.ts" -o -name "index.tsx" | grep -v node_modules | head -1)
          if [ -n "\$MAIN_FILE" ]; then echo "import { App as CapApp } from '@capacitor/app'; CapApp.addListener('backButton', ({ canGoBack }) => { if (canGoBack) window.history.back(); else CapApp.exitApp(); });" >> "\$MAIN_FILE"; fi
      - name: 'Phase 3 · Generate App Icons (NativeBridge exact-size)'
        run: |
          if [ -f icon.png ]; then
            npm install --save-dev sharp --legacy-peer-deps || true
            mkdir -p scripts
            cat > scripts/nativebridge-generate-android-assets.cjs <<'NBASSETS'
${indentBlock(getAssetGeneratorScript(), 12)}
          NBASSETS
            SPLASH_ARG=""; [ -f splash.png ] && SPLASH_ARG="--splash splash.png"
            FG_ARG=""; [ -f icon_fg.png ] && FG_ARG="--foreground icon_fg.png"
            node scripts/nativebridge-generate-android-assets.cjs --source icon.png \$FG_ARG \$SPLASH_ARG --res android/app/src/main/res || echo "Asset generator returned non-zero (continuing)"
          fi
      - name: 'Phase 3 · Deduplicate launcher resources'
        run: |
          # Resolve "Duplicate resources" errors: when both ic_launcher_background.xml and .png
          # (or _foreground.xml and .png) exist in the same res/ folder, keep the PNG (generated
          # by our asset script) and drop the XML so mergeDebugResources doesn't fail.
          find android/app/src/main/res -type d \\( -name 'drawable*' -o -name 'mipmap*' \\) 2>/dev/null | while IFS= read -r dir; do
            for base in ic_launcher_background ic_launcher_foreground ic_launcher ic_launcher_round; do
              if [ -f "\$dir/\$base.png" ] && [ -f "\$dir/\$base.xml" ]; then
                echo "[dedup] Removing \$dir/\$base.xml (PNG takes precedence)"
                rm -f "\$dir/\$base.xml"
              fi
            done
          done || true
      - name: 'Phase 3 · Pre-sync hardening'
        run: |
          for f in capacitor.config.ts capacitor.config.js capacitor.config.json; do
            [ -f "\$f" ] && sed -i -E 's/("?server"?\s*:\s*\{[^}]*\}\s*,?)//g' "\$f" || true
          done
          for d in dist build www out .output/public; do
            [ -f "\$d/index.html" ] && sed -i -E 's/(src|href)="\/(?!\/)/\\1="\.\//g' "\$d/index.html" || true
          done
      - name: 'Phase 3 · Sync Capacitor'
        run: npx cap sync android
      - name: 'Phase 3 · Post-sync smoke check'
        run: |
          IDX=android/app/src/main/assets/public/index.html
          if [ ! -f "\$IDX" ]; then echo "::error::No index.html synced — APK will be blank."; exit 1; fi
          B=\$(wc -c < "\$IDX"); echo "[smoke] \$B bytes"
          [ "\$B" -lt 80 ] && { echo "::error::index.html essentially empty — blank APK."; exit 1; } || true
          grep -qE '<script[ >]' "\$IDX" || echo "::warning::No <script> tags in index.html"

      - name: 'Phase 3 · Install Android SDK'
        run: \$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager --install "platforms;android-36" "build-tools;36.0.0" || true
      - name: 'Phase 3 · Patch SDK versions'
        run: |
          printf '%s\\n' 'ext {' '    minSdkVersion = 24' '    compileSdkVersion = 36' '    targetSdkVersion = 36' "    androidxActivityVersion = '1.9.3'" "    androidxAppCompatVersion = '1.7.0'" "    androidxCoordinatorLayoutVersion = '1.2.0'" "    androidxCoreVersion = '1.15.0'" "    androidxFragmentVersion = '1.8.5'" "    coreSplashScreenVersion = '1.0.1'" "    androidxWebkitVersion = '1.12.1'" "    junitVersion = '4.13.2'" "    androidxJunitVersion = '1.2.1'" "    androidxEspressoCoreVersion = '3.6.1'" "    cordovaAndroidVersion = '10.1.1'" '}' > android/variables.gradle
          find android -type f -name "build.gradle" | while IFS= read -r file; do sed -i -E -e 's/compileSdk[[:space:]]+[0-9]+/compileSdk 36/g' -e 's/compileSdkVersion[[:space:]]+[0-9]+/compileSdkVersion 36/g' -e 's/minSdk[[:space:]]+[0-9]+/minSdk 24/g' -e 's/targetSdk[[:space:]]+[0-9]+/targetSdk 36/g' "\$file" || true; done
          if [ -f android/gradle/wrapper/gradle-wrapper.properties ]; then sed -i 's|distributionUrl=.*|distributionUrl=https\\://services.gradle.org/distributions/gradle-8.10.2-bin.zip|' android/gradle/wrapper/gradle-wrapper.properties; fi
      - name: 'Phase 3 · ${isRelease ? "Build Release APK" : "Build Debug APK"}'
        working-directory: android
${isRelease ? `        env:
          KEYSTORE_PASSWORD: '${sanitizeForYaml(keystorePassword)}'
          KEY_ALIAS: '${sanitizeForYaml(keyAlias)}'
          KEY_PASSWORD: '${sanitizeForYaml(keyPassword)}'` : ""}
        run: |
          chmod +x gradlew
${isRelease ? `          if [ -f ../keystore.b64 ]; then base64 -d ../keystore.b64 > release.keystore; else keytool -genkeypair -v -keystore release.keystore -alias "$KEY_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 -storepass "$KEYSTORE_PASSWORD" -keypass "$KEY_PASSWORD" -dname "CN=NativeBridge, O=NativeBridge"; fi
          cat > key.properties <<KEYPROPS
          storeFile=release.keystore
          storePassword=$KEYSTORE_PASSWORD
          keyAlias=$KEY_ALIAS
          keyPassword=$KEY_PASSWORD
          KEYPROPS
          ./gradlew assembleRelease --no-daemon --stacktrace` : `          ./gradlew assembleDebug --no-daemon --stacktrace`}
      # AAB build skipped — focusing on APK builds for now
      - name: Extract Signing Key Fingerprints
        if: always()
        working-directory: android
        run: |
          KEYSTORE_FILE=""; if [ -f "release.keystore" ]; then KEYSTORE_FILE="release.keystore"; else KEYSTORE_FILE=\$(find . -name "debug.keystore" -o -name "*.jks" -o -name "*.keystore" 2>/dev/null | head -1); fi
          if [ -n "\$KEYSTORE_FILE" ]; then STORE_PASS="android"; if [ -f "key.properties" ]; then STORE_PASS=\$(grep '^storePassword=' key.properties | cut -d= -f2-); fi; keytool -list -v -keystore "\$KEYSTORE_FILE" -storepass "\$STORE_PASS" 2>/dev/null | grep -E "SHA1:|SHA256:|MD5:" || true; base64 -w 0 "\$KEYSTORE_FILE" > ../keystore-export.b64 2>/dev/null || true; fi
      - name: Upload Keystore
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: keystore-export
          path: keystore-export.b64
          retention-days: 30
          if-no-files-found: warn
      - name: Upload APK
        uses: actions/upload-artifact@v4
        with:
          name: ${isRelease ? "release-apk" : "debug-apk"}
          path: android/app/build/outputs/apk/${isRelease ? "release" : "debug"}/*.apk
          retention-days: 7
          if-no-files-found: error
      # AAB upload skipped — focusing on APK builds for now

# build-nonce: ${nonce}
`;
}

// ── Helper: ensure Actions enabled + eagerly trigger and locate the run ──

async function ensureActionsAndDispatch(
  username: string,
  repoName: string,
  commitSha: string,
  token: string,
  tag: string,
): Promise<{ matchedRun: any; diagnostic: string | null }> {
  let diagnostic: string | null = null;

  // 1) Force-enable Actions on the repo (no-op if already enabled).
  try {
    await githubFetch(`/repos/${username}/${repoName}/actions/permissions`, token, {
      method: "PUT",
      body: JSON.stringify({ enabled: true, allowed_actions: "all" }),
    });
  } catch (e) {
    console.warn(`[${tag}] actions/permissions PUT failed:`, e);
  }

  // 2) Wait briefly for GitHub to index the workflow file we just pushed.
  await new Promise((r) => setTimeout(r, 4000));

  // 3) Eagerly dispatch the workflow — don't wait for `on: push` (which is
  //    unreliable for tree-API commits on brand-new repos).
  let dispatched = false;
  for (let i = 0; i < 4; i++) {
    const dispatchRes = await githubFetch(
      `/repos/${username}/${repoName}/actions/workflows/build.yml/dispatches`,
      token,
      { method: "POST", body: JSON.stringify({ ref: "main" }) },
    );
    if (dispatchRes.ok) {
      dispatched = true;
      console.log(`[${tag}] workflow_dispatch sent (attempt ${i + 1})`);
      break;
    }
    const errTxt = (await dispatchRes.text()).slice(0, 200);
    console.warn(`[${tag}] dispatch attempt ${i + 1} -> ${dispatchRes.status}: ${errTxt}`);
    if (dispatchRes.status === 404 || dispatchRes.status === 422) {
      // Workflow not yet registered — retry after backoff.
      await new Promise((r) => setTimeout(r, 3000 * (i + 1)));
      continue;
    }
    diagnostic = `dispatch failed ${dispatchRes.status}: ${errTxt}`;
    break;
  }

  // 4) Poll for the run. Match by SHA first (covers push-triggered runs),
  //    otherwise by the most recent workflow_dispatch run on main.
  let matchedRun: any = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    await new Promise((r) => setTimeout(r, 4000));
    const runsRes = await githubFetch(
      `/repos/${username}/${repoName}/actions/runs?per_page=20`,
      token,
    );
    if (!runsRes.ok) {
      console.error(`[${tag}] runs list ${runsRes.status}`);
      continue;
    }
    const runs = await runsRes.json();
    const list = runs.workflow_runs || [];
    matchedRun =
      list.find((r: any) => r.head_sha === commitSha) ||
      list.find((r: any) => r.event === "workflow_dispatch" && r.head_branch === "main") ||
      null;
    if (matchedRun) break;
    console.log(`[${tag}] poll ${attempt + 1}: no run yet (${list.length} recent, dispatched=${dispatched})`);
  }

  if (!matchedRun && !diagnostic) {
    try {
      const wfRes = await githubFetch(`/repos/${username}/${repoName}/actions/workflows`, token);
      if (wfRes.ok) {
        const wfList = await wfRes.json();
        const total = wfList.total_count ?? wfList.workflows?.length ?? 0;
        const states = (wfList.workflows || []).map((w: any) => `${w.path}=${w.state}`).join(", ");
        diagnostic = `no run after dispatch — workflows: ${total} (${states || "none"})`;
      }
    } catch { /* ignore */ }
  }

  return { matchedRun, diagnostic };
}

// ── Phase 1: Setup action ──

async function setupPhase(body: BuildRequest, token: string) {
  const effectiveProjectName = body.projectName || body.appName || "my-app";
  if (!body.projectZip) {
    return new Response(JSON.stringify({ error: "projectZip is required for setup" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const username = await getAuthenticatedUser(token);
  const repoName = body.existingRepoName || getRepoName(effectiveProjectName);
  let isReusing = false;

  if (body.existingRepoName) {
    const checkRes = await githubFetch(`/repos/${username}/${body.existingRepoName}`, token);
    isReusing = checkRes.ok;
  }
  if (!isReusing) {
    const createRes = await githubFetch("/user/repos", token, { method: "POST", body: JSON.stringify({ name: repoName, description: `NativeBridge setup: ${effectiveProjectName}`, private: true, auto_init: true }) });
    if (!createRes.ok) { const err = await createRes.json(); throw new Error(`Failed to create repo: ${err.message}`); }
    await new Promise(r => setTimeout(r, 2000));
  }

  const mainRefRes = await githubFetch(`/repos/${username}/${repoName}/git/ref/heads/main`, token);
  if (!mainRefRes.ok) throw new Error("Failed to get main ref");
  const mainRef = await mainRefRes.json();
  const baseSha = mainRef.object.sha;

  const workflowYml = getSetupWorkflow(body.appName || "MyApp", body.packageName || "com.nativebridge.app", body.plugins || []);
  validateWorkflowYaml(workflowYml, "setup");

  const treeItems: any[] = [];
  const wfBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: utf8ToBase64(workflowYml), encoding: "base64" }) });
  if (!wfBlobRes.ok) throw new Error("Failed to create workflow blob");
  const wfBlob = await wfBlobRes.json();
  treeItems.push({ path: ".github/workflows/build.yml", mode: "100644", type: "blob", sha: wfBlob.sha });

  const zipBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: body.projectZip, encoding: "base64" }) });
  if (!zipBlobRes.ok) throw new Error("Failed to create source blob");
  const zipBlob = await zipBlobRes.json();
  treeItems.push({ path: "source.zip", mode: "100644", type: "blob", sha: zipBlob.sha });

  const treeRes = await githubFetch(`/repos/${username}/${repoName}/git/trees`, token, { method: "POST", body: JSON.stringify({ tree: treeItems, base_tree: baseSha }) });
  if (!treeRes.ok) throw new Error("Failed to create tree");
  const tree = await treeRes.json();

  const commitRes = await githubFetch(`/repos/${username}/${repoName}/git/commits`, token, { method: "POST", body: JSON.stringify({ message: "NativeBridge: Phase 1 Setup", tree: tree.sha, parents: [baseSha] }) });
  if (!commitRes.ok) throw new Error("Failed to create commit");
  const commit = await commitRes.json();

  await githubFetch(`/repos/${username}/${repoName}/git/refs/heads/main`, token, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: true }) });

  const { matchedRun, diagnostic } = await ensureActionsAndDispatch(
    username, repoName, commit.sha, token, "setup",
  );

  return new Response(JSON.stringify({
    success: true, phase: "setup", repoName, username, runId: matchedRun?.id || null, commitSha: commit.sha, isReusing,
    message: matchedRun ? "Phase 1: Setup started" : "Phase 1: Commit pushed, waiting for workflow to start",
    diagnostic,
    checkUrl: `https://github.com/${username}/${repoName}/actions`,
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

// ── Phase 3: Rebuild action ──

async function rebuildPhase(body: BuildRequest, token: string) {
  if (!body.repoName) {
    return new Response(JSON.stringify({ error: "repoName is required for rebuild" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
  if (!body.projectZip) {
    return new Response(JSON.stringify({ error: "projectZip is required for rebuild" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const username = await getAuthenticatedUser(token);
  const repoName = body.repoName;

  const mainRefRes = await githubFetch(`/repos/${username}/${repoName}/git/ref/heads/main`, token);
  if (!mainRefRes.ok) throw new Error("Failed to get main ref for rebuild");
  const mainRef = await mainRefRes.json();
  const baseSha = mainRef.object.sha;

  const workflowYml = getRebuildWorkflow(
    body.appName || "MyApp", body.packageName || "com.nativebridge.app",
    body.signingMode || "debug", body.keystorePassword || "android",
    body.keyAlias || "release-key", body.keyPassword || "android",
    body.plugins || []
  );
  validateWorkflowYaml(workflowYml, "rebuild");

  const treeItems: any[] = [];

  const wfBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: utf8ToBase64(workflowYml), encoding: "base64" }) });
  if (!wfBlobRes.ok) throw new Error("Failed to create rebuild workflow blob");
  const wfBlob = await wfBlobRes.json();
  treeItems.push({ path: ".github/workflows/build.yml", mode: "100644", type: "blob", sha: wfBlob.sha });

  const zipBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: body.projectZip, encoding: "base64" }) });
  if (!zipBlobRes.ok) throw new Error("Failed to create source blob for rebuild");
  const zipBlob = await zipBlobRes.json();
  treeItems.push({ path: "source.zip", mode: "100644", type: "blob", sha: zipBlob.sha });

  if (body.iconDataUrl) {
    const base64Data = body.iconDataUrl.replace(/^data:image\/[^;]+;base64,/, "");
    const iconBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: base64Data, encoding: "base64" }) });
    if (iconBlobRes.ok) { const iconBlob = await iconBlobRes.json(); treeItems.push({ path: "icon.png", mode: "100644", type: "blob", sha: iconBlob.sha }); }
  }

  if (body.iconForegroundDataUrl) {
    const fgB64 = body.iconForegroundDataUrl.replace(/^data:image\/[^;]+;base64,/, "");
    const fgRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: fgB64, encoding: "base64" }) });
    if (fgRes.ok) { const fgBlob = await fgRes.json(); treeItems.push({ path: "icon_fg.png", mode: "100644", type: "blob", sha: fgBlob.sha }); }
  }

  if (body.keystoreBase64 && body.signingMode === "release") {
    const ksBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: body.keystoreBase64, encoding: "base64" }) });
    if (ksBlobRes.ok) { const ksBlob = await ksBlobRes.json(); treeItems.push({ path: "keystore.b64", mode: "100644", type: "blob", sha: ksBlob.sha }); }
  }

  if (body.pluginConfigFiles?.length) {
    for (const cf of body.pluginConfigFiles) {
      const cfgBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, { method: "POST", body: JSON.stringify({ content: cf.contentBase64, encoding: "base64" }) });
      if (cfgBlobRes.ok) { const cfgBlob = await cfgBlobRes.json(); treeItems.push({ path: cf.path, mode: "100644", type: "blob", sha: cfgBlob.sha }); }
    }
  }

  const treeRes = await githubFetch(`/repos/${username}/${repoName}/git/trees`, token, { method: "POST", body: JSON.stringify({ tree: treeItems, base_tree: baseSha }) });
  if (!treeRes.ok) throw new Error("Failed to create rebuild tree");
  const tree = await treeRes.json();

  const commitRes = await githubFetch(`/repos/${username}/${repoName}/git/commits`, token, { method: "POST", body: JSON.stringify({ message: "NativeBridge: Phase 3 Rebuild", tree: tree.sha, parents: [baseSha] }) });
  if (!commitRes.ok) throw new Error("Failed to create rebuild commit");
  const commit = await commitRes.json();

  await githubFetch(`/repos/${username}/${repoName}/git/refs/heads/main`, token, { method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: true }) });

  const { matchedRun, diagnostic } = await ensureActionsAndDispatch(
    username, repoName, commit.sha, token, "rebuild",
  );

  return new Response(JSON.stringify({
    success: true, phase: "rebuild", repoName, username, runId: matchedRun?.id || null, commitSha: commit.sha,
    message: matchedRun ? "Phase 3: Rebuild started" : "Phase 3: Commit pushed, waiting for workflow to start",
    diagnostic,
    checkUrl: `https://github.com/${username}/${repoName}/actions`,
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

/**
 * Generates a GitHub Actions workflow that clones a user's GitHub repo and builds it with Capacitor.
 */
function getGitHubRepoWorkflow(appName: string, packageName: string, repoUrl: string, branch: string, plugins: string[]): string {
  const safeAppName = sanitizeForYaml(appName);
  const safePackageName = sanitizeForYaml(packageName);
  const safeRepoUrl = sanitizeForYaml(repoUrl);
  const safeBranch = sanitizeForYaml(branch);
  const pluginInstallStep = buildPluginInstallStep(plugins);
  const nonce = crypto.randomUUID();

  return `name: Build APK (GitHub Repo)

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  actions: write

env:
  CI: "true"
  VITE_SUPABASE_URL: "https://placeholder.supabase.co"
  VITE_SUPABASE_PUBLISHABLE_KEY: "placeholder"
  VITE_SUPABASE_ANON_KEY: "placeholder"
  VITE_SUPABASE_PROJECT_ID: "placeholder"

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - name: Preflight diagnostics
        run: |
          echo "=== Preflight Diagnostics ==="
          echo "OS: \$(uname -a)"
          echo "ANDROID_HOME: \${ANDROID_HOME:-not set}"
          echo "=== End Diagnostics ==="

      - name: Clone source repository
        run: |
          echo "=== Cloning ${safeRepoUrl} (branch: ${safeBranch}) ==="
          git clone --depth 1 --branch "${safeBranch}" "${safeRepoUrl}" project-src
          echo "=== Clone complete ==="
          ls -la project-src/

      - name: Set up Node.js 18
        uses: actions/setup-node@v4
        with:
          node-version: '18'

      - name: Set up JDK 21
        uses: actions/setup-java@v4
        with:
          java-version: '21'
          distribution: 'temurin'

      - name: Clean Gradle cache
        run: |
          rm -rf ~/.gradle/caches/jars-9 || true
          rm -rf ~/.gradle/caches/transforms-* || true

      - name: Verify environment
        run: |
          echo "Node: \$(node --version)"
          echo "Java: \$(java -version 2>&1 | head -1)"

      - name: Prepare project
        run: |
          echo "=== Setting up project ==="
          node -e "const fs=require('fs'),path=require('path');function walk(d,depth,out){if(depth>3||!fs.existsSync(d))return;for(const e of fs.readdirSync(d,{withFileTypes:true})){if(e.name==='node_modules'||e.name.startsWith('.'))continue;const p=path.join(d,e.name);if(e.isDirectory())walk(p,depth+1,out);}if(fs.existsSync(path.join(d,'package.json')))out.push(d);}const c=[];walk('project-src',0,c);function s(p){try{const j=JSON.parse(fs.readFileSync(path.join(p,'package.json'),'utf8'));const d={...j.dependencies,...j.devDependencies};let x=0;if(d['@capacitor/core'])x+=100;if(j.scripts&&j.scripts.build)x+=50;if(d.vite||d.next||d['react-scripts']||d['@angular/core']||d.nuxt||d.svelte)x+=20;if(Array.isArray(j.workspaces))x-=200;return x-p.split('/').length;}catch(e){return -999;}}c.sort((a,b)=>s(b)-s(a));console.log(c[0]||'');" > .pr.txt
          PROJECT_ROOT=\$(cat .pr.txt); rm -f .pr.txt
          if [ -z "\$PROJECT_ROOT" ]; then
            echo "ERROR: No package.json found in cloned repo!"
            exit 1
          fi
          echo "Found project root: \$PROJECT_ROOT"
          shopt -s dotglob
          cp -r "\$PROJECT_ROOT"/* ./ 2>/dev/null || true
          shopt -u dotglob
          rm -rf project-src
          rm -f capacitor.config.ts capacitor.config.js capacitor.config.json
          echo "=== Project ready ==="
          ls -la
          cat package.json | head -30

      - name: Install dependencies
        run: |
          rm -f bun.lockb bun.lock yarn.lock pnpm-lock.yaml
          npm install --legacy-peer-deps

      - name: Build web project
        run: |
          npm run build 2>&1 || {
            npm run build:prod 2>&1 || npm run generate 2>&1 || {
              echo "ERROR: Could not build the project"
              exit 1
            }
          }
          for dir in dist build www out .output/public .next/static public; do
            if [ -d "\$dir" ]; then
              echo "Found output directory: \$dir"
            fi
          done

      - name: Lint check (non-blocking)
        run: npx eslint . --ext .ts,.tsx,.js,.jsx --max-warnings 999 2>&1 || echo "Lint completed with warnings"
        continue-on-error: true

      - name: TypeScript check (non-blocking)
        run: npx tsc --noEmit 2>&1 || echo "TSC completed with errors"
        continue-on-error: true

      - name: Inject plugin config files
        run: |
          if [ -f google-services.json ]; then
            mkdir -p android/app
            cp google-services.json android/app/google-services.json
            echo "Copied google-services.json to android/app/"
          fi

      - name: Install Capacitor
        run: |
          CAP_VERSION=\$(node -e "try{const p=require('./package.json');console.log((p.dependencies&&p.dependencies['@capacitor/core'])||(p.devDependencies&&p.devDependencies['@capacitor/core'])||'6.2.0')}catch(e){console.log('6.2.0')}" | sed 's/[\\^~>=<]//g')
          echo "Using Capacitor version: \$CAP_VERSION"
          npm install @capacitor/core@\$CAP_VERSION @capacitor/cli@\$CAP_VERSION --legacy-peer-deps
          WEB_DIR=""
          for dir in dist build www out .output/public; do
            if [ -d "\$dir" ] && [ "\$(ls -A \$dir 2>/dev/null)" ]; then
              WEB_DIR="\$dir"
              break
            fi
          done
          if [ -z "\$WEB_DIR" ]; then
            WEB_DIR="dist"
            mkdir -p dist
            echo "<!DOCTYPE html><html><head><title>App</title></head><body><div id=root></div></body></html>" > dist/index.html
          fi
          echo "Using web-dir: \$WEB_DIR"
          if [ ! -f capacitor.config.ts ] && [ ! -f capacitor.config.json ] && [ ! -f capacitor.config.js ]; then
            npx cap init "${safeAppName}" "${safePackageName}" --web-dir "\$WEB_DIR"
          else
            echo "Reusing existing capacitor.config"
          fi
          npm install @capacitor/android@\$CAP_VERSION --legacy-peer-deps
          if [ ! -d android ]; then
            npx cap add android
          else
            echo "Reusing existing android/ folder (preserving user mipmap icons & customizations)"
          fi
${pluginInstallStep}
      - name: Inject back button handler
        run: |
          echo "=== Injecting back button handler ==="
          npm install @capacitor/app --legacy-peer-deps || echo "capacitor/app already present"
          MAIN_FILE=\$(find . -name "main.ts" -o -name "main.tsx" -o -name "index.ts" -o -name "index.tsx" | grep -v node_modules | head -1)
          if [ -n "\$MAIN_FILE" ]; then
            cat >> "\$MAIN_FILE" << 'BACKBUTTON'

          // Auto-injected: Capacitor back button handler
          import { App as CapApp } from '@capacitor/app';
          CapApp.addListener('backButton', ({ canGoBack }) => {
            if (canGoBack) { window.history.back(); }
            else { CapApp.exitApp(); }
          });
          BACKBUTTON
            echo "Back button handler injected into \$MAIN_FILE"
          else
            echo "No main entry file found, skipping back button injection"
          fi

      - name: Pre-sync hardening
        run: |
          for f in capacitor.config.ts capacitor.config.js capacitor.config.json; do
            [ -f "\$f" ] && sed -i -E 's/("?server"?\s*:\s*\{[^}]*\}\s*,?)//g' "\$f" || true
          done
          for d in dist build www out .output/public; do
            [ -f "\$d/index.html" ] && sed -i -E 's/(src|href)="\/(?!\/)/\\1="\.\//g' "\$d/index.html" || true
          done

      - name: Sync Capacitor
        run: npx cap sync android

      - name: Post-sync smoke check
        run: |
          IDX=android/app/src/main/assets/public/index.html
          [ -f "\$IDX" ] || { echo "::error::No index.html synced"; exit 1; }
          B=\$(wc -c < "\$IDX"); echo "[smoke] \$B bytes"
          [ "\$B" -lt 80 ] && { echo "::error::index.html essentially empty"; exit 1; } || true
          grep -qE '<script[ >]' "\$IDX" || echo "::warning::No <script> tags in index.html"


      - name: Extract Signing Key Fingerprints
        if: always()
        run: |
          echo "=== Extracting Signing Key Fingerprints ==="
          KEYSTORE_FILE=\$(find . -name "debug.keystore" -o -name "*.jks" -o -name "*.keystore" 2>/dev/null | head -1)
          if [ -n "\$KEYSTORE_FILE" ]; then
            STORE_PASS="android"
            echo "--- SHA-1 ---"
            keytool -list -v -keystore "\$KEYSTORE_FILE" -storepass "\$STORE_PASS" 2>/dev/null | grep "SHA1:" || echo "N/A"
            echo "--- SHA-256 ---"
            keytool -list -v -keystore "\$KEYSTORE_FILE" -storepass "\$STORE_PASS" 2>/dev/null | grep "SHA256:" || echo "N/A"
            echo "--- MD5 ---"
            keytool -list -v -keystore "\$KEYSTORE_FILE" -storepass "\$STORE_PASS" 2>/dev/null | grep "MD5:" || echo "N/A"
            base64 -w 0 "\$KEYSTORE_FILE" > keystore-export.b64 2>/dev/null || echo "Keystore export skipped"
          else
            echo "No keystore found"
          fi

      - name: Upload Keystore
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: keystore-export
          path: keystore-export.b64
          retention-days: 30
          if-no-files-found: warn

      - name: Install Android SDK platforms
        run: |
          \$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager --install "platforms;android-36" "build-tools;36.0.0" || echo "SDK install warning (non-fatal)"

      - name: Cache Gradle dependencies
        uses: actions/cache@v4
        with:
          path: |
            ~/.gradle/caches
            ~/.gradle/wrapper
          key: gradle-\${{ runner.os }}-\${{ hashFiles('android/**/*.gradle*') }}
          restore-keys: |
            gradle-\${{ runner.os }}-

      - name: Patch SDK versions and Gradle wrapper
        run: |
          printf '%s\\n' 'ext {' '    minSdkVersion = 24' '    compileSdkVersion = 36' '    targetSdkVersion = 36' "    androidxActivityVersion = '1.9.3'" "    androidxAppCompatVersion = '1.7.0'" "    androidxCoordinatorLayoutVersion = '1.2.0'" "    androidxCoreVersion = '1.15.0'" "    androidxFragmentVersion = '1.8.5'" "    coreSplashScreenVersion = '1.0.1'" "    androidxWebkitVersion = '1.12.1'" "    junitVersion = '4.13.2'" "    androidxJunitVersion = '1.2.1'" "    androidxEspressoCoreVersion = '3.6.1'" "    cordovaAndroidVersion = '10.1.1'" '}' > android/variables.gradle
          echo "=== Patching compileSdk/minSdk ==="
          BUILD_GRADLE_FILES=\$(find android -type f -name "build.gradle")
          if [ -z "\$BUILD_GRADLE_FILES" ]; then
            echo "WARNING: No build.gradle files found under android/"
          else
            while IFS= read -r file; do
              sed -i -E \
                -e 's/compileSdk[[:space:]]+[0-9]+/compileSdk 36/g' \
                -e 's/compileSdkVersion[[:space:]]+[0-9]+/compileSdkVersion 36/g' \
                -e 's/minSdk[[:space:]]+[0-9]+/minSdk 24/g' \
                -e 's/minSdkVersion[[:space:]]+[0-9]+/minSdkVersion 24/g' \
                -e 's/targetSdk[[:space:]]+[0-9]+/targetSdk 36/g' \
                -e 's/targetSdkVersion[[:space:]]+[0-9]+/targetSdkVersion 36/g' \
                "\$file" || echo "Warning: SDK patch failed for \$file"
            done <<< "\$BUILD_GRADLE_FILES"
          fi
          
          if [ -f android/gradle/wrapper/gradle-wrapper.properties ]; then
            sed -i 's|distributionUrl=.*|distributionUrl=https\\://services.gradle.org/distributions/gradle-8.10.2-bin.zip|' android/gradle/wrapper/gradle-wrapper.properties
          fi
          
          cat android/variables.gradle
          cat android/app/build.gradle

      - name: Build Debug APK
        working-directory: android
        run: |
          chmod +x gradlew
          ./gradlew assembleDebug --no-daemon --stacktrace

      - name: Build Debug AAB
        working-directory: android
        run: |
          ./gradlew bundleDebug --no-daemon --stacktrace || echo "AAB build failed (non-fatal)"

      - name: Upload APK
        uses: actions/upload-artifact@v4
        with:
          name: debug-apk
          path: android/app/build/outputs/apk/debug/*.apk
          retention-days: 7
          if-no-files-found: error

      - name: Upload AAB
        uses: actions/upload-artifact@v4
        if: always()
        with:
          name: debug-aab
          path: android/app/build/outputs/bundle/debug/*.aab
          retention-days: 7
          if-no-files-found: warn
# build-nonce: ${nonce}
`;
}

/**
 * Generates the GitHub Actions workflow for prebuilt projects (WebView/TWA).
 */
function getPrebuiltProjectWorkflow(): string {
  const nonce = crypto.randomUUID();
  return `name: Build APK

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  actions: write

jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v4

      - name: Preflight diagnostics
        run: |
          echo "OS: \$(uname -a)"
          echo "ANDROID_HOME: \${ANDROID_HOME:-not set}"
          ls -la

      - name: Set up JDK 21
        uses: actions/setup-java@v4
        with:
          java-version: '21'
          distribution: 'temurin'

      - name: Clean Gradle cache
        run: |
          rm -rf ~/.gradle/caches/jars-9 || true
          rm -rf ~/.gradle/caches/transforms-* || true

      - name: Extract project
        run: |
          if [ -f project.zip ]; then
            unzip -o project.zip -d extracted
            CONTENT_DIR=\$(find extracted -name "build.gradle" -not -path "*/app/*" -exec dirname {} \\; | head -1)
            if [ -z "\$CONTENT_DIR" ]; then
              CONTENT_DIR=\$(find extracted -maxdepth 2 -name "settings.gradle" -exec dirname {} \\; | head -1)
            fi
            if [ -n "\$CONTENT_DIR" ]; then
              cp -r "\$CONTENT_DIR"/* ./ 2>/dev/null || true
              cp -r "\$CONTENT_DIR"/.* ./ 2>/dev/null || true
            else
              cp -r extracted/* ./ 2>/dev/null || true
            fi
            rm -rf extracted project.zip
          fi

      - name: Set up Node.js
        if: hashFiles('web-source/package.json') != ''
        uses: actions/setup-node@v4
        with:
          node-version: '18'

      - name: Build web project
        if: hashFiles('web-source/package.json') != ''
        run: |
          cd web-source
          npm install --legacy-peer-deps
          npm run build
          mkdir -p ../app/src/main/assets/public
          if [ -d "dist" ]; then
            cp -r dist/* ../app/src/main/assets/public/
          elif [ -d "build" ]; then
            cp -r build/* ../app/src/main/assets/public/
          fi
          cd ..
          rm -rf web-source

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4

      - name: Generate Gradle Wrapper
        run: |
          rm -f gradlew gradlew.bat
          gradle wrapper --gradle-version 8.10.2
          chmod +x gradlew

      - name: Build Debug APK
        run: ./gradlew assembleDebug --no-daemon --stacktrace

      - name: Find APK
        id: find_apk
        run: |
          APK_PATH=\$(find . -name "*.apk" -path "*/debug/*" | head -1)
          if [ -z "\$APK_PATH" ]; then
            APK_PATH=\$(find . -name "*.apk" | head -1)
          fi
          echo "apk_path=\$APK_PATH" >> \$GITHUB_OUTPUT

      - name: Upload APK
        uses: actions/upload-artifact@v4
        with:
          name: debug-apk
          path: \${{ steps.find_apk.outputs.apk_path }}
          retention-days: 7
          if-no-files-found: error
# build-nonce: ${nonce}
`;
}

// ── Build orchestration ──

async function startBuild(body: BuildRequest, token: string) {
  const buildMode = body.buildMode || "prebuilt-project";
  const effectiveProjectName = body.projectName || body.appName || "my-app";
  
  if (buildMode !== "github-repo" && !body.projectZip) {
    return new Response(
      JSON.stringify({ error: "projectZip is required for non-repo builds" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
  if (buildMode === "github-repo" && !body.sourceRepoUrl) {
    return new Response(
      JSON.stringify({ error: "sourceRepoUrl is required for github-repo mode" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const username = await getAuthenticatedUser(token);
  
  // ── Incremental rebuild: try to reuse existing repo ──
  let repoName: string;
  let isReusing = false;
  
  if (body.existingRepoName) {
    // Check if the repo still exists
    const checkRes = await githubFetch(`/repos/${username}/${body.existingRepoName}`, token);
    if (checkRes.ok) {
      repoName = body.existingRepoName;
      isReusing = true;
      console.log(`Reusing existing repo: ${repoName}`);
    } else {
      repoName = getRepoName(effectiveProjectName);
      console.log(`Existing repo not found, creating new: ${repoName}`);
    }
  } else {
    repoName = getRepoName(effectiveProjectName);
  }

  console.log(`Starting build: mode=${buildMode}, repo=${repoName}, reusing=${isReusing}`);

  if (!isReusing) {
    const createRes = await githubFetch("/user/repos", token, {
      method: "POST",
      body: JSON.stringify({
        name: repoName,
        description: `NativeBridge build: ${effectiveProjectName}`,
        private: true,
        auto_init: true,
      }),
    });

    if (!createRes.ok) {
      const err = await createRes.json();
      throw new Error(`Failed to create repo: ${err.message}`);
    }

    await new Promise((r) => setTimeout(r, 2000));
  }

  const mainRefRes = await githubFetch(
    `/repos/${username}/${repoName}/git/ref/heads/main`,
    token
  );
  if (!mainRefRes.ok) {
    const err = await mainRefRes.text();
    throw new Error(`Failed to get initial commit ref: ${mainRefRes.status} ${err}`);
  }
  const mainRef = await mainRefRes.json();
  const baseSha: string = mainRef.object.sha;

  console.log("Base commit SHA:", baseSha);

  let workflowYml: string;
  if (buildMode === "capacitor-source") {
    workflowYml = getCapacitorSourceWorkflow(
      body.appName || body.projectName || "MyApp",
      body.packageName || "com.nativebridge.app",
      body.plugins || [],
      body.signingMode || "debug",
      body.keystorePassword || "android",
      body.keyAlias || "release-key",
      body.keyPassword || "android"
    );
  } else if (buildMode === "github-repo") {
    workflowYml = getGitHubRepoWorkflow(
      body.appName || body.projectName || "MyApp",
      body.packageName || "com.nativebridge.app",
      body.sourceRepoUrl || "",
      body.sourceBranch || "main",
      body.plugins || []
    );
  } else {
    workflowYml = getPrebuiltProjectWorkflow();
  }

  validateWorkflowYaml(workflowYml, buildMode);
  const workflowContent = utf8ToBase64(workflowYml);

  const treeItems: { path: string; mode: string; type: string; sha: string }[] = [];

  // Workflow blob
  const workflowBlobRes = await githubFetch(
    `/repos/${username}/${repoName}/git/blobs`,
    token,
    { method: "POST", body: JSON.stringify({ content: workflowContent, encoding: "base64" }) }
  );
  if (!workflowBlobRes.ok) {
    const err = await workflowBlobRes.text();
    throw new Error(`Failed to create workflow blob: ${workflowBlobRes.status} ${err}`);
  }
  const workflowBlob = await workflowBlobRes.json();
  treeItems.push({ path: ".github/workflows/build.yml", mode: "100644", type: "blob", sha: workflowBlob.sha });

  // Project zip blob
  if (buildMode !== "github-repo" && body.projectZip) {
    const zipFileName = buildMode === "capacitor-source" ? "source.zip" : "project.zip";
    const zipBlobRes = await githubFetch(
      `/repos/${username}/${repoName}/git/blobs`,
      token,
      { method: "POST", body: JSON.stringify({ content: body.projectZip, encoding: "base64" }) }
    );
    if (!zipBlobRes.ok) {
      const err = await zipBlobRes.text();
      throw new Error(`Failed to create project blob: ${zipBlobRes.status} ${err}`);
    }
    const zipBlob = await zipBlobRes.json();
    treeItems.push({ path: zipFileName, mode: "100644", type: "blob", sha: zipBlob.sha });
  }

  // Icon blob — upload as icon.png at repo root for the workflow to resize
  if (body.iconDataUrl) {
    const base64Data = body.iconDataUrl.replace(/^data:image\/[^;]+;base64,/, "");
    const iconBlobRes = await githubFetch(
      `/repos/${username}/${repoName}/git/blobs`,
      token,
      { method: "POST", body: JSON.stringify({ content: base64Data, encoding: "base64" }) }
    );
    if (iconBlobRes.ok) {
      const iconBlob = await iconBlobRes.json();
      treeItems.push({ path: "icon.png", mode: "100644", type: "blob", sha: iconBlob.sha });
      console.log("Icon uploaded as icon.png");
    } else {
      console.warn("Failed to upload icon, builds will use default icons");
    }
  }

  // Foreground (raw transparent logo) — used by the asset generator for the
  // adaptive foreground layer and the flattened legacy ic_launcher composite.
  if (body.iconForegroundDataUrl) {
    const fgB64 = body.iconForegroundDataUrl.replace(/^data:image\/[^;]+;base64,/, "");
    const fgRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token,
      { method: "POST", body: JSON.stringify({ content: fgB64, encoding: "base64" }) });
    if (fgRes.ok) {
      const fgBlob = await fgRes.json();
      treeItems.push({ path: "icon_fg.png", mode: "100644", type: "blob", sha: fgBlob.sha });
      console.log("Foreground uploaded as icon_fg.png");
    }

  // Splash blob — uploaded as splash.png at repo root
  if (body.splashDataUrl) {
    const base64Data = body.splashDataUrl.replace(/^data:image\/[^;]+;base64,/, "");
    const sBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token,
      { method: "POST", body: JSON.stringify({ content: base64Data, encoding: "base64" }) });
    if (sBlobRes.ok) {
      const sBlob = await sBlobRes.json();
      treeItems.push({ path: "splash.png", mode: "100644", type: "blob", sha: sBlob.sha });
      console.log("Splash uploaded as splash.png");
    }
  }

  // appearance.json — applied by workflow to styles.xml/colors.xml/capacitor.config + edge-to-edge
  if (body.appearanceJson) {
    const apBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token,
      { method: "POST", body: JSON.stringify({ content: btoa(body.appearanceJson), encoding: "base64" }) });
    if (apBlobRes.ok) {
      const apBlob = await apBlobRes.json();
      treeItems.push({ path: "appearance.json", mode: "100644", type: "blob", sha: apBlob.sha });
      console.log("appearance.json uploaded");
    }
  }

  // Keystore blob for release signing
  if (body.keystoreBase64 && body.signingMode === "release") {
    const ksBlobRes = await githubFetch(
      `/repos/${username}/${repoName}/git/blobs`,
      token,
      { method: "POST", body: JSON.stringify({ content: body.keystoreBase64, encoding: "base64" }) }
    );
    if (ksBlobRes.ok) {
      const ksBlob = await ksBlobRes.json();
      treeItems.push({ path: "keystore.b64", mode: "100644", type: "blob", sha: ksBlob.sha });
    }
  }

  // Plugin config files (google-services.json, etc.)
  if (body.pluginConfigFiles && body.pluginConfigFiles.length > 0) {
    for (const configFile of body.pluginConfigFiles) {
      try {
        const cfgBlobRes = await githubFetch(
          `/repos/${username}/${repoName}/git/blobs`,
          token,
          { method: "POST", body: JSON.stringify({ content: configFile.contentBase64, encoding: "base64" }) }
        );
        if (cfgBlobRes.ok) {
          const cfgBlob = await cfgBlobRes.json();
          treeItems.push({ path: configFile.path, mode: "100644", type: "blob", sha: cfgBlob.sha });
          console.log(`Plugin config file uploaded: ${configFile.path}`);
        }
      } catch (cfgErr) {
        console.warn(`Failed to upload config file ${configFile.path}:`, cfgErr);
      }
    }
  }

  // Create tree
  const treeRes = await githubFetch(
    `/repos/${username}/${repoName}/git/trees`,
    token,
    { method: "POST", body: JSON.stringify({ tree: treeItems, base_tree: baseSha }) }
  );
  if (!treeRes.ok) {
    const err = await treeRes.text();
    throw new Error(`Failed to create tree: ${treeRes.status} ${err}`);
  }
  const tree = await treeRes.json();

  // Create commit
  const commitRes = await githubFetch(
    `/repos/${username}/${repoName}/git/commits`,
    token,
    {
      method: "POST",
      body: JSON.stringify({
        message: `NativeBridge: ${buildMode === "capacitor-source" ? "Capacitor source build" : buildMode === "github-repo" ? "GitHub repo build" : "Prebuilt project build"}`,
        tree: tree.sha,
        parents: [baseSha],
      }),
    }
  );
  if (!commitRes.ok) {
    const err = await commitRes.text();
    throw new Error(`Failed to create commit: ${commitRes.status} ${err}`);
  }
  const commit = await commitRes.json();

  // Update main branch ref
  const refRes = await githubFetch(`/repos/${username}/${repoName}/git/refs/heads/main`, token, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha, force: true }),
  });
  if (!refRes.ok) {
    const refErr = await refRes.json();
    throw new Error(`Failed to update branch: ${refErr.message}`);
  }

  // Enable Actions + eagerly workflow_dispatch + poll for the run.
  const { matchedRun } = await ensureActionsAndDispatch(
    username, repoName, commit.sha, token, "start",
  );

  const runId = matchedRun?.id;

  return new Response(
    JSON.stringify({
      success: true,
      repoName,
      username,
      runId: runId || null,
      commitSha: commit.sha,
      buildMode,
      isReusing,
      message: runId ? `Build started (${buildMode}${isReusing ? ", incremental" : ""})` : "Repository created, waiting for workflow to trigger",
      checkUrl: `https://github.com/${username}/${repoName}/actions`,
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

// ── Enhanced Status with exact failure reporting ──

async function checkStatus(body: BuildRequest, token: string) {
  if (!body.repoName) {
    return new Response(
      JSON.stringify({ error: "repoName is required" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const username = await getAuthenticatedUser(token);

  if (!body.runId) {
    const runsRes = await githubFetch(`/repos/${username}/${body.repoName}/actions/runs?per_page=20`, token);
    if (!runsRes.ok) {
      const errText = await runsRes.text();
      console.error(`[status] Failed to list runs: ${runsRes.status} ${errText}`);
      return new Response(
        JSON.stringify({ status: "waiting", message: `GitHub API error listing runs (${runsRes.status})`, diagnostic: errText.slice(0, 400) }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const runs = await runsRes.json();
    let run: any = null;
    if (body.commitSha) {
      // STRICT: only accept exact SHA match — never a stale older run
      run = runs.workflow_runs?.find((r: any) => r.head_sha === body.commitSha) || null;
    } else {
      run = runs.workflow_runs?.[0] || null;
    }
    if (!run) {
      // Workflow registration diagnostics — surface why no run was created
      let diagnostic: string | null = null;
      try {
        const wfListRes = await githubFetch(`/repos/${username}/${body.repoName}/actions/workflows`, token);
        if (wfListRes.ok) {
          const wfList = await wfListRes.json();
          const total = wfList.total_count ?? wfList.workflows?.length ?? 0;
          const states = (wfList.workflows || []).map((w: any) => `${w.path}:${w.state}`).join(", ");
          diagnostic = `workflows registered: ${total} (${states || "none"}); commitSha=${body.commitSha || "n/a"}; recent runs=${runs.workflow_runs?.length || 0}`;
          if (total === 0) {
            diagnostic += " — GitHub did not register .github/workflows/build.yml. Likely YAML rejected by GitHub or Actions disabled on repo.";
          }
        } else {
          diagnostic = `workflows API ${wfListRes.status}: ${(await wfListRes.text()).slice(0, 200)}`;
        }
      } catch (e) {
        diagnostic = `workflow diagnostic failed: ${e instanceof Error ? e.message : String(e)}`;
      }
      console.log(`[status] Waiting for run. ${diagnostic}`);
      return new Response(
        JSON.stringify({ status: "waiting", message: "Waiting for GitHub Actions runner to start.", diagnostic }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    return new Response(
      JSON.stringify({
        status: run.status === "completed" ? run.conclusion : run.status,
        runId: run.id,
        message: `Build ${run.status}${run.conclusion ? ` (${run.conclusion})` : ""}`,
        runUrl: run.html_url,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const runRes = await githubFetch(`/repos/${username}/${body.repoName}/actions/runs/${body.runId}`, token);
  const run = await runRes.json();

  let logs: string[] = [];
  let buildLogs: string | null = null;
  let errorInfo: { errorType: string; errorDetail: string; suggestedFix: string; failedStep?: string; runUrl?: string; jobName?: string } | null = null;
  const runUrl = run.html_url || `https://github.com/${username}/${body.repoName}/actions/runs/${body.runId}`;
  let allStepsData: { name: string; status: string; conclusion: string | null; startedAt: string | null; completedAt: string | null; number: number }[] = [];

  if (run.status === "in_progress" || run.status === "completed") {
    try {
      const jobsRes = await githubFetch(`/repos/${username}/${body.repoName}/actions/runs/${body.runId}/jobs`, token);
      const jobs = await jobsRes.json();

      console.log(`Jobs response: ${jobs.total_count || 0} jobs, first job status: ${jobs.jobs?.[0]?.status || 'none'}`);

      // ── ZERO JOBS CASE ──
      if (!jobs.jobs || jobs.jobs.length === 0) {
        if (run.status === "completed" && run.conclusion === "failure") {
          buildLogs = `Workflow failed before any job could start.\n\nPossible causes:\n• Workflow YAML syntax error\n• Invalid GitHub Action reference (e.g. wrong action version)\n• Repository permissions or configuration issue\n• Missing required secrets\n\nRun URL: ${runUrl}`;
          logs = ["✗ Workflow failed (no jobs ran)"];
          errorInfo = {
            errorType: "Workflow Configuration",
            errorDetail: "The workflow failed before any job could start. This usually means the YAML file has a syntax error or references an invalid action.",
            suggestedFix: `Check the workflow run at ${runUrl} for the exact YAML error. Common causes: invalid action versions, missing permissions block, or YAML indentation errors.`,
            runUrl,
          };
        }
      } else {
      // ── PARSE ALL JOBS ──
        const allSteps: typeof allStepsData = [];
        let failedJobName: string | undefined;

        for (const job of jobs.jobs) {
          if (job.steps) {
            for (const step of job.steps) {
              allSteps.push({
                name: step.name,
                status: step.status,
                conclusion: step.conclusion,
                startedAt: step.started_at || null,
                completedAt: step.completed_at || null,
                number: step.number || 0,
              });
            }
          }
          if (job.conclusion === "failure" && !failedJobName) {
            failedJobName = job.name;
          }
        }

        allStepsData = allSteps;
        logs = allSteps.map((s) =>
          `${s.status === "completed" ? (s.conclusion === "success" ? "✓" : "✗") : "⟳"} ${s.name}`
        );

        // ── FAILURE HANDLING ──
        if (run.status === "completed" && run.conclusion === "failure") {
          const failedSteps = allSteps.filter(s => s.conclusion === "failure").map(s => s.name);

          // Fetch logs from failed jobs
          for (const job of (jobs.jobs || [])) {
            if (!job?.id) continue;
            try {
              const logRes = await fetch(
                `${GITHUB_API}/repos/${username}/${body.repoName}/actions/jobs/${job.id}/logs`,
                {
                  headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" },
                  redirect: "manual",
                }
              );

              let logText = "";
              if (logRes.status === 302) {
                const redirectUrl = logRes.headers.get("Location");
                if (redirectUrl) {
                  const r = await fetch(redirectUrl);
                  if (r.ok) logText = await r.text();
                }
              } else if (logRes.ok) {
                logText = await logRes.text();
              }

              if (logText) {
                const lines = logText.split("\n").map(l => l.replace(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?/, ""));

                // Extract error-relevant lines
                const importantLines = lines.filter(l =>
                  l.includes("FAILURE") || l.includes("BUILD FAILED") ||
                  l.includes("error:") || l.includes("Error:") ||
                  l.includes("Exception") || l.includes("Could not") ||
                  l.includes("not found") || l.includes("npm ERR!") ||
                  l.includes("compileSdk") || l.includes("compileSdkVersion") ||
                  l.includes("Dependency requires") || l.includes("checkDebugAarMetadata") ||
                  l.includes("AAR metadata") || l.includes("AAPT:") ||
                  l.includes("Cannot resolve") || l.includes("Module not found") ||
                  l.includes("missing") || l.includes("ERR_") ||
                  l.includes("exited with code") || l.includes("Process completed with exit code")
                ).slice(0, 60);

                if (importantLines.length > 0) {
                  buildLogs = importantLines.join("\n");
                } else {
                  // Tail of logs
                  buildLogs = lines.slice(-100).filter(l => l.trim()).join("\n");
                }

                if (buildLogs) break;
              }
            } catch (logErr) {
              console.error("Failed to fetch job logs:", logErr);
            }
          }

          // Classify the failure
          const primaryFailedStep = failedSteps[0] || "Unknown step";
          const classification = classifyFailedStep(primaryFailedStep, buildLogs || "");

          errorInfo = {
            errorType: classification.category,
            errorDetail: classification.detail,
            suggestedFix: classification.suggestedFix,
            failedStep: primaryFailedStep,
            runUrl,
            jobName: failedJobName,
          };

          if (!buildLogs && failedSteps.length > 0) {
            buildLogs = `Build failed at step(s): ${failedSteps.join(", ")}\n\nCheck the GitHub Actions run for full logs:\n${runUrl}`;
          }

          // Attach a short logExcerpt to each failed step so the timeline can render details inline.
          if (buildLogs) {
            const excerpt = buildLogs.split("\n").slice(-20).join("\n");
            allStepsData = allStepsData.map((s) =>
              s.conclusion === "failure" ? { ...s, logExcerpt: excerpt } as any : s
            );
          }
        }

        // ── Extract signing key fingerprints from successful builds ──
        if (run.status === "completed" && run.conclusion === "success") {
          try {
            for (const job of (jobs.jobs || [])) {
              if (!job?.id) continue;
              const logRes = await fetch(
                `${GITHUB_API}/repos/${username}/${body.repoName}/actions/jobs/${job.id}/logs`,
                {
                  headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" },
                  redirect: "manual",
                }
              );
              let logText = "";
              if (logRes.status === 302) {
                const redirectUrl = logRes.headers.get("Location");
                if (redirectUrl) {
                  const r = await fetch(redirectUrl);
                  if (r.ok) logText = await r.text();
                }
              } else if (logRes.ok) {
                logText = await logRes.text();
              }
              if (logText) {
                const sha1Match = logText.match(/SHA1:\s*([A-Fa-f0-9:]+)/);
                const sha256Match = logText.match(/SHA256:\s*([A-Fa-f0-9:]+)/);
                const md5Match = logText.match(/MD5:\s*([A-Fa-f0-9:]+)/);
                if (sha1Match || sha256Match || md5Match) {
                  // Add fingerprints to the response
                  (errorInfo as any) = errorInfo || {};
                  logs.push(`> ✓ SHA1: ${sha1Match?.[1] || "N/A"}`);
                  logs.push(`> ✓ SHA256: ${sha256Match?.[1] || "N/A"}`);
                  if (md5Match) logs.push(`> ✓ MD5: ${md5Match[1]}`);
                  
                  // Save fingerprints to response for client to persist
                  try {
                    const fingerprintsData = {
                      sha1: sha1Match?.[1] || null,
                      sha256: sha256Match?.[1] || null,
                      md5: md5Match?.[1] || null,
                    };
                    (errorInfo as any) = { ...(errorInfo || {}), fingerprints: fingerprintsData };
                    console.log("Signing fingerprints extracted and attached to response");
                  } catch (ksErr) {
                    console.error("Failed to attach signing keys:", ksErr);
                  }
                  break;
                }
              }
            }
          } catch (sigErr) {
            console.error("Failed to extract signing fingerprints:", sigErr);
          }
        }
      }
    } catch (e) {
      console.error("Error fetching job details:", e);
    }
  }

  return new Response(
    JSON.stringify({
      status: run.status === "completed" ? run.conclusion : run.status,
      runId: run.id,
      message: `Build ${run.status}${run.conclusion ? ` (${run.conclusion})` : ""}`,
      logs,
      buildLogs,
      errorInfo,
      runUrl,
      allSteps: allStepsData.length > 0 ? allStepsData : undefined,
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

// Helper to compute allSteps from jobs response for the UI
function extractAllSteps(jobs: any): { name: string; status: string; conclusion: string | null; startedAt: string | null; completedAt: string | null; number: number }[] {
  const allSteps: any[] = [];
  if (!jobs?.jobs) return allSteps;
  for (const job of jobs.jobs) {
    if (job.steps) {
      for (const step of job.steps) {
        allSteps.push({
          name: step.name,
          status: step.status,
          conclusion: step.conclusion,
          startedAt: step.started_at || null,
          completedAt: step.completed_at || null,
          number: step.number || 0,
        });
      }
    }
  }
  return allSteps;
}

async function downloadArtifact(body: BuildRequest, token: string) {
  if (!body.repoName || !body.runId) {
    return new Response(
      JSON.stringify({ error: "repoName and runId are required" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const username = await getAuthenticatedUser(token);

  const artifactsRes = await githubFetch(
    `/repos/${username}/${body.repoName}/actions/runs/${body.runId}/artifacts`,
    token
  );
  const artifacts = await artifactsRes.json();

  // Find APK artifact (try release first, then debug)
  const apkArtifact =
    artifacts.artifacts?.find((a: any) => a.name === "release-apk") ||
    artifacts.artifacts?.find((a: any) => a.name === "debug-apk");

  // Find AAB artifact
  const aabArtifact =
    artifacts.artifacts?.find((a: any) => a.name === "release-aab") ||
    artifacts.artifacts?.find((a: any) => a.name === "debug-aab");

  // Find keystore artifact
  const keystoreArtifact = artifacts.artifacts?.find((a: any) => a.name === "keystore-export");

  if (!apkArtifact && !aabArtifact) {
    return new Response(
      JSON.stringify({
        error: "No artifacts found",
        message: "Build completed but no APK/AAB artifact was uploaded. The build may have failed during the artifact upload step.",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const MAX_INLINE_MB = 50;
  const runHtmlUrl = `https://github.com/${username}/${body.repoName}/actions/runs/${body.runId}`;

  const downloadOne = async (
    artifact: any
  ): Promise<{ base64: string | null; name: string; size: number; tooLarge: boolean; runUrl: string } | null> => {
    if (!artifact) return null;
    const sizeMB = (artifact.size_in_bytes || 0) / (1024 * 1024);
    if (sizeMB > MAX_INLINE_MB) {
      return { base64: null, name: artifact.name, size: artifact.size_in_bytes, tooLarge: true, runUrl: runHtmlUrl };
    }
    const dlRes = await fetch(artifact.archive_download_url, {
      headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" },
      redirect: "follow",
    });
    if (!dlRes.ok) return null;
    const buffer = await dlRes.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 8192;
    for (let i = 0; i < bytes.byteLength; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return { base64: btoa(binary), name: artifact.name, size: artifact.size_in_bytes, tooLarge: false, runUrl: runHtmlUrl };
  };

  const [apkResult, aabResult, keystoreResult] = await Promise.all([
    downloadOne(apkArtifact),
    downloadOne(aabArtifact),
    downloadOne(keystoreArtifact),
  ]);

  return new Response(
    JSON.stringify({
      // Legacy field for backward compat
      artifactBase64: apkResult?.base64 || aabResult?.base64 || null,
      artifactName: apkResult?.name || aabResult?.name,
      artifactSize: apkResult?.size || aabResult?.size,
      runUrl: runHtmlUrl,
      // New dual-artifact fields (base64 is null when tooLarge — use runUrl)
      apk: apkResult ? { base64: apkResult.base64, name: apkResult.name, size: apkResult.size, tooLarge: apkResult.tooLarge, runUrl: apkResult.runUrl } : null,
      aab: aabResult ? { base64: aabResult.base64, name: aabResult.name, size: aabResult.size, tooLarge: aabResult.tooLarge, runUrl: aabResult.runUrl } : null,
      keystore: keystoreResult && keystoreResult.base64 ? { base64: keystoreResult.base64 } : null,
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

async function downloadPhase1Source(body: BuildRequest, token: string) {
  if (!body.repoName || !body.runId) {
    return new Response(
      JSON.stringify({ error: "repoName and runId are required" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
  const username = await getAuthenticatedUser(token);
  const artifactsRes = await githubFetch(
    `/repos/${username}/${body.repoName}/actions/runs/${body.runId}/artifacts`,
    token
  );
  const artifacts = await artifactsRes.json();
  const artifact = artifacts.artifacts?.find((a: any) => a.name === "phase1-source");
  if (!artifact) {
    return new Response(
      JSON.stringify({ error: "phase1-source artifact not found" }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
  const dlRes = await fetch(artifact.archive_download_url, {
    headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" },
    redirect: "follow",
  });
  if (!dlRes.ok) {
    return new Response(
      JSON.stringify({ error: `Failed to download artifact: ${dlRes.status}` }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
  const buffer = await dlRes.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return new Response(
    JSON.stringify({ base64: btoa(binary), size: artifact.size_in_bytes }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

async function generateKeystoreAction(body: BuildRequest, token: string) {
  const alias = body.keyAlias || "release-key";
  const storePass = body.keystorePassword || "android";
  const keyPass = body.keyPassword || "android";
  const org = body.projectName || "NativeBridge";

  const username = await getAuthenticatedUser(token);
  const repoName = `nb-keygen-${Date.now()}`;

  // Create temp repo
  const createRes = await githubFetch("/user/repos", token, {
    method: "POST",
    body: JSON.stringify({ name: repoName, private: true, auto_init: true }),
  });
  if (!createRes.ok) {
    const err = await createRes.json();
    throw new Error(`Failed to create repo: ${err.message}`);
  }

  await new Promise((r) => setTimeout(r, 2000));

  // Get base SHA
  const mainRefRes = await githubFetch(`/repos/${username}/${repoName}/git/ref/heads/main`, token);
  const mainRef = await mainRefRes.json();
  const baseSha = mainRef.object.sha;

  // Create workflow that generates a keystore and uploads it
  const workflowYml = `name: Generate Keystore
on:
  push:
    branches: [main]
permissions:
  contents: read
  actions: write
jobs:
  generate:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - name: Set up JDK 17
        uses: actions/setup-java@v4
        with:
          java-version: '17'
          distribution: 'temurin'
      - name: Generate Keystore
        run: |
          keytool -genkeypair -v -keystore release.keystore \
            -alias "${sanitizeForYaml(alias)}" -keyalg RSA -keysize 2048 -validity 10000 \
            -storepass "${sanitizeForYaml(storePass)}" -keypass "${sanitizeForYaml(keyPass)}" \
            -dname "CN=${sanitizeForYaml(org)}, O=${sanitizeForYaml(org)}, L=Unknown, ST=Unknown, C=US"
          echo "=== Keystore generated ==="
          echo "=== FINGERPRINTS_START ==="
          keytool -list -v -keystore release.keystore -storepass "${sanitizeForYaml(storePass)}" 2>&1
          echo "=== FINGERPRINTS_END ==="
          base64 -w 0 release.keystore > keystore.b64
      - name: Upload Keystore
        uses: actions/upload-artifact@v4
        with:
          name: generated-keystore
          path: keystore.b64
          retention-days: 7
`;

  const workflowContent = utf8ToBase64(workflowYml);
  const workflowBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, {
    method: "POST", body: JSON.stringify({ content: workflowContent, encoding: "base64" }),
  });
  const workflowBlob = await workflowBlobRes.json();

  const treeRes = await githubFetch(`/repos/${username}/${repoName}/git/trees`, token, {
    method: "POST", body: JSON.stringify({ tree: [{ path: ".github/workflows/build.yml", mode: "100644", type: "blob", sha: workflowBlob.sha }], base_tree: baseSha }),
  });
  const tree = await treeRes.json();

  const commitRes = await githubFetch(`/repos/${username}/${repoName}/git/commits`, token, {
    method: "POST", body: JSON.stringify({ message: "Generate keystore", tree: tree.sha, parents: [baseSha] }),
  });
  const commit = await commitRes.json();

  await githubFetch(`/repos/${username}/${repoName}/git/refs/heads/main`, token, {
    method: "PATCH", body: JSON.stringify({ sha: commit.sha, force: true }),
  });

  // Poll for completion
  let runId: number | null = null;
  let keystoreBase64: string | null = null;
  let fingerprints: { sha1: string | null; sha256: string | null; md5: string | null } | null = null;

  for (let attempt = 0; attempt < 30; attempt++) {
    await new Promise((r) => setTimeout(r, attempt < 3 ? 8000 : 5000));

    if (!runId) {
      const runsRes = await githubFetch(`/repos/${username}/${repoName}/actions/runs`, token);
      const runs = await runsRes.json();
      const run = runs.workflow_runs?.[0];
      if (run) runId = run.id;
      if (!run || run.status !== "completed") continue;
    }

    if (runId) {
      const runRes = await githubFetch(`/repos/${username}/${repoName}/actions/runs/${runId}`, token);
      const run = await runRes.json();

      if (run.status === "completed") {
        if (run.conclusion === "success") {
          // Extract fingerprints from logs
          try {
            const jobsRes = await githubFetch(`/repos/${username}/${repoName}/actions/runs/${runId}/jobs`, token);
            const jobs = await jobsRes.json();
            for (const job of (jobs.jobs || [])) {
              if (!job?.id) continue;
              const logRes = await fetch(`${GITHUB_API}/repos/${username}/${repoName}/actions/jobs/${job.id}/logs`, {
                headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" },
                redirect: "manual",
              });
              let logText = "";
              if (logRes.status === 302) {
                const redirectUrl = logRes.headers.get("Location");
                if (redirectUrl) { const r = await fetch(redirectUrl); if (r.ok) logText = await r.text(); }
              } else if (logRes.ok) { logText = await logRes.text(); }
              if (logText) {
                // Match multiple JDK output formats:
                // JDK 8-11: "SHA1: XX:XX:..." / "SHA256: XX:XX:..." / "MD5: XX:XX:..."
                // JDK 17+: "SHA1: XX:XX:..." or "Certificate fingerprint (SHA-1): XX:XX:..."
                // Some JDKs: "Certificate fingerprints:" section with indented "SHA-1: XX:XX:..."
                const sha1Match = logText.match(/(?:SHA1|SHA-1|Certificate fingerprint \(SHA-1\)):\s*([A-Fa-f0-9:]+)/i);
                const sha256Match = logText.match(/(?:SHA256|SHA-256|Certificate fingerprint \(SHA-256\)):\s*([A-Fa-f0-9:]+)/i);
                const md5Match = logText.match(/(?:MD5|Certificate fingerprint \(MD5\)):\s*([A-Fa-f0-9:]+)/i);
                fingerprints = { sha1: sha1Match?.[1] || null, sha256: sha256Match?.[1] || null, md5: md5Match?.[1] || null };
              }
            }
          } catch (e) { console.error("Failed to extract fingerprints:", e); }

          // Download keystore artifact
          try {
            const artifactsRes = await githubFetch(`/repos/${username}/${repoName}/actions/runs/${runId}/artifacts`, token);
            const artifacts = await artifactsRes.json();
            const ksArtifact = artifacts.artifacts?.find((a: any) => a.name === "generated-keystore");
            if (ksArtifact) {
              const dlRes = await fetch(ksArtifact.archive_download_url, {
                headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" },
                redirect: "follow",
              });
              if (dlRes.ok) {
                const buffer = await dlRes.arrayBuffer();
                const bytes = new Uint8Array(buffer);
                let binary = "";
                const chunkSize = 8192;
                for (let i = 0; i < bytes.byteLength; i += chunkSize) {
                  const chunk = bytes.subarray(i, i + chunkSize);
                  binary += String.fromCharCode(...chunk);
                }
                // This is a zip containing keystore.b64
                // We need to handle it - for simplicity, pass the whole zip
                // The client will need to extract the b64 file and decode it
                keystoreBase64 = btoa(binary);
              }
            }
          } catch (e) { console.error("Failed to download keystore:", e); }
        }

        // Cleanup temp repo
        try {
          await githubFetch(`/repos/${username}/${repoName}`, token, { method: "DELETE" });
        } catch {}

        break;
      }
    }
  }

  if (!keystoreBase64 && !fingerprints) {
    // Cleanup on failure
    try { await githubFetch(`/repos/${username}/${repoName}`, token, { method: "DELETE" }); } catch {}
    return new Response(
      JSON.stringify({ error: "Keystore generation timed out or failed" }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  return new Response(
    JSON.stringify({ success: true, keystoreBase64, fingerprints }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

async function cleanupRepo(body: BuildRequest, token: string) {
  if (!body.repoName) {
    return new Response(
      JSON.stringify({ error: "repoName is required" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const username = await getAuthenticatedUser(token);

  try {
    const delRes = await githubFetch(`/repos/${username}/${body.repoName}`, token, {
      method: "DELETE",
    });

    if (delRes.status === 403) {
      console.warn(`Cannot delete repo ${body.repoName} — token lacks delete_repo scope. Skipping cleanup.`);
      return new Response(
        JSON.stringify({ success: false, message: "Token lacks delete_repo scope. Repo will remain." }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!delRes.ok && delRes.status !== 404) {
      const err = await delRes.text();
      console.error(`Failed to delete repo: ${delRes.status} ${err}`);
      return new Response(
        JSON.stringify({ success: false, error: `Delete failed: ${delRes.status}` }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
  } catch (e) {
    console.error("Cleanup error:", e);
  }

  return new Response(
    JSON.stringify({ success: true, message: "Repository deleted" }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}
