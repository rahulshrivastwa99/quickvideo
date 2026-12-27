// Values that differ between a test build and the store build come from the build settings, never from code.
const preview = process.env.APP_VARIANT !== 'production';
const id = process.env.APP_ID || 'com.example.quickvideo';
const CAMERA = 'Quick Video uses the camera so you can record your product.';
const MIC = 'Quick Video uses the microphone so your voice is in the reel.';

module.exports = {
  name: preview ? 'Quick Video (test)' : 'Quick Video',
  slug: 'quick-video',
  version: '0.1.0',
  scheme: 'quickvideo',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  icon: './assets/icon.png',
  backgroundColor: '#FFFFFF',
  ios: {
    bundleIdentifier: id,
    supportsTablet: true,
    config: { usesNonExemptEncryption: false },
    infoPlist: preview ? { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } } : {},
  },
  android: {
    package: id,
    adaptiveIcon: { foregroundImage: './assets/icon-front.png', backgroundColor: '#FFC21A' },
    predictiveBackGestureEnabled: true,
    allowBackup: false,
    // Photos are chosen with the phone's own picker, so the app never asks to see the whole gallery.
    blockedPermissions: [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.ACCESS_MEDIA_LOCATION',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
    // The Firebase file is given at build time and never saved in Git.
    ...(process.env.GOOGLE_SERVICES_JSON && {
      googleServicesFile: process.env.GOOGLE_SERVICES_JSON,
    }),
  },
  web: { bundler: 'metro', output: 'single' },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-video',
    'expo-font',
    'expo-sharing',
    'expo-web-browser',
    [
      'expo-splash-screen',
      { image: './assets/icon-front.png', imageWidth: 180, backgroundColor: '#FFC21A' },
    ],
    [
      'expo-camera',
      {
        cameraPermission: CAMERA,
        microphonePermission: MIC,
        recordAudioAndroid: true,
      },
    ],
    [
      'expo-image-picker',
      // Never turn camera or microphone off here: on Android that would remove them for recording too.
      { photosPermission: false, cameraPermission: CAMERA, microphonePermission: MIC },
    ],
    [
      'expo-media-library',
      {
        photosPermission: false,
        savePhotosPermission: 'Quick Video saves your finished reel to your gallery.',
        isAccessMediaLocationEnabled: false,
        granularPermissions: [],
      },
    ],
    ['expo-notifications', { color: '#FFC21A', defaultChannel: 'reels' }],
    // Plain http works only in test builds, for a server on your own computer.
    ['expo-build-properties', { android: { usesCleartextTraffic: preview } }],
  ],
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000',
    canChangeServer: preview,
    // Google Play and the App Store do not allow this way of paying, so store builds leave it out.
    canPay: (process.env.SOLD_THROUGH || (preview ? 'direct' : 'store')) === 'direct',
    ...(process.env.EAS_PROJECT_ID && { eas: { projectId: process.env.EAS_PROJECT_ID } }),
  },
};
