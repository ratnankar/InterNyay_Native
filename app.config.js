const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || ''
const iosUrlScheme = iosClientId ? iosClientId.split('.').reverse().join('.') : ''

const CAMERA = 'InterNyay uses the camera to scan case QR codes and take photos of documents.'
const PHOTOS = 'InterNyay uses your photos so you can add documents, evidence and profile pictures.'
const MICROPHONE = 'InterNyay uses the microphone so you can speak to the assistant.'
const SPEECH = 'InterNyay turns what you say into text for the assistant.'

module.exports = {
  expo: {
    name: 'InterNyay',
    slug: 'internyay',
    scheme: 'internyay',
    version: '1.0.0',
    orientation: 'default',
    icon: './assets/icon.png',
    userInterfaceStyle: 'automatic',
    backgroundColor: '#f7f1e0',
    ios: {
      supportsTablet: true,
      icon: { light: './assets/icon.png', dark: './assets/icon-dark.png', tinted: './assets/icon-tinted.png' },
      bundleIdentifier: 'com.internyay.app',
      buildNumber: '1',
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
        LSApplicationQueriesSchemes: ['tel', 'mailto', 'whatsapp', 'comgooglemaps'],
      },
    },
    android: {
      package: 'com.internyay.app',
      versionCode: 1,
      softwareKeyboardLayoutMode: 'resize',
      predictiveBackGestureEnabled: false,
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-foreground.png',
        monochromeImage: './assets/adaptive-monochrome.png',
        backgroundColor: '#f7f1e0',
      },
    },
    web: { bundler: 'metro', output: 'single', favicon: './assets/favicon.png' },
    plugins: [
      'expo-router',
      ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 190, resizeMode: 'contain', backgroundColor: '#f7f1e0', dark: { image: './assets/splash-dark.png', backgroundColor: '#0a1628' } }],
      ['expo-secure-store', { faceIDPermission: false }],
      'expo-sqlite',
      ['expo-camera', { cameraPermission: CAMERA, microphonePermission: MICROPHONE }],
      ['expo-image-picker', { photosPermission: PHOTOS, cameraPermission: CAMERA, microphonePermission: MICROPHONE }],
      ['expo-speech-recognition', { microphonePermission: MICROPHONE, speechRecognitionPermission: SPEECH }],
      ['expo-notifications', { icon: './assets/notification.png', color: '#C9A84C', enableRemoteNotifications: false }],
      'expo-background-task',
      './plugins/withWidgetPlaceholder',
      ['react-native-android-widget', {
        widgets: [{
          name: 'Hearings', label: 'InterNyay hearings', description: 'Your next hearings and their courts', previewImage: './assets/widget-preview.png',
          minWidth: '180dp', minHeight: '110dp', targetCellWidth: 4, targetCellHeight: 2, resizeMode: 'horizontal|vertical', updatePeriodMillis: 3600000,
        }],
      }],
      ...(iosUrlScheme ? [['@react-native-google-signin/google-signin', { iosUrlScheme }]] : []),
    ],
    experiments: { reactCompiler: false },
    extra: { eas: { projectId: 'ad107b21-bfb3-43c1-af2c-57aadce9cff7' } },
  },
}
