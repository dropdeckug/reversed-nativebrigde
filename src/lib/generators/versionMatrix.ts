/**
 * Single source of truth for Android build version compatibility.
 * All generators and workflows MUST import from here — no scattered hardcoded versions.
 */

export interface AndroidVersionConfig {
  capacitorVersion: string;
  compileSdk: number;
  targetSdk: number;
  minSdk: number;
  agpVersion: string;
  gradleVersion: string;
  jdkVersion: number;
  androidxActivityVersion: string;
  androidxAppCompatVersion: string;
  androidxCoordinatorLayoutVersion: string;
  androidxCoreVersion: string;
  androidxFragmentVersion: string;
  coreSplashScreenVersion: string;
  androidxWebkitVersion: string;
  junitVersion: string;
  androidxJunitVersion: string;
  androidxEspressoCoreVersion: string;
  cordovaAndroidVersion: string;
}

/**
 * Current stable config for Capacitor 6.2.x builds.
 * Capacitor 6.2.0 AAR metadata requires compileSdk >= 36.
 */
export const CURRENT_ANDROID_CONFIG: AndroidVersionConfig = {
  capacitorVersion: "6.2.0",
  compileSdk: 36,
  targetSdk: 36,
  minSdk: 24,
  agpVersion: "8.7.3",
  gradleVersion: "8.10.2",
  jdkVersion: 21,
  androidxActivityVersion: "1.9.3",
  androidxAppCompatVersion: "1.7.0",
  androidxCoordinatorLayoutVersion: "1.2.0",
  androidxCoreVersion: "1.15.0",
  androidxFragmentVersion: "1.8.5",
  coreSplashScreenVersion: "1.0.1",
  androidxWebkitVersion: "1.12.1",
  junitVersion: "4.13.2",
  androidxJunitVersion: "1.2.1",
  androidxEspressoCoreVersion: "3.6.1",
  cordovaAndroidVersion: "10.1.1",
};

/**
 * Generates the variables.gradle content from the version matrix.
 */
export function generateVariablesGradle(config = CURRENT_ANDROID_CONFIG): string {
  return `ext {
    minSdkVersion = ${config.minSdk}
    compileSdkVersion = ${config.compileSdk}
    targetSdkVersion = ${config.targetSdk}
    androidxActivityVersion = '${config.androidxActivityVersion}'
    androidxAppCompatVersion = '${config.androidxAppCompatVersion}'
    androidxCoordinatorLayoutVersion = '${config.androidxCoordinatorLayoutVersion}'
    androidxCoreVersion = '${config.androidxCoreVersion}'
    androidxFragmentVersion = '${config.androidxFragmentVersion}'
    coreSplashScreenVersion = '${config.coreSplashScreenVersion}'
    androidxWebkitVersion = '${config.androidxWebkitVersion}'
    junitVersion = '${config.junitVersion}'
    androidxJunitVersion = '${config.androidxJunitVersion}'
    androidxEspressoCoreVersion = '${config.androidxEspressoCoreVersion}'
    cordovaAndroidVersion = '${config.cordovaAndroidVersion}'
}
`;
}
