/**
 * Hardened plugin knowledge pack — single source of truth for wiring.
 * Mirrored on the client at src/lib/docs/capawesomeDocs.ts.
 *
 * For each plugin we record:
 *  - the exact files the agent is allowed to touch
 *  - permissions / manifest entries / gradle changes
 *  - code templates (import / register / usage / native)
 *  - Play Store compliance notes (targetSdk, deprecated APIs to avoid)
 *
 * The wiring agent receives ONLY the entries for currently-enabled plugins so
 * the system prompt stays compact.
 */

export type PluginCategory =
  | "auth"
  | "media"
  | "storage"
  | "notifications"
  | "device"
  | "ui"
  | "network"
  | "payments"
  | "analytics"
  | "background"
  | "location"
  | "system";

export interface PluginKnowledge {
  id: string;
  npm: string;
  importName: string;
  category: PluginCategory;
  capacitorVersions: string[];
  androidPermissions: string[];
  manifestEntries: string[];
  gradleDependencies: string[];
  gradlePlugins: string[];
  variablesGradle: Record<string, string>;
  /** Deep paths the agent may write to (`{package}` is substituted at build time). */
  filesTouched: string[];
  codeTemplates: {
    importLine?: string;
    register?: string;
    usage?: string;
    nativeJava?: string;
    nativeKotlin?: string;
  };
  setupNotes?: string;
  pitfalls?: string[];
  /** Play-Store compliance notes (foreground service types, photo picker, edge-to-edge, etc.). */
  playStoreCompliance?: string[];
  /** Newer-API guidance so the build doesn't trip targetSdk 34/35 policies. */
  targetSdkNotes?: string;
  docsUrl: string;
  source: "capawesome" | "capacitor" | "community";
}

const ANDROID_ENTRY_FILES = [
  "android/app/src/main/AndroidManifest.xml",
  "android/app/build.gradle",
  "android/build.gradle",
  "android/variables.gradle",
];

