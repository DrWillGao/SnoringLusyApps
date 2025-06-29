export default {
  name: "Sleep Tracker",
  slug: "sleep-tracker",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "automatic",
  splash: {
    image: "./assets/splash.png",
    resizeMode: "contain",
    backgroundColor: "#0f172a"
  },
  assetBundlePatterns: [
    "**/*"
  ],
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.yourcompany.sleeptracker",
    buildNumber: "1",
    infoPlist: {
      NSMicrophoneUsageDescription: "This app uses the microphone to record audio during your sleep to detect snoring patterns.",
      UIBackgroundModes: [
        "audio"
      ]
    }
  },
  android: {
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#0f172a"
    },
    package: "com.yourcompany.sleeptracker",
    versionCode: 1,
    permissions: [
      "android.permission.RECORD_AUDIO",
      "android.permission.FOREGROUND_SERVICE",
      "android.permission.WAKE_LOCK"
    ]
  },
  web: {
    favicon: "./assets/favicon.png"
  },
  plugins: [
    "expo-font",
    "expo-av",
    "expo-file-system"
  ],
  extra: {
    eas: {
      projectId: "your-project-id-here"
    },
    // App configuration options
    appConfig: {
      // Set this to false in production to disable debug logging
      enableDebugLogs: false,
      // Maximum recording duration in milliseconds (8 hours)
      maxRecordingDuration: 28800000,
      // Snoring detection thresholds
      snoringDetection: {
        minThreshold: 0.3,   // Minimum probability to consider as snoring
        moderateThreshold: 0.5,  // Threshold for moderate snoring
        severeThreshold: 0.7     // Threshold for severe snoring
      },
      // Maximum number of highlights to extract
      maxHighlights: 10
    }
  }
};
