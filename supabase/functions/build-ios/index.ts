import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const GITHUB_API = "https://api.github.com";

function utf8ToBase64(str: string): string {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

interface IOSBuildRequest {
  action: "start" | "status" | "download" | "delete-repo";
  projectZip?: string;
  projectName?: string;
  runId?: number;
  repoName?: string;
  appName?: string;
  packageName?: string; // Bundle identifier
  plugins?: string[];
  sourceRepoUrl?: string;
  sourceBranch?: string;
  url?: string;
  signingMode?: "debug" | "release";
}

async function githubFetch(path: string, token: string, options: RequestInit = {}) {
  const url = path.startsWith("http") ? path : `${GITHUB_API}${path}`;
  const headers: Record<string, string> = {
    Authorization: `token ${token}`,
    Accept: "application/vnd.github.v3+json",
    ...(options.headers as Record<string, string> || {}),
  };
  if (options.body) headers["Content-Type"] = "application/json";
  return await fetch(url, { ...options, headers });
}

async function getAuthenticatedUser(token: string): Promise<string> {
  const res = await githubFetch("/user", token);
  if (!res.ok) throw new Error(`Invalid GitHub token: ${res.status}`);
  const user = await res.json();
  return user.login;
}

function getRepoName(projectName: string): string {
  return `nativebridge-ios-${projectName.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase().replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}`;
}

function getIOSWorkflow(
  appName: string,
  bundleId: string,
  plugins: string[],
  url: string | undefined,
  signingMode: "debug" | "release",
): string {
  const pluginInstall = plugins.length > 0
    ? `
      - name: Install Capacitor plugins
        run: |
          echo "=== Installing ${plugins.length} plugin(s) ==="
${plugins.map(p => `          npm install "${p}" --legacy-peer-deps || echo "Warning: failed to install ${p}"`).join("\n")}
          npx cap sync ios
          echo "=== Plugins synced ==="
`
    : "";

  return `name: Build iOS App

on:
  push:
    branches: [main]

env:
  CI: "true"

jobs:
  build:
    runs-on: macos-latest
    steps:
      - uses: actions/checkout@v4

      - name: Set up Node.js 20
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Select Xcode
        run: sudo xcode-select -s /Applications/Xcode_16.2.app/Contents/Developer

      - name: Extract source code
        run: |
          if [ -f source.zip ]; then
            echo "=== Extracting source ==="
            unzip -o source.zip -d project-src
            PROJECT_ROOT=$(find project-src -name "package.json" -not -path "*/node_modules/*" -maxdepth 3 -exec dirname {} \\; | head -1)
            if [ -z "$PROJECT_ROOT" ]; then
              echo "ERROR: No package.json found!"
              exit 1
            fi
            shopt -s dotglob
            cp -r "$PROJECT_ROOT"/* ./ 2>/dev/null || true
            shopt -u dotglob
            rm -rf project-src source.zip
          fi
          rm -f capacitor.config.ts capacitor.config.js capacitor.config.json
          echo "=== Source ready ==="

      - name: Install dependencies
        run: |
          rm -f bun.lockb
          npm install --legacy-peer-deps

      - name: Build web project
        run: |
          npm run build 2>&1 || {
            npm run build:prod 2>&1 || npm run generate 2>&1 || {
              echo "ERROR: Could not build"
              exit 1
            }
          }

      - name: Install Capacitor
        run: |
          npm install @capacitor/core@6.2.0 @capacitor/cli@6.2.0 --legacy-peer-deps
          WEB_DIR=""
          for dir in dist build www out .output/public; do
            if [ -d "$dir" ] && [ "$(ls -A $dir 2>/dev/null)" ]; then
              WEB_DIR="$dir"
              break
            fi
          done
          if [ -z "$WEB_DIR" ]; then
            WEB_DIR="dist"
            mkdir -p dist
            echo '<!DOCTYPE html><html><head><title>${appName}</title></head><body><div id=root></div></body></html>' > dist/index.html
          fi
          rm -f capacitor.config.ts capacitor.config.js capacitor.config.json
          npx cap init "${appName}" "${bundleId}" --web-dir "$WEB_DIR"
${url ? `
          # Configure server URL for WebView mode
          node -e "
            const fs = require('fs');
            const config = fs.readFileSync('capacitor.config.ts', 'utf8');
            const updated = config.replace('};', '  server: { url: \\"${url}\\", cleartext: true },\\n};');
            fs.writeFileSync('capacitor.config.ts', updated);
          "
` : ""}
          npm install @capacitor/ios@6.2.0 --legacy-peer-deps
          npx cap add ios
${pluginInstall}
      - name: Sync Capacitor
        run: npx cap sync ios

${signingMode === "release" ? `
      - name: Import signing certificate
        env:
          IOS_CERT_P12_BASE64: \${{ secrets.IOS_CERT_P12_BASE64 }}
          IOS_CERT_PASSWORD: \${{ secrets.IOS_CERT_PASSWORD }}
          IOS_PROVISIONING_PROFILE_BASE64: \${{ secrets.IOS_PROVISIONING_PROFILE_BASE64 }}
        run: |
          if [ -z "$IOS_CERT_P12_BASE64" ] || [ -z "$IOS_PROVISIONING_PROFILE_BASE64" ]; then
            echo "ERROR: Missing IOS_CERT_P12_BASE64 or IOS_PROVISIONING_PROFILE_BASE64 secrets on this repo."
            exit 1
          fi
          KEYCHAIN=build.keychain
          KEYCHAIN_PW=$(uuidgen)
          security create-keychain -p "$KEYCHAIN_PW" $KEYCHAIN
          security set-keychain-settings -lut 21600 $KEYCHAIN
          security unlock-keychain -p "$KEYCHAIN_PW" $KEYCHAIN
          security list-keychains -d user -s $KEYCHAIN $(security list-keychains -d user | tr -d '"')
          echo "$IOS_CERT_P12_BASE64" | base64 --decode > cert.p12
          security import cert.p12 -k $KEYCHAIN -P "$IOS_CERT_PASSWORD" -T /usr/bin/codesign -T /usr/bin/security
          security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$KEYCHAIN_PW" $KEYCHAIN
          mkdir -p ~/Library/MobileDevice/Provisioning\\ Profiles
          echo "$IOS_PROVISIONING_PROFILE_BASE64" | base64 --decode > ~/Library/MobileDevice/Provisioning\\ Profiles/build.mobileprovision
          rm cert.p12

      - name: Build & Archive iOS (Release)
        env:
          IOS_TEAM_ID: \${{ secrets.IOS_TEAM_ID }}
        run: |
          cd ios/App
          xcodebuild archive \\
            -workspace App.xcworkspace \\
            -scheme App \\
            -configuration Release \\
            -destination 'generic/platform=iOS' \\
            -archivePath "$GITHUB_WORKSPACE/App.xcarchive" \\
            DEVELOPMENT_TEAM="$IOS_TEAM_ID" \\
            CODE_SIGN_STYLE=Manual \\
            | tail -80

      - name: Export .ipa
        env:
          IOS_TEAM_ID: \${{ secrets.IOS_TEAM_ID }}
        run: |
          cat > $GITHUB_WORKSPACE/ExportOptions.plist <<PLIST
          <?xml version="1.0" encoding="UTF-8"?>
          <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
          <plist version="1.0"><dict>
            <key>method</key><string>app-store</string>
            <key>teamID</key><string>\${IOS_TEAM_ID}</string>
            <key>signingStyle</key><string>manual</string>
            <key>stripSwiftSymbols</key><true/>
          </dict></plist>
          PLIST
          xcodebuild -exportArchive \\
            -archivePath "$GITHUB_WORKSPACE/App.xcarchive" \\
            -exportOptionsPlist "$GITHUB_WORKSPACE/ExportOptions.plist" \\
            -exportPath "$GITHUB_WORKSPACE/ipa-out" \\
            | tail -50
          IPA_PATH=$(find "$GITHUB_WORKSPACE/ipa-out" -name "*.ipa" | head -1)
          if [ -n "$IPA_PATH" ]; then
            cp "$IPA_PATH" "$GITHUB_WORKSPACE/app.ipa"
            echo "ipa_found=true" >> $GITHUB_ENV
          else
            echo "ipa_found=false" >> $GITHUB_ENV
          fi

      - name: Upload .ipa
        if: env.ipa_found == 'true'
        uses: actions/upload-artifact@v4
        with:
          name: ios-release-ipa
          path: app.ipa
          retention-days: 7
          if-no-files-found: warn
` : `
      - name: Build iOS (Simulator)
        run: |
          cd ios/App
          xcodebuild build \\
            -workspace App.xcworkspace \\
            -scheme App \\
            -configuration Debug \\
            -destination 'platform=iOS Simulator,name=iPhone 16,OS=latest' \\
            -derivedDataPath build \\
            CODE_SIGN_IDENTITY="-" \\
            CODE_SIGNING_ALLOWED=NO \\
            | tail -50

      - name: Package .app
        run: |
          APP_PATH=$(find ios/App/build -name "*.app" -path "*/Debug-iphonesimulator/*" | head -1)
          if [ -n "$APP_PATH" ]; then
            cd $(dirname "$APP_PATH")
            zip -r "$GITHUB_WORKSPACE/ios-app.zip" "$(basename "$APP_PATH")"
            echo "app_found=true" >> $GITHUB_ENV
          else
            echo "No .app found"
            echo "app_found=false" >> $GITHUB_ENV
          fi

      - name: Upload iOS Simulator App
        if: env.app_found == 'true'
        uses: actions/upload-artifact@v4
        with:
          name: ios-simulator-app
          path: ios-app.zip
          retention-days: 7
          if-no-files-found: warn
`}

      - name: Upload Xcode Project
        uses: actions/upload-artifact@v4
        with:
          name: ios-xcode-project
          path: |
            ios/
          retention-days: 7
          if-no-files-found: warn
`;
}

async function startBuild(body: IOSBuildRequest, token: string) {
  const effectiveName = body.projectName || body.appName || "my-ios-app";

  if (!body.projectZip && !body.sourceRepoUrl && !body.url) {
    return new Response(
      JSON.stringify({ error: "projectZip, sourceRepoUrl, or url required" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  const username = await getAuthenticatedUser(token);
  const repoName = getRepoName(effectiveName);

  console.log(`Starting iOS build: repo=${repoName}`);

  const checkRes = await githubFetch(`/repos/${username}/${repoName}`, token);
  let repoExists = checkRes.ok;
  if (!checkRes.ok) await checkRes.text();
  else await checkRes.json();

  let baseSha: string;

  if (repoExists) {
    const mainRefRes = await githubFetch(`/repos/${username}/${repoName}/git/ref/heads/main`, token);
    if (!mainRefRes.ok) {
      try {
        const delRes = await githubFetch(`/repos/${username}/${repoName}`, token, { method: "DELETE" });
        if (!delRes.ok) await delRes.text();
      } catch {}
      await new Promise(r => setTimeout(r, 1000));
      repoExists = false;
    } else {
      const mainRef = await mainRefRes.json();
      baseSha = mainRef.object.sha;
    }
  }

  if (!repoExists) {
    const createRes = await githubFetch("/user/repos", token, {
      method: "POST",
      body: JSON.stringify({ name: repoName, description: `NativeBridge iOS: ${effectiveName}`, private: true, auto_init: true }),
    });
    if (!createRes.ok) {
      const err = await createRes.json();
      throw new Error(`Failed to create repo: ${err.message}`);
    }
    await new Promise(r => setTimeout(r, 2000));
    const mainRefRes = await githubFetch(`/repos/${username}/${repoName}/git/ref/heads/main`, token);
    if (!mainRefRes.ok) throw new Error("Failed to get initial commit ref");
    const mainRef = await mainRefRes.json();
    baseSha = mainRef.object.sha;
  }

  const workflowYml = getIOSWorkflow(
    body.appName || effectiveName,
    body.packageName || "com.nativebridge.ios",
    body.plugins || [],
    body.url,
    body.signingMode || "debug",
  );

  const treeItems: any[] = [];

  const wfBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, {
    method: "POST",
    body: JSON.stringify({ content: utf8ToBase64(workflowYml), encoding: "base64" }),
  });
  if (!wfBlobRes.ok) throw new Error("Failed to create workflow blob");
  const wfBlob = await wfBlobRes.json();
  treeItems.push({ path: ".github/workflows/build.yml", mode: "100644", type: "blob", sha: wfBlob.sha });

  if (body.projectZip) {
    const zipBlobRes = await githubFetch(`/repos/${username}/${repoName}/git/blobs`, token, {
      method: "POST",
      body: JSON.stringify({ content: body.projectZip, encoding: "base64" }),
    });
    if (!zipBlobRes.ok) throw new Error("Failed to create project blob");
    const zipBlob = await zipBlobRes.json();
    treeItems.push({ path: "source.zip", mode: "100644", type: "blob", sha: zipBlob.sha });
  }

  const treeRes = await githubFetch(`/repos/${username}/${repoName}/git/trees`, token, {
    method: "POST",
    body: JSON.stringify({ tree: treeItems, base_tree: baseSha! }),
  });
  if (!treeRes.ok) throw new Error("Failed to create tree");
  const tree = await treeRes.json();

  const commitRes = await githubFetch(`/repos/${username}/${repoName}/git/commits`, token, {
    method: "POST",
    body: JSON.stringify({ message: "NativeBridge: iOS build", tree: tree.sha, parents: [baseSha!] }),
  });
  if (!commitRes.ok) throw new Error("Failed to create commit");
  const commit = await commitRes.json();

  await githubFetch(`/repos/${username}/${repoName}/git/refs/heads/main`, token, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha, force: true }),
  });

  await new Promise(r => setTimeout(r, 3000));

  const runsRes = await githubFetch(`/repos/${username}/${repoName}/actions/runs`, token);
  const runs = await runsRes.json();
  const runId = runs.workflow_runs?.[0]?.id;

  return new Response(
    JSON.stringify({ success: true, repoName, username, runId }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );
}

async function checkStatus(body: IOSBuildRequest, token: string) {
  if (!body.repoName) return new Response(JSON.stringify({ error: "repoName required" }), {
    status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

  const username = await getAuthenticatedUser(token);

  if (!body.runId) {
    const runsRes = await githubFetch(`/repos/${username}/${body.repoName}/actions/runs`, token);
    const runs = await runsRes.json();
    const run = runs.workflow_runs?.[0];
    if (!run) return new Response(JSON.stringify({ status: "waiting" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
    return new Response(JSON.stringify({
      status: run.status === "completed" ? run.conclusion : run.status,
      runId: run.id,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }

  const runRes = await githubFetch(`/repos/${username}/${body.repoName}/actions/runs/${body.runId}`, token);
  const run = await runRes.json();

  let logs: string[] = [];
  let buildLogs: string | null = null;

  if (run.status === "in_progress" || run.status === "completed") {
    try {
      const jobsRes = await githubFetch(`/repos/${username}/${body.repoName}/actions/runs/${body.runId}/jobs`, token);
      const jobs = await jobsRes.json();
      for (const job of (jobs.jobs || [])) {
        for (const s of (job.steps || [])) {
          logs.push(`${s.status === "completed" ? (s.conclusion === "success" ? "✓" : "✗") : "⟳"} ${s.name}`);
        }
      }

      if (run.status === "completed" && run.conclusion === "failure") {
        for (const job of (jobs.jobs || [])) {
          if (!job?.id) continue;
          try {
            const logRes = await fetch(`${GITHUB_API}/repos/${username}/${body.repoName}/actions/jobs/${job.id}/logs`, {
              headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" },
              redirect: "follow",
            });
            if (logRes.ok) {
              const logText = await logRes.text();
              const lines = logText.split("\n").map(l => l.replace(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?/, ""));
              const errorLines = lines.filter(l =>
                l.includes("error:") || l.includes("Error:") || l.includes("FAILURE") ||
                l.includes("xcodebuild") || l.includes("Build Failed") ||
                l.includes("npm ERR!") || l.includes("not found")
              ).slice(0, 50);
              if (errorLines.length > 0) {
                buildLogs = errorLines.join("\n");
                break;
              }
            }
          } catch {}
        }
      }
    } catch {}
  }

  return new Response(JSON.stringify({
    status: run.status === "completed" ? run.conclusion : run.status,
    runId: run.id, logs, buildLogs,
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

async function downloadArtifact(body: IOSBuildRequest, token: string) {
  if (!body.repoName || !body.runId) return new Response(
    JSON.stringify({ error: "repoName and runId required" }),
    { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
  );

  const username = await getAuthenticatedUser(token);
  const artifactsRes = await githubFetch(`/repos/${username}/${body.repoName}/actions/runs/${body.runId}/artifacts`, token);
  const artifacts = await artifactsRes.json();
  const allArtifacts = artifacts.artifacts || [];
  // Prefer the signed .ipa when present, otherwise fall back to the simulator .app zip.
  const iosArtifact =
    allArtifacts.find((a: any) => a.name === "ios-release-ipa") ||
    allArtifacts.find((a: any) => a.name === "ios-simulator-app") ||
    allArtifacts.find((a: any) => a.name.includes("ios"));

  if (!iosArtifact) return new Response(JSON.stringify({
    error: "iOS artifact not found", available: allArtifacts.map((a: any) => a.name),
  }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  const dlUrl = `${GITHUB_API}/repos/${username}/${body.repoName}/actions/artifacts/${iosArtifact.id}/zip`;
  const initialRes = await fetch(dlUrl, {
    headers: { Authorization: `token ${token}`, Accept: "application/vnd.github.v3+json" },
    redirect: "manual",
  });

  let buf: ArrayBuffer;
  if (initialRes.status === 302) {
    const loc = initialRes.headers.get("Location");
    if (!loc) throw new Error("No redirect URL");
    await initialRes.text();
    buf = await (await fetch(loc)).arrayBuffer();
  } else if (initialRes.ok) {
    buf = await initialRes.arrayBuffer();
  } else {
    throw new Error(`Download failed: ${initialRes.status}`);
  }

  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }

  return new Response(JSON.stringify({
    success: true, artifactBase64: btoa(binary),
    artifactName: iosArtifact.name, artifactSize: buf.byteLength,
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

async function cleanupRepo(body: IOSBuildRequest, token: string) {
  if (!body.repoName) return new Response(JSON.stringify({ error: "repoName required" }), {
    status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
  const username = await getAuthenticatedUser(token);
  const res = await githubFetch(`/repos/${username}/${body.repoName}`, token, { method: "DELETE" });
  if (!res.ok && res.status !== 404) await res.text();
  if (res.ok) await res.text();
  return new Response(JSON.stringify({ success: true }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const token = Deno.env.get("GITHUB_TOKEN");
    if (!token) return new Response(JSON.stringify({ error: "GITHUB_TOKEN not configured" }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

    const body: IOSBuildRequest = await req.json();

    switch (body.action) {
      case "start": return await startBuild(body, token);
      case "status": return await checkStatus(body, token);
      case "download": return await downloadArtifact(body, token);
      case "delete-repo": return await cleanupRepo(body, token);
      default:
        return new Response(JSON.stringify({ error: "Invalid action" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("build-ios error:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
