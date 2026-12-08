import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'MyLife OS',
  slug: 'mylife-os',
  version: '0.1.0',
  scheme: 'mylifeos',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  newArchEnabled: true,
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.mylifeos.app',
    infoPlist: {
      NSCameraUsageDescription: 'Take a profile photo or capture document scans.',
      NSPhotoLibraryUsageDescription: 'Choose a profile photo or document image.',
      NSFaceIDUsageDescription: 'Protect your personal finance and health records.',
    },
  },
  android: {
    package: 'com.mylifeos.app',
    permissions: [
      'INTERNET',
      'CAMERA',
      'READ_MEDIA_IMAGES',
      'POST_NOTIFICATIONS',
      'USE_BIOMETRIC',
    ],
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-dev-client',
    'expo-notifications',
    'expo-local-authentication',
  ],
  experiments: {
    typedRoutes: true,
  },
});