export const PLUGIN_KNOWLEDGE: Record<string, PluginKnowledge> = {
  // ── Edge-to-Edge (true native MainActivity WindowCompat wiring) ──
  // Sources:
  //   https://capawesome.io/plugins/android-edge-to-edge-support/
  //   https://developer.android.com/develop/ui/views/layout/edge-to-edge
  "edge-to-edge": {
    id: "edge-to-edge",
    npm: "@capacitor/status-bar",
    importName: "StatusBar",
    category: "ui",
    capacitorVersions: ["6", "7"],
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: ["androidx.core:core:1.13.1"],
    gradlePlugins: [],
    variablesGradle: { compileSdkVersion: "35", targetSdkVersion: "35", androidxCoreVersion: "1.13.1" },
    filesTouched: [
      ...ANDROID_ENTRY_FILES,
      "android/app/src/main/java/{package}/MainActivity.java",
      "android/app/src/main/res/values/styles.xml",
      "android/app/src/main/res/values-v27/styles.xml",
      "android/app/src/main/res/values-night/styles.xml",
      "android/app/src/main/assets/capacitor.config.json",
      "capacitor.config.ts",
      "capacitor.config.json",
      "src/main.tsx",
    ],
    codeTemplates: {
      importLine: `import { StatusBar, Style } from '@capacitor/status-bar';`,
      // NativeBridge patches MainActivity for draw-behind. StatusBar only handles overlay/icon contrast.
      usage: `// NativeBridge patches MainActivity.java directly for true edge-to-edge.
await StatusBar.setOverlaysWebView({ overlay: true });
await StatusBar.setBackgroundColor({ color: '#00000000' });
await StatusBar.setStyle({ style: Style.Light });`,
      nativeJava: `// android/app/src/main/java/{package}/MainActivity.java
package {package};

import android.os.Bundle;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // True native edge-to-edge. super.onCreate(...) must run first so Capacitor creates the WebView.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
    }
}`,
    },
    setupNotes:
      [
        "True edge-to-edge is handled by MainActivity.java, not by an edge-to-edge wrapper plugin.",
        "MainActivity MUST call WindowCompat.setDecorFitsSystemWindows(getWindow(), false) immediately after super.onCreate(savedInstanceState).",
        "If using @capacitor/keyboard, set `Keyboard.resizeOnFullScreen: false` to prevent webview resize fighting insets.",
        "Use @capacitor/status-bar only for overlay, background color, and icon contrast.",
        "styles.xml AppTheme must set <item name=\"android:statusBarColor\">@android:color/transparent</item> and <item name=\"android:navigationBarColor\">@android:color/transparent</item>; on API 29+ also set android:enforceStatusBarContrast=false and android:enforceNavigationBarContrast=false.",
      ].join(" "),
    pitfalls: [
      "Do NOT install @capacitor/edge-to-edge or @capawesome/capacitor-android-edge-to-edge-support for true edge-to-edge — NativeBridge owns the WindowCompat patch.",
      "Do NOT leave statusBarColor unset — it stays the AppTheme default (often white) and the OS will not auto-tint icons, producing invisible icons on dark apps. This is the #1 reported bug.",
      "Do NOT place WindowCompat.setDecorFitsSystemWindows(getWindow(), false) before super.onCreate(savedInstanceState).",
    ],
    playStoreCompliance: [
      "Android 15 enforces edge-to-edge for apps with targetSdk 35. Without MainActivity WindowCompat handling the OS can draw under cut-out areas and Play pre-launch reports may flag UI clipping.",
    ],
    targetSdkNotes:
      "Set targetSdkVersion = 35+ in android/variables.gradle. Bump androidxCoreVersion to 1.13.1+ for WindowCompat. Wrap top/bottom-bound layouts with safe-area or WindowInsetsCompat.Type.systemBars() | displayCutout() to keep content above system bars.",
    docsUrl: "https://developer.android.com/develop/ui/views/layout/edge-to-edge",
    source: "capacitor",
  },

  // ── Push (POST_NOTIFICATIONS, FCM v1, default channel) ──
  "push-notifications": {
    id: "push-notifications",
    npm: "@capacitor/push-notifications",
    importName: "PushNotifications",
    category: "notifications",
    capacitorVersions: ["6", "7"],
    androidPermissions: ["android.permission.POST_NOTIFICATIONS"],
    manifestEntries: [
      `<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />`,
      // Default notification channel meta — referenced by FCM when payload has no channel.
      `<!-- inside <application> -->
<meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="default" />`,
    ],
    gradleDependencies: ["com.google.gms:google-services:4.4.2"],
    gradlePlugins: ["com.google.gms.google-services"],
    variablesGradle: {},
    filesTouched: [
      ...ANDROID_ENTRY_FILES,
      "android/app/google-services.json",
      "capacitor.config.ts",
      "capacitor.config.json",
    ],
    codeTemplates: {
      importLine: `import { PushNotifications } from '@capacitor/push-notifications';`,
      usage: `// 1. Create the default channel BEFORE first registration (Android 8+ requires channels).
await PushNotifications.createChannel({
  id: 'default',
  name: 'Default',
  description: 'General notifications',
  importance: 4, // HIGH
  visibility: 1,
}).catch(() => {});
const perm = await PushNotifications.requestPermissions();
if (perm.receive === 'granted') await PushNotifications.register();
PushNotifications.addListener('registration', t => console.log('FCM token', t.value));`,
    },
    setupNotes:
      "Requires google-services.json from Firebase (FCM v1). Drop into android/app/ and apply the google-services Gradle plugin. Create the 'default' notification channel at runtime before register() — otherwise notifications are silently dropped on Android 8+.",
    pitfalls: [
      "POST_NOTIFICATIONS must be requested at runtime on Android 13+.",
      "Build fails if google-services.json is missing or package_name does not match applicationId.",
      "Notifications drop silently if no channel exists when the payload is delivered.",
    ],
    playStoreCompliance: [
      "Legacy FCM HTTP API was decommissioned in 2024; use FCM HTTP v1 from your backend.",
    ],
    targetSdkNotes:
      "Runtime POST_NOTIFICATIONS required on API 33+. Notification channels mandatory from API 26.",
    docsUrl: "https://capacitorjs.com/docs/apis/push-notifications",
    source: "capacitor",
  },


  // ── Google Sign-In (Capawesome — Credential Manager under the hood) ──
  "google-auth": {
    id: "google-auth",
    npm: "@capawesome/capacitor-google-sign-in",
    importName: "GoogleSignIn",
    category: "auth",
    capacitorVersions: ["6", "7"],
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: { minSdkVersion: "23" },
    filesTouched: [
      ...ANDROID_ENTRY_FILES,
      "android/app/src/main/res/values/strings.xml",
      "src/contexts/AuthProvider.tsx",
      "src/hooks/useAuth.ts",
      ".env",
      "src/vite-env.d.ts",
    ],
    codeTemplates: {
      importLine: `import { GoogleSignIn } from '@capawesome/capacitor-google-sign-in';`,
      usage: `await GoogleSignIn.initialize({ webClientId: import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID });\nconst result = await GoogleSignIn.signIn();\nconsole.log('idToken', result.idToken);`,
    },
    setupNotes:
      "Uses Android Credential Manager under the hood (the modern, non-deprecated path). Register the SHA-1 of every signing key in your Google Cloud OAuth client.",
    pitfalls: [
      "Do NOT use the legacy GoogleSignInClient API — it is deprecated and Play warns about it.",
      "Web Client ID (not Android Client ID) goes into webClientId.",
      "App must be signed with a key whose SHA-1 is registered in the OAuth client.",
    ],
    playStoreCompliance: [
      "Google Identity Services / Credential Manager is the only path Google supports for new apps. The deprecated com.google.android.gms:play-services-auth flow triggers warnings during Play review.",
    ],
    targetSdkNotes:
      "Requires minSdkVersion 23. Credential Manager needs androidx.credentials >= 1.3.x (added transitively).",
    docsUrl: "https://capawesome.io/plugins/google-sign-in/",
    source: "capawesome",
  },

  // ── Camera (Photo Picker on SDK 33+, FileProvider for capture intent) ──
  camera: {
    id: "camera",
    npm: "@capacitor/camera",
    importName: "Camera",
    category: "media",
    capacitorVersions: ["6", "7"],
    androidPermissions: ["android.permission.CAMERA"],
    manifestEntries: [
      `<uses-permission android:name="android.permission.CAMERA" />`,
      `<uses-feature android:name="android.hardware.camera" android:required="false" />`,
      // FileProvider required for camera capture intent on API 24+.
      `<provider
  android:name="androidx.core.content.FileProvider"
  android:authorities="\${applicationId}.fileprovider"
  android:exported="false"
  android:grantUriPermissions="true">
  <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/file_paths" />
</provider>`,
    ],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: [
      ...ANDROID_ENTRY_FILES,
      "android/app/src/main/res/xml/file_paths.xml",
    ],
    codeTemplates: {
      importLine: `import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';`,
      usage: `const photo = await Camera.getPhoto({ quality: 90, resultType: CameraResultType.Uri, source: CameraSource.Prompt });`,
    },
    setupNotes:
      "Prefer Photo Picker (no storage permission). Create res/xml/file_paths.xml with <external-files-path/> and <cache-path/> entries; without it camera capture crashes on API 24+.",
    pitfalls: [
      "Asking for READ_EXTERNAL_STORAGE on Android 13+ is rejected; use READ_MEDIA_IMAGES or Photo Picker.",
      "Missing FileProvider authority causes FileUriExposedException on first photo capture.",
    ],
    playStoreCompliance: [
      "Photo Picker avoids the heavyweight photo/video permissions declaration form on Play Console.",
    ],
    targetSdkNotes:
      "On targetSdk 34+, declare READ_MEDIA_VISUAL_USER_SELECTED if you allow partial access.",
    docsUrl: "https://capacitorjs.com/docs/apis/camera",
    source: "capacitor",
  },

  // ── Keyboard ──
  keyboard: {
    id: "keyboard",
    npm: "@capacitor/keyboard",
    importName: "Keyboard",
    category: "ui",
    capacitorVersions: ["6", "7"],
    androidPermissions: [],
    manifestEntries: [
      // Applied to <activity android:name=".MainActivity"> — agent must merge, not duplicate.
      `<!-- on MainActivity --> android:windowSoftInputMode="adjustResize"`,
    ],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: [
      ...ANDROID_ENTRY_FILES,
      "capacitor.config.ts",
      "capacitor.config.json",
    ],
    codeTemplates: {
      importLine: `import { Keyboard, KeyboardResize } from '@capacitor/keyboard';`,
      usage: `Keyboard.setResizeMode({ mode: KeyboardResize.Body });`,
    },
    setupNotes:
      "Set android:windowSoftInputMode=\"adjustResize\" on MainActivity in AndroidManifest. Configure plugins.Keyboard = { resize: 'body', resizeOnFullScreen: true } in capacitor.config.",
    pitfalls: [
      "Without adjustResize the WebView is overlaid by the keyboard — inputs become invisible.",
      "If edge-to-edge is enabled, set resizeOnFullScreen: false to avoid fighting WindowInsets.",
    ],
    docsUrl: "https://capacitorjs.com/docs/apis/keyboard",
    source: "capacitor",
  },

  // ── Splash Screen ──
  "splash-screen": {
    id: "splash-screen",
    npm: "@capacitor/splash-screen",
    importName: "SplashScreen",
    category: "ui",
    capacitorVersions: ["6", "7"],
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: ["androidx.core:core-splashscreen:1.0.1"],
    gradlePlugins: [],
    variablesGradle: { coreSplashScreenVersion: "1.0.1" },
    filesTouched: [
      ...ANDROID_ENTRY_FILES,
      "capacitor.config.ts",
      "capacitor.config.json",
    ],
    codeTemplates: {
      importLine: `import { SplashScreen } from '@capacitor/splash-screen';`,
      usage: `await SplashScreen.hide();`,
    },
    setupNotes:
      "Configure plugins.SplashScreen = { launchShowDuration: 2000, autoHide: true, backgroundColor: '#000000', androidSplashResourceName: 'splash', showSpinner: false } in capacitor.config.",
    pitfalls: [
      "If autoHide=false and SplashScreen.hide() is never called the app appears frozen on the splash.",
    ],
    docsUrl: "https://capacitorjs.com/docs/apis/splash-screen",
    source: "capacitor",
  },



  // ── Geolocation ──
  geolocation: {
    id: "geolocation",
    npm: "@capacitor/geolocation",
    importName: "Geolocation",
    category: "location",
    capacitorVersions: ["6", "7"],
    androidPermissions: [
      "android.permission.ACCESS_COARSE_LOCATION",
      "android.permission.ACCESS_FINE_LOCATION",
    ],
    manifestEntries: [
      `<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />`,
      `<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />`,
    ],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { Geolocation } from '@capacitor/geolocation';`,
      usage: `await Geolocation.requestPermissions();\nconst pos = await Geolocation.getCurrentPosition();`,
    },
    pitfalls: [
      "Background location requires a separate ACCESS_BACKGROUND_LOCATION request and a Play Store declaration.",
    ],
    playStoreCompliance: [
      "Do NOT add ACCESS_BACKGROUND_LOCATION unless absolutely required — it triggers a manual Play review.",
    ],
    docsUrl: "https://capacitorjs.com/docs/apis/geolocation",
    source: "capacitor",
  },

  // ── Filesystem ──
  filesystem: {
    id: "filesystem",
    npm: "@capacitor/filesystem",
    importName: "Filesystem",
    category: "storage",
    capacitorVersions: ["6", "7"],
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';`,
      usage: `await Filesystem.writeFile({ path: 'note.txt', data: 'hi', directory: Directory.Documents, encoding: Encoding.UTF8 });`,
    },
    setupNotes:
      "Scoped storage is used on Android 11+; no READ/WRITE_EXTERNAL_STORAGE needed for app-private dirs.",
    playStoreCompliance: [
      "Never request MANAGE_EXTERNAL_STORAGE unless you are a file manager — Play will reject otherwise.",
    ],
    docsUrl: "https://capacitorjs.com/docs/apis/filesystem",
    source: "capacitor",
  },

  // ── Local Notifications ──
  "local-notifications": {
    id: "local-notifications",
    npm: "@capacitor/local-notifications",
    importName: "LocalNotifications",
    category: "notifications",
    capacitorVersions: ["6", "7"],
    androidPermissions: ["android.permission.POST_NOTIFICATIONS"],
    manifestEntries: [
      `<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />`,
      `<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />`,
    ],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { LocalNotifications } from '@capacitor/local-notifications';`,
      usage: `// Create default channel BEFORE scheduling (Android 8+).
await LocalNotifications.createChannel({
  id: 'default', name: 'Default', description: 'General',
  importance: 4, visibility: 1,
}).catch(() => {});
await LocalNotifications.requestPermissions();
await LocalNotifications.schedule({
  notifications: [{ id: 1, title: 'Hi', body: 'Reminder',
    channelId: 'default',
    schedule: { at: new Date(Date.now() + 5000) } }]
});`,
    },

    pitfalls: [
      "SCHEDULE_EXACT_ALARM on Android 14+ requires a user-visible feature; otherwise drop it and use inexact scheduling.",
    ],
    playStoreCompliance: [
      "USE_EXACT_ALARM (not SCHEDULE_EXACT_ALARM) is allowed only for alarm/clock/calendar apps. Most apps should request inexact alarms.",
    ],
    targetSdkNotes:
      "POST_NOTIFICATIONS is a runtime permission from API 33; SCHEDULE_EXACT_ALARM is a special permission from API 31.",
    docsUrl: "https://capacitorjs.com/docs/apis/local-notifications",
    source: "capacitor",
  },

  // ── Biometrics ──
  "capawesome-biometrics": {
    id: "capawesome-biometrics",
    npm: "@capawesome/capacitor-biometrics",
    importName: "Biometrics",
    category: "auth",
    capacitorVersions: ["6", "7"],
    androidPermissions: ["android.permission.USE_BIOMETRIC"],
    manifestEntries: [
      `<uses-permission android:name="android.permission.USE_BIOMETRIC" />`,
    ],
    gradleDependencies: ["androidx.biometric:biometric:1.2.0-alpha05"],
    gradlePlugins: [],
    variablesGradle: { minSdkVersion: "23" },
    filesTouched: [
      ...ANDROID_ENTRY_FILES,
      "src/hooks/useAuth.ts",
    ],
    codeTemplates: {
      importLine: `import { Biometrics } from '@capawesome/capacitor-biometrics';`,
      usage: `const { available } = await Biometrics.isAvailable();\nif (available) await Biometrics.authenticate({ reason: 'Unlock' });`,
    },
    targetSdkNotes:
      "Use androidx.biometric (not the deprecated FingerprintManager). minSdk 23 required.",
    docsUrl: "https://capawesome.io/plugins/biometrics/",
    source: "capawesome",
  },

  // ── Background Task ──
  "capawesome-background-task": {
    id: "capawesome-background-task",
    npm: "@capawesome/capacitor-background-task",
    importName: "BackgroundTask",
    category: "background",
    capacitorVersions: ["6", "7"],
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { BackgroundTask } from '@capawesome/capacitor-background-task';`,
      usage: `const taskId = await BackgroundTask.beforeExit(async () => { /* work */ BackgroundTask.finish({ taskId }); });`,
    },
    playStoreCompliance: [
      "If you start a foreground service, declare foregroundServiceType in the manifest (e.g. dataSync, location) — required on Android 14+.",
    ],
    targetSdkNotes:
      "Android 14 (API 34) enforces foregroundServiceType. Choose 'dataSync' for background sync work.",
    docsUrl: "https://capawesome.io/plugins/background-task/",
    source: "capawesome",
  },

  // ── In-App Updates ──
  "capawesome-app-update": {
    id: "capawesome-app-update",
    npm: "@capawesome/capacitor-app-update",
    importName: "AppUpdate",
    category: "system",
    capacitorVersions: ["6", "7"],
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: ["com.google.android.play:app-update:2.1.0"],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { AppUpdate, AppUpdateAvailability } from '@capawesome/capacitor-app-update';`,
      usage: `const info = await AppUpdate.getAppUpdateInfo();\nif (info.updateAvailability === AppUpdateAvailability.UPDATE_AVAILABLE) await AppUpdate.startFlexibleUpdate();`,
    },
    pitfalls: [
      "Only works for apps installed via Google Play — sideloaded installs always report UPDATE_NOT_AVAILABLE.",
    ],
    docsUrl: "https://capawesome.io/plugins/app-update/",
    source: "capawesome",
  },

  // ── File Picker ──
  "capawesome-file-picker": {
    id: "capawesome-file-picker",
    npm: "@capawesome/capacitor-file-picker",
    importName: "FilePicker",
    category: "storage",
    capacitorVersions: ["6", "7"],
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { FilePicker } from '@capawesome/capacitor-file-picker';`,
      usage: `const result = await FilePicker.pickFiles({ types: ['application/pdf'] });`,
    },
    setupNotes:
      "Uses Android's Storage Access Framework — no storage permission needed.",
    docsUrl: "https://capawesome.io/plugins/file-picker/",
    source: "capawesome",
  },
};

