# InterNyay mobile app

React Native app (Expo SDK 58) for the InterNyay backend. One code base for Android phones, Android tablets, iPhone and iPad.

## Run

    npm install
    npx expo run:android
    npx expo run:ios

The app uses native modules (Google sign-in, voice input, widget), so it does not run in Expo Go.

## Settings

Copy `.env.example` to `.env`.

| Name | Meaning |
| --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | Backend address, ending in `/api` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | The same Google client ID the website and backend use |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | iOS client ID from the same Google project |

To use a backend on your computer from an Android emulator, set the address to `http://10.0.2.2:8080/api`.

## Google sign-in

In the same Google Cloud project, create:

1. An Android client with package `com.internyay.app` and the SHA-1 of the signing key.
2. An iOS client with bundle ID `com.internyay.app`. Put its ID in `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` and rebuild.

Without the client ID, the Google button is hidden and email sign-in still works.

## Build files for the stores

    npm install -g eas-cli
    eas build -p android --profile preview
    eas build -p android --profile production
    eas build -p ios --profile production

`preview` gives an APK that installs directly on a phone. `production` gives the Play Store and App Store files.

## Folders

| Folder | Contents |
| --- | --- |
| `src/app` | Screens and routes |
| `src/features` | Each feature: cases, clients, documents, dashboard, eCourts, assistant, admin and others |
| `src/context`, `src/services`, `src/utils`, `src/constants`, `src/hooks` | Logic taken from the web app |
| `src/ui` | Shared components and theme |
| `src/shell` | Navigation, drawer and top bar |
| `src/platform` | Phone features: storage, files, camera, printing, reminders, widget |
| `pdf-viewer` | Source of `assets/pdf-viewer.html`; rebuild with `npm install && npm run build` |
