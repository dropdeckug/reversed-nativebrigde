// AI Android Native Configuration — runs after Phase 2 (JS/TS wiring) and
// before Phase 3 (rebuild). Reads android/ native files + enabled plugin list
// and patches AndroidManifest.xml, MainActivity, styles.xml, strings.xml,
// app/build.gradle as needed, via Lovable AI Gateway tool calling. Streams
// progress via SSE so the Action Panel shows live "Editing X" entries.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface SourceFile { path: string; content: string }
interface Patch { path: string; content: string }

const MAX_FILE_BYTES = 16000;
const MAX_LOOPS = 12;

const TOOLS = [
  {
    type: "function",
    function: {
      name: "thinking",
      description: "Emit a short status caption (max 60 chars) describing what you're doing.",
      parameters: { type: "object", properties: { caption: { type: "string" } }, required: ["caption"] },
    },
  },
  {
    type: "function",
    function: {
      name: "patch_manifest",
      description: "Replace android/app/src/main/AndroidManifest.xml with the full new XML content.",
      parameters: { type: "object", properties: { content: { type: "string" }, reason: { type: "string" } }, required: ["content"] },
    },
  },
  {
    type: "function",
    function: {
      name: "patch_main_activity",
      description: "Replace MainActivity.java or MainActivity.kt. Provide the path and full new content.",
      parameters: {
        type: "object",
        properties: { path: { type: "string" }, content: { type: "string" }, reason: { type: "string" } },
        required: ["path", "content"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "patch_styles",
      description: "Replace android/app/src/main/res/values/styles.xml.",
      parameters: { type: "object", properties: { content: { type: "string" }, reason: { type: "string" } }, required: ["content"] },
    },
  },
  {
    type: "function",
    function: {
      name: "patch_strings",
      description: "Replace android/app/src/main/res/values/strings.xml.",
      parameters: { type: "object", properties: { content: { type: "string" }, reason: { type: "string" } }, required: ["content"] },
    },
  },
  {
    type: "function",
    function: {
      name: "patch_app_gradle",
      description: "Replace android/app/build.gradle.",
      parameters: { type: "object", properties: { content: { type: "string" }, reason: { type: "string" } }, required: ["content"] },
    },
  },
  {
    type: "function",
    function: {
      name: "done",
      description: "Signal that Android native configuration is complete.",
      parameters: { type: "object", properties: { summary: { type: "string" } } },
    },
  },
];

function systemPrompt(appName: string, packageName: string, plugins: string[]) {
  return `You are the NativeBridge Android Configuration Agent. After web JS/TS plugin wiring, you must patch the native Android project so enabled Capacitor plugins work at runtime.

## App
- App name: ${appName}
- Application ID / package: ${packageName}
- Enabled plugin IDs: ${plugins.join(", ") || "(none)"}

## Your job — narrow and concrete
1. Emit a short \`thinking\` caption before each patch.
2. **AndroidManifest.xml** — add the required \`<uses-permission>\` entries for each enabled plugin:
   - camera → CAMERA, (optionally) READ_MEDIA_IMAGES on SDK 33+
   - geolocation → ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION
   - push-notifications / push → POST_NOTIFICATIONS (Android 13+)
   - local-notifications → POST_NOTIFICATIONS, SCHEDULE_EXACT_ALARM, VIBRATE
   - filesystem / storage → READ_MEDIA_IMAGES, READ_MEDIA_VIDEO, READ_MEDIA_AUDIO (SDK 33+), legacy READ_EXTERNAL_STORAGE for SDK<=32
   - microphone / voice-recorder → RECORD_AUDIO
   - bluetooth-le → BLUETOOTH_SCAN, BLUETOOTH_CONNECT, ACCESS_FINE_LOCATION
   - contacts → READ_CONTACTS
   - calendar → READ_CALENDAR, WRITE_CALENDAR
   - network → ACCESS_NETWORK_STATE
   - Add \`<queries>\` blocks for package visibility when needed (browser intents, share targets).
   - Add deep-link \`<intent-filter android:autoVerify="true">\` inside MainActivity if app uses deep links (skip otherwise).
3. **MainActivity.java/.kt** — Capacitor auto-registers plugins from package.json. Only add manual \`registerPlugin(...)\` calls for community plugins that require it. Preserve existing code.
   - If edge-to-edge is enabled, MainActivity.java MUST import \`androidx.core.view.WindowCompat\` and call exactly \`WindowCompat.setDecorFitsSystemWindows(getWindow(), false);\` immediately AFTER \`super.onCreate(savedInstanceState);\`. Do not place it before \`super.onCreate\` because Capacitor's BridgeActivity must create the WebView first.
4. **styles.xml** — ensure AppTheme.NoActionBarLaunch + splash theme are intact; do not change colors unless clearly wrong.
5. **strings.xml** — set \`app_name\` to "${appName}".
6. **app/build.gradle** — ensure \`applicationId "${packageName}"\` matches; do not change SDK versions or signing config.
7. Call \`done\` when finished. Do NOT patch a file if no change is needed — skip it silently.

## Rules
- Always provide the FULL new file content (no diffs, no ellipses).
- Preserve all unrelated existing content (other permissions, plugin manifest merges, comments).
- Idempotent: if a permission already exists, do not re-add it; just skip the file.
- Output well-formed XML / Java / Kotlin / Gradle.
- NEVER delete \`<application>\`, \`<activity android:name=".MainActivity">\`, or existing plugin entries.
`;
}

async function callGateway(messages: any[], model: string, key: string): Promise<any> {
  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, tools: TOOLS, stream: false }),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`AI gateway ${resp.status}: ${text.slice(0, 300)}`);
  }
  return await resp.json();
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

  const androidFiles: SourceFile[] = body.androidFiles || [];
  const enabledPlugins: string[] = body.enabledPlugins || [];
  const appName: string = body.appName || "App";
  const packageName: string = body.packageName || "app.lovable.app";
  const model: string = body.model || "google/gemini-3.1-pro-preview";

  const fileIndex = new Map<string, string>();
  for (const f of androidFiles) fileIndex.set(f.path, f.content);

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: any) => controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(obj)}\n\n`));
      const patches: Patch[] = [];
      const reasoning: string[] = [];

      const filesContext = androidFiles
        .map((f) => `### ${f.path}\n\`\`\`\n${f.content.slice(0, MAX_FILE_BYTES)}\n\`\`\``)
        .join("\n\n");

      const messages: any[] = [
        { role: "system", content: systemPrompt(appName, packageName, enabledPlugins) },
        { role: "user", content: `Current Android native files:\n\n${filesContext}\n\nPatch only what is necessary for the enabled plugins. Call \`done\` when finished.` },
      ];

      try {
        send({ type: "caption", text: "Analyzing Android files" });

        for (let loop = 0; loop < MAX_LOOPS; loop++) {
          const data = await callGateway(messages, model, LOVABLE_API_KEY);
          const assistantMsg = data?.choices?.[0]?.message;
          if (!assistantMsg) break;
          messages.push(assistantMsg);

          const toolCalls = assistantMsg.tool_calls || [];
          if (toolCalls.length === 0) {
            if (assistantMsg.content) reasoning.push(String(assistantMsg.content).slice(0, 300));
            break;
          }

          let isDone = false;
          for (const tc of toolCalls) {
            const name = tc.function?.name;
            let args: any = {};
            try { args = JSON.parse(tc.function?.arguments || "{}"); } catch {}
            let toolResult = "ok";

            if (name === "thinking") {
              const cap = String(args.caption || "").slice(0, 80);
              if (cap) send({ type: "caption", text: cap });
            } else if (name === "done") {
              isDone = true;
              if (args.summary) reasoning.push(String(args.summary));
            } else if (name?.startsWith("patch_")) {
              let path = "";
              if (name === "patch_manifest") path = "android/app/src/main/AndroidManifest.xml";
              else if (name === "patch_styles") path = "android/app/src/main/res/values/styles.xml";
              else if (name === "patch_strings") path = "android/app/src/main/res/values/strings.xml";
              else if (name === "patch_app_gradle") path = "android/app/build.gradle";
              else if (name === "patch_main_activity") path = String(args.path || "");

              const content = String(args.content || "");
              const reason = String(args.reason || "Android config");
              if (path && content) {
                // Resolve actual existing path if MainActivity path differs
                if (name === "patch_main_activity" && !fileIndex.has(path)) {
                  const alt = Array.from(fileIndex.keys()).find((p) => p.endsWith("MainActivity.java") || p.endsWith("MainActivity.kt"));
                  if (alt) path = alt;
                }
                patches.push({ path, content });
                fileIndex.set(path, content);
                send({ type: "patch", path, reason });
                send({ type: "tool", op: "edit", path, reason });
                reasoning.push(`Patched ${path}: ${reason}`);
                toolResult = `Patched ${path}`;
              } else {
                toolResult = "Missing path or content";
              }
            } else {
              toolResult = `Unknown tool: ${name}`;
            }

            messages.push({ role: "tool", tool_call_id: tc.id, content: toolResult });
          }

          if (isDone) break;
        }

        send({ type: "done", patches, reasoning });
        controller.close();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        send({ type: "error", error: msg });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
});