/**
 * Resolve the knowledge entries relevant for a set of enabled plugin ids.
 * Returns only entries we actually have hardened knowledge for — the wiring
 * agent falls back to its generic prompt for anything else.
 */
export function resolvePluginKnowledge(enabledPluginIds: string[]): PluginKnowledge[] {
  const out: PluginKnowledge[] = [];
  const seen = new Set<string>();
  for (const id of enabledPluginIds) {
    const k = PLUGIN_KNOWLEDGE[id];
    if (!k || seen.has(k.npm)) continue;
    seen.add(k.npm);
    out.push(k);
  }
  return out;
}

/**
 * Build a compact markdown digest of the knowledge for the given plugins.
 * This is what we inject into the wiring agent's system prompt.
 */
export function buildKnowledgeDigest(enabledPluginIds: string[]): string {
  const entries = resolvePluginKnowledge(enabledPluginIds);
  if (entries.length === 0) return "";
  const lines: string[] = ["## Hardened plugin knowledge (use VERBATIM)"];
  for (const e of entries) {
    lines.push(`### ${e.npm}  (category: ${e.category})`);
    lines.push(`Import: \`${e.codeTemplates.importLine || ""}\``);
    if (e.codeTemplates.usage) lines.push(`Usage:\n\`\`\`ts\n${e.codeTemplates.usage}\n\`\`\``);
    if (e.codeTemplates.nativeJava)
      lines.push(`MainActivity.java patch (apply VERBATIM, substitute {package}):\n\`\`\`java\n${e.codeTemplates.nativeJava}\n\`\`\``);
    if (e.androidPermissions.length)
      lines.push(`Permissions: ${e.androidPermissions.join(", ")}`);
    if (e.manifestEntries.length)
      lines.push(`Manifest:\n${e.manifestEntries.map((m) => `  ${m}`).join("\n")}`);
    if (e.gradleDependencies.length)
      lines.push(`Gradle deps: ${e.gradleDependencies.join(", ")}`);
    if (e.gradlePlugins.length)
      lines.push(`Gradle plugins: ${e.gradlePlugins.join(", ")}`);
    if (Object.keys(e.variablesGradle).length)
      lines.push(`variables.gradle: ${Object.entries(e.variablesGradle).map(([k, v]) => `${k}=${v}`).join(", ")}`);
    lines.push(`Files agent may touch: ${e.filesTouched.join(", ")}`);
    if (e.setupNotes) lines.push(`Setup: ${e.setupNotes}`);
    if (e.pitfalls?.length) lines.push(`Pitfalls:\n${e.pitfalls.map((p) => `  - ${p}`).join("\n")}`);
    if (e.playStoreCompliance?.length)
      lines.push(`Play Store:\n${e.playStoreCompliance.map((p) => `  - ${p}`).join("\n")}`);
    if (e.targetSdkNotes) lines.push(`targetSdk: ${e.targetSdkNotes}`);
    lines.push("");
  }
  return lines.join("\n");
}
