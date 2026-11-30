# BIBLEVDAWIT Mobile Container (`apps/mobile`)

Capacitor 8 native wrapper for **Android** (Gradle) and **iOS** (Swift Package Manager — no CocoaPods required), sharing the React 19 + TypeScript + Vite web UI from `apps/web` and pure domain logic from `@biblevdawit/core`.

## Starter Offline Bundle Strategy

Instead of inflating the APK/IPA with the entire 81-book corpus + search index, `scripts/sync-starter-corpus.mjs` builds `apps/mobile/web-bundle/` from `apps/web/dist/` while copying **only the lightweight EOTC starter offline pack**:
- `data/v1/manifest.json` & `data/v1/crosswalks/*`
- `data/v1/books/PSA/*` (Psalms 1–150) & `data/v1/books/PS2/*` (Psalm 151)
- `data/v1/audio/PSA.json` & `data/v1/audio/PS2.json`
- `data/v1/liturgy/wudase.json`, `misbak-366.json`, `companions.json`
- Current Ethiopian month `gitsawe` + `senkessar` JSON chunks
- `audio/begena.mp3`

Remaining 80 books and audio files download on demand via Firebase Hosting (`Cross-Origin-Resource-Policy: cross-origin` on `/data/v1/**`, `/fonts/**`, and `/audio/**`) and persist offline via `@capacitor/filesystem`.

## Local Environment & Build Commands

### 1. Sync Web Assets & Starter Offline Pack
```bash
npm run cap:sync
```
Or inside `apps/mobile`:
```bash
npm run cap:sync
```

### 2. Local Android Build (`~/Library/Android/sdk` + JDK 21)
Gradle Android builds require **JDK 21** (local JBR 21 at `/Users/guest2/Library/Java/JavaVirtualMachines/jbr-21.0.11/Contents/Home`, since JDK 25 is too new for standard AGP Gradle bytecode) and `~/Library/Android/sdk` (`android-34`, `android-36`, `android-36.1`).

```bash
npm run android:debug --workspace=@biblevdawit/mobile
```
`scripts/build-android.mjs` automatically locates JDK 21 + `~/Library/Android/sdk`, writes `android/local.properties`, and executes `./gradlew assembleDebug`.

### 3. iOS Build (Swift Package Manager — Zero CocoaPods)
Initialize iOS with SPM:
```bash
npx cap add ios --packagemanager SPM
```
- **Local macOS:** Full `/Applications/Xcode.app` is currently not installed on this machine (`xcode-select` points to CommandLineTools only). Once Xcode is installed from the App Store (`sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`), open `ios/App/App.xcodeproj` (or `.xcworkspace` if generated) and archive directly—no `pod install` needed.
- **GitHub Actions CI (`macos-latest`):** `.github/workflows/mobile-release.yml` builds unsigned `.xcarchive` artifacts via `xcodebuild` + SPM automatically.

### 4. Firebase Native Config Files
Before releasing signed native builds with Google/Apple Sign-In (`@capacitor-firebase/authentication`), fetch native Firebase configs via CLI:
```bash
npx -y firebase-tools@latest apps:sdkconfig ANDROID <APP_ID> --project <PROJECT_ID> > apps/mobile/android/app/google-services.json
npx -y firebase-tools@latest apps:sdkconfig IOS <APP_ID> --project <PROJECT_ID> > apps/mobile/ios/App/App/GoogleService-Info.plist
```
On iOS, add `GoogleService-Info.plist` and Firebase Apple SDK via Swift Package Manager (`xcode_spm_setup`, never Ruby/`xcodeproj`).
