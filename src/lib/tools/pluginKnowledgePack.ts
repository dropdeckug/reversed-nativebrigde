/**
 * Client-side mirror of supabase/functions/_shared/pluginKnowledge.ts.
 * Used by the dashboard UI to render the "What this touches" surface.
 * The actual agent injection happens server-side in the edge functions.
 */

export type PluginCategory =
  | "auth" | "media" | "storage" | "notifications" | "device"
  | "ui" | "network" | "payments" | "analytics" | "background" | "location" | "system";

export interface PluginKnowledge {
  id: string;
  npm: string;
  importName: string;
  category: PluginCategory;
  androidPermissions: string[];
  manifestEntries: string[];
  gradleDependencies: string[];
  gradlePlugins: string[];
  variablesGradle: Record<string, string>;
  filesTouched: string[];
  codeTemplates: { importLine?: string; usage?: string; nativeJava?: string };
  setupNotes?: string;
  pitfalls?: string[];
  playStoreCompliance?: string[];
  targetSdkNotes?: string;
  docsUrl: string;
}

const ANDROID_ENTRY_FILES = [
  "android/app/src/main/AndroidManifest.xml",
  "android/app/build.gradle",
  "android/build.gradle",
  "android/variables.gradle",
];

export const PLUGIN_KNOWLEDGE: Record<string, PluginKnowledge> = {
  "edge-to-edge": {
    id: "edge-to-edge",
    npm: "@capacitor/status-bar",
    importName: "StatusBar",
    category: "ui",
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: ["androidx.core:core:1.13.1"],
    gradlePlugins: [],
    variablesGradle: { compileSdkVersion: "35", targetSdkVersion: "35", androidxCoreVersion: "1.13.1" },
    filesTouched: [
      ...ANDROID_ENTRY_FILES,
      "android/app/src/main/java/{package}/MainActivity.java",
      "android/app/src/main/res/values/styles.xml",
      "android/app/src/main/res/values-night/styles.xml",
      "android/app/src/main/assets/capacitor.config.json",
      "capacitor.config.ts",
      "src/main.tsx",
    ],
    codeTemplates: {
      importLine: `import { StatusBar, Style } from '@capacitor/status-bar';`,
      usage: `await StatusBar.setOverlaysWebView({ overlay: true });\nawait StatusBar.setBackgroundColor({ color: '#00000000' });\nawait StatusBar.setStyle({ style: Style.Light });`,
      nativeJava: `super.onCreate(savedInstanceState);\n// True native edge-to-edge. super.onCreate(...) must run first so Capacitor creates the WebView.\nWindowCompat.setDecorFitsSystemWindows(getWindow(), false);`,
    },
    setupNotes:
      "True edge-to-edge is not delegated to a plugin. NativeBridge MUST patch MainActivity.java directly: import androidx.core.view.WindowCompat and call WindowCompat.setDecorFitsSystemWindows(getWindow(), false) immediately after super.onCreate(savedInstanceState). StatusBar is only used for overlay/color/icon contrast.",
    pitfalls: [
      "Blank or clipped APK after enabling edge-to-edge → do not rely on a plugin wrapper; patch MainActivity.java directly after super.onCreate(savedInstanceState).",
      "Do NOT install @capacitor/edge-to-edge or @capawesome/capacitor-android-edge-to-edge-support for true edge-to-edge — NativeBridge owns the native WindowCompat call.",
      "If using @capacitor/keyboard, set Keyboard.resizeOnFullScreen=false.",
    ],
    playStoreCompliance: ["Android 15 enforces edge-to-edge for targetSdk 35."],
    targetSdkNotes: "Set targetSdkVersion = 35 in android/variables.gradle; bump androidx.core to 1.13.1+.",
    docsUrl: "https://capawesome.io/plugins/android-edge-to-edge-support/",
  },
  "push-notifications": {
    id: "push-notifications",
    npm: "@capacitor/push-notifications",
    importName: "PushNotifications",
    category: "notifications",
    androidPermissions: ["android.permission.POST_NOTIFICATIONS"],
    manifestEntries: [`<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />`],
    gradleDependencies: ["com.google.gms:google-services:4.4.2"],
    gradlePlugins: ["com.google.gms.google-services"],
    variablesGradle: {},
    filesTouched: [...ANDROID_ENTRY_FILES, "android/app/google-services.json"],
    codeTemplates: {
      importLine: `import { PushNotifications } from '@capacitor/push-notifications';`,
      usage: `const perm = await PushNotifications.requestPermissions();\nif (perm.receive === 'granted') await PushNotifications.register();`,
    },
    setupNotes: "Drop google-services.json into android/app/. FCM v1 only — legacy HTTP API is deprecated.",
    playStoreCompliance: ["POST_NOTIFICATIONS is required at runtime on Android 13+."],
    targetSdkNotes: "Runtime permission on API 33+.",
    docsUrl: "https://capacitorjs.com/docs/apis/push-notifications",
  },
  "google-auth": {
    id: "google-auth",
    npm: "@capawesome/capacitor-google-sign-in",
    importName: "GoogleSignIn",
    category: "auth",
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: { minSdkVersion: "23" },
    filesTouched: [...ANDROID_ENTRY_FILES, "src/contexts/AuthProvider.tsx", ".env", "src/vite-env.d.ts"],
    codeTemplates: {
      importLine: `import { GoogleSignIn } from '@capawesome/capacitor-google-sign-in';`,
      usage: `await GoogleSignIn.initialize({ webClientId: import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID });\nconst result = await GoogleSignIn.signIn();`,
    },
    setupNotes: "Uses Credential Manager. Register the signing SHA-1 in your Google Cloud OAuth client.",
    pitfalls: ["Use the WEB client ID (not Android) in webClientId."],
    playStoreCompliance: ["Credential Manager is the only Google-supported auth path for new apps."],
    targetSdkNotes: "Requires minSdkVersion 23.",
    docsUrl: "https://capawesome.io/plugins/google-sign-in/",
  },
  camera: {
    id: "camera",
    npm: "@capacitor/camera",
    importName: "Camera",
    category: "media",
    androidPermissions: ["android.permission.CAMERA"],
    manifestEntries: [
      `<uses-permission android:name="android.permission.CAMERA" />`,
      `<uses-feature android:name="android.hardware.camera" android:required="false" />`,
    ],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';`,
      usage: `const photo = await Camera.getPhoto({ quality: 90, resultType: CameraResultType.Uri, source: CameraSource.Prompt });`,
    },
    setupNotes: "Prefer the system Photo Picker — no storage permission needed.",
    playStoreCompliance: ["Photo Picker avoids the Play Console media-permissions declaration."],
    docsUrl: "https://capacitorjs.com/docs/apis/camera",
  },
  geolocation: {
    id: "geolocation",
    npm: "@capacitor/geolocation",
    importName: "Geolocation",
    category: "location",
    androidPermissions: ["android.permission.ACCESS_COARSE_LOCATION", "android.permission.ACCESS_FINE_LOCATION"],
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
    playStoreCompliance: ["Do NOT add ACCESS_BACKGROUND_LOCATION unless absolutely required."],
    docsUrl: "https://capacitorjs.com/docs/apis/geolocation",
  },
  filesystem: {
    id: "filesystem",
    npm: "@capacitor/filesystem",
    importName: "Filesystem",
    category: "storage",
    androidPermissions: [],
    manifestEntries: [],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { Filesystem, Directory } from '@capacitor/filesystem';`,
      usage: `await Filesystem.writeFile({ path: 'note.txt', data: 'hi', directory: Directory.Documents });`,
    },
    setupNotes: "Scoped storage on Android 11+; no storage permission needed for app-private dirs.",
    docsUrl: "https://capacitorjs.com/docs/apis/filesystem",
  },
  "local-notifications": {
    id: "local-notifications",
    npm: "@capacitor/local-notifications",
    importName: "LocalNotifications",
    category: "notifications",
    androidPermissions: ["android.permission.POST_NOTIFICATIONS"],
    manifestEntries: [`<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />`],
    gradleDependencies: [],
    gradlePlugins: [],
    variablesGradle: {},
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { LocalNotifications } from '@capacitor/local-notifications';`,
      usage: `await LocalNotifications.requestPermissions();\nawait LocalNotifications.schedule({ notifications: [{ id: 1, title: 'Hi', body: 'Reminder' }] });`,
    },
    playStoreCompliance: ["USE_EXACT_ALARM is only allowed for alarm/clock/calendar apps."],
    docsUrl: "https://capacitorjs.com/docs/apis/local-notifications",
  },
  "capawesome-biometrics": {
    id: "capawesome-biometrics",
    npm: "@capawesome/capacitor-biometrics",
    importName: "Biometrics",
    category: "auth",
    androidPermissions: ["android.permission.USE_BIOMETRIC"],
    manifestEntries: [`<uses-permission android:name="android.permission.USE_BIOMETRIC" />`],
    gradleDependencies: ["androidx.biometric:biometric:1.2.0-alpha05"],
    gradlePlugins: [],
    variablesGradle: { minSdkVersion: "23" },
    filesTouched: ANDROID_ENTRY_FILES,
    codeTemplates: {
      importLine: `import { Biometrics } from '@capawesome/capacitor-biometrics';`,
      usage: `if ((await Biometrics.isAvailable()).available) await Biometrics.authenticate({ reason: 'Unlock' });`,
    },
    targetSdkNotes: "androidx.biometric (not deprecated FingerprintManager).",
    docsUrl: "https://capawesome.io/plugins/biometrics/",
  },
  "capawesome-app-update": {
    id: "capawesome-app-update",
    npm: "@capawesome/capacitor-app-update",
    importName: "AppUpdate",
    category: "system",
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
    docsUrl: "https://capawesome.io/plugins/app-update/",
  },
};

export function getPluginKnowledge(pluginId: string): PluginKnowledge | null {
  return PLUGIN_KNOWLEDGE[pluginId] ?? null;
}
