## Goals

1. Support plain HTML/CSS/JS projects in scanner + build pipeline (no blank APKs).
2. Add Debug / Release toggle in the Action Panel before build starts, with Release routing to a signing configuration step.
3. Ensure the configured Package ID is propagated everywhere (Capacitor config, Gradle, manifest, signed APK metadata, UI labels).
4. Give the runtime Console a proper syntax highlighter and make it fully functional.

---

## 1. Plain HTML/CSS/JS support

**Scanner (`src/lib/tools/projectScanner.ts`)**
- Add a new framework value `"static"`.
- Detect it when there's an `index.html` at root (or in `src/`/`public/`) AND no `package.json` / no framework deps.
- Set `hasBuildScript = true` synthetically, `outputDir = "www"`, `entryPoint = index.html`, `packageManager = "npm"` (default) so downstream doesn't bail.

**Build pipeline (`supabase/functions/build-apk/index.ts` + `src/lib/twoPhaseBuildRunner.ts`)**
- When `framework === "static"`:
  - Skip `npm install` / `npm run build`.
  - Create a minimal `package.json` on the fly with Capacitor deps only.
  - Copy the user's static files into `www/` (Capacitor's default `webDir`).
  - Generate `capacitor.config.ts` pointing `webDir: "www"`.
- Continue normally into `npx cap add android` + Gradle build.

**AI wiring (`ai-wire-plugins` / `capacitorNormalizer.ts`)**
- Skip source-code rewrites for static projects; only ensure `<script>` / `<link>` tags stay intact and inject `capacitor.js` reference if plugins are used.

**What the AI creates for static projects** (documented in the plan so the user knows):
- `package.json` (Capacitor + build deps)
- `capacitor.config.ts` (appId, appName, webDir=www)
- `www/` copy of static site
- `.github/workflows/build.yml` (skips web build step)

---

## 2. Debug vs Release toggle in Action Panel

**UI (`src/components/dashboard/ActionTrackerPanel.tsx`)**
- Before build starts (state `idle` / pre-run), render two segmented buttons: **Debug** (default) and **Release**.
- On Release click:
  - Query `signing_keys` table for this project's active keystore.
  - If none: show inline "No release keystore configured" + **Configure signing** button that navigates to the Signing panel (`?section=signing`).
  - If present: show a compact card with keystore alias, SHA-1 fingerprint, and a **Change** link.
- Persist the choice into `buildStore` as `signingMode: "debug" | "release"`.

**Runner (`src/lib/twoPhaseBuildRunner.ts` + `build-apk` edge function)**
- Pass `signingMode` through `BuildRequest`.
- YAML generator branches:
  - Debug → `./gradlew assembleDebug`, output `app-debug.apk`.
  - Release → inject keystore from Supabase Storage, patch `build.gradle` `signingConfigs.release`, run `./gradlew assembleRelease`, output `app-release.apk`.
- Block Release start client-side if no keystore selected.

---

## 3. Package ID propagation

Single source of truth = `project.packageName`. Fix the leaks:

- **`build-apk`**: use `packageName` for `npx cap init "<appName>" <packageName>`, `applicationId` in `android/app/build.gradle`, and `<manifest package="…">` in `AndroidManifest.xml`.
- **`capacitor.config.ts` generator (`src/lib/generators/capacitor.ts`)**: ensure `appId` uses `packageName`, never a default like `app.lovable.…`.
- **Artifacts panel + Builds table + Signing panel**: show `job.packageName` (already on `BuildJob`) instead of any hard-coded/derived value; add a small copy-to-clipboard chip.
- **Signing panel**: display "This keystore signs `<packageName>`" so users see the binding.
- **Post-build validation (`apkValidator.ts`)**: assert `aapt dump badging` package matches expected `packageName`; surface mismatch as a build warning.

---

## 4. Console syntax highlighting + reliability

**`src/components/layout/ConsolePanel.tsx`** (existing)
- Replace plain `<pre>` output with `SyntaxHighlighter` using `language="bash"` for shell/build logs and `language="json"` when the line parses as JSON.
- Colorize log levels: `error` red, `warn` amber, `info` blue, `debug` muted, using semantic tokens from `index.css`.
- Auto-scroll to bottom on new logs, with a "pause auto-scroll" toggle when user scrolls up.
- Add filter chips (All / Errors / Warnings / Network) sourced from `logBuffer` + `networkBuffer`.
- Add clear button (calls `clearLogBuffers()`), copy-all, and a search box.
- Ensure the console reads from `getConsoleLogs()` on an interval or via a small subscription so new logs actually appear (fixes "not functioning" report).

---

## Technical notes

- No DB schema changes needed; `signing_keys` and `projects.packageName` already exist.
- `buildStore.BuildJob.signingMode` already exists — wire the UI to actually set it.
- Static-site detection must run BEFORE the "no package.json → fail" warning to avoid false negatives.
- Keep `verify_jwt` defaults on edge functions untouched.

---

## Out of scope

- iOS release signing (Android only, matching current pipeline).
- Editing installed PWAs' `start_url`.
