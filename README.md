# BIBLEVDAWIT

Ethiopian Orthodox Tewahedo Church (EOTC) **81+ Book Bible**, **Mezmure Dawit (Psalms 1–151)**, and **Liturgical Prayer Companion** in **English**, **Amharic**, and **Ge'ez** with 3-tier audio — built as an offline-capable **Web PWA** (`apps/web`) and **Capacitor 8 iOS / Android** native shell (`apps/mobile`).

## Overview

- **Canon & Corpus (`apps/web/public/data/v1/`)**: `89` books, `1,707` chapters, and `44,921` verse rows across `1,875` chunked JSON files supporting **Protestant 66** (`protestant66`), **Narrow 81** (`narrow81`, 85 books), and **Broad 81** (`broad81`, 89 books including Enoch, Jubilees, 1–3 Meqabyan, Sirach, Wisdom, Tobit, Judith, Psalm 151, Josippon, Clement, Didascalia, Kidan, Sinodos, and Book of Mystery).
- **Today in the Church & 366-Day Liturgy**: Gregorian ↔ 13-month Ethiopian calendar converter (`packages/core/src/calendar.ts`), 7-day *Mezmure Dawit* divisions, daily *Wudase Mariam*, *Misbak*, *Seatat*, *Melka'a* (`32` entries), *Gitsawe*, and *Senkessar*.
- **Fast Navigation & Offline Search**:
  - Instant `Command-Jump` (`⌘K` / `Ctrl+K`) across English, Amharic, and Ge'ez references (`Jn 3:16`, `ዮሐ 3 16`, `Dawit 91`, `Henok 14`, `1Meq 1`) + 151-Psalms quick grid.
  - Background Web Worker search across `12` shards (`120,587` entries) with Ethiopic Fidel homophone folding (`ሀ/ሐ/ኀ`, `ሰ/ሠ`, `አ/ዐ`, `ጸ/ፀ`) and `CSS.highlights` / `<mark>` highlighting.
- **Trilingual Parallel Views & Crosswalks**: `3-Col`, `2-Col`, and single-language views with Ge'ez/LXX Psalms crosswalk, Enoch (`42` AM vs `108` GEZ/EN) & Jubilees (`34` AM vs `50` GEZ/EN) structural concordances, and Vellum / Dark themes.
- **3-Tier Audio**: Human recordings (`wordproaudio.net`, `ebible.org`, `archive.org`, EOTC liturgy MP3s, bundled `audio/begena.mp3` & `audio/mezmur/`), AI Read-Aloud (`en` / `am` Web Speech fallback), and honest **Ge'ez Text Only** notices.
- **Firebase Sync & Mobile Shell**: Guest/Email/Google sync for preferences, bookmarks, highlights, notes, and playlists (`firestore.rules` + `firestore.indexes.json`), plus Capacitor 8 Android (Gradle) & iOS (Swift Package Manager) bundling the lightweight EOTC starter offline pack (`PSA`, `PS2`, *Wudase*, *Misbak*, *Seatat*, *Melka'a* index, companions, current Ethiopian month *Gitsawe*/*Senkessar*, `begena.mp3`) with on-demand remote fallback.

## Workspace Layout

| Package / App | Purpose |
| --- | --- |
| `packages/core` | Pure-TS calendar, Ethiopic Fidel/numeral utils, canon registry, crosswalks, audio resolver, reference parser, and Vitest suite (`@biblevdawit/core`). |
| `packages/data-pipeline` | Source ingestion, trilingual corpus & search shard builders, and `verify-corpus.mjs` integrity gate (`@biblevdawit/data-pipeline`). |
| `apps/web` | React 19 + TypeScript + Vite 8 + Tailwind v4 PWA (`@biblevdawit/web`) with IndexedDB offline packs & Web Worker search. |
| `apps/mobile` | Capacitor 8 Android & iOS (SPM) container (`@biblevdawit/mobile`) with native Google/Apple auth bridge, KeepAwake, and Filesystem offline pack storage. |
| `docs/architecture.md` | Full system, UX, security rules, and CI/CD architecture specification. |

## Local Commands

Prerequisites: **Node.js 22+**, **npm 11+**, **JDK 21** + Android SDK (`~/Library/Android/sdk`) for Android Gradle builds, and **Xcode 15+** (macOS, Swift Package Manager — no CocoaPods required) for local iOS archiving.

```bash
npm install                                      # Install monorepo dependencies
npm run dev                                      # Start Vite dev server (http://localhost:5173)
npm run typecheck                                # Typecheck @biblevdawit/core, @biblevdawit/web, @biblevdawit/mobile
npm test                                         # Run Vitest unit tests (@biblevdawit/core)
npm run verify:data                              # Verify apps/web/public/data/v1/ corpus & search shards
npm run build                                    # Build @biblevdawit/core and @biblevdawit/web -> apps/web/dist/
npm run cap:sync                                         # Build + sync starter offline pack into apps/mobile/web-bundle & Capacitor projects
npm run android:debug --workspace=@biblevdawit/mobile    # Build Android debug APK via JDK 21 & Gradle
npm run android:keystore --workspace=@biblevdawit/mobile # Generate gitignored Play upload keystore + SHA fingerprints
npm run android:release --workspace=@biblevdawit/mobile  # Build signed Android App Bundle (.aab) for Play Store
```

> **Release Signing & GitHub Actions Secrets:**
> - **Firebase Auto-Deploy (`.github/workflows/firebase-live.yml` / `firebase-preview.yml`):** Add `FIREBASE_SERVICE_ACCOUNT` and `FIREBASE_PROJECT_ID` (`holygod-a37e3`) in GitHub repository Settings -> Secrets and variables -> Actions.
> - **Android Release Signing:** `apps/mobile/android/app/build.gradle` reads `ANDROID_KEYSTORE_PATH`/`ANDROID_KEYSTORE_PASSWORD`/`ANDROID_KEY_ALIAS`/`ANDROID_KEY_PASSWORD` env vars or gitignored `apps/mobile/android/keystore.properties`. Add `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, and optional `ANDROID_GOOGLE_SERVICES_JSON` in GitHub Secrets for signed release workflows.
> - **iOS Release Signing:** Requires an Apple Developer Program account + distribution certificate & provisioning profile (`IOS_CERTIFICATE_BASE64`, `IOS_CERTIFICATE_PASSWORD`, `IOS_PROVISION_PROFILE_BASE64`, `APPLE_TEAM_ID`, and optional `IOS_GOOGLE_SERVICE_INFO_PLIST` secrets for `.github/workflows/mobile-release.yml`, or Xcode Archive locally on macOS).
> - **JDK Note:** On macOS with multiple JDKs installed, `apps/mobile/scripts/build-android.mjs` automatically selects JDK 21 (Android Gradle Plugin compatibility) and writes `apps/mobile/android/local.properties`.

## GitHub Setup & CI/CD (`tecleet`)

1. Target GitHub repository: `https://github.com/tecleet/Holy` (default branch `main`).
2. Attach the remote and push `main`:
   ```bash
   git remote add origin https://github.com/tecleet/Holy.git
   git push -u origin main
   ```
3. Workflows in `.github/workflows/`:
   - `ci.yml` — runs `npm ci`, `npm run typecheck`, `npm test`, `npm run verify:data`, and `npm run build` on pull requests and pushes to `main`.
   - `firebase-preview.yml` — builds and deploys PR preview channels on pull requests (skips gracefully if secrets are not configured).
   - `firebase-live.yml` — runs full verification/build and deploys Hosting + Firestore rules/indexes on pushes to `main`.
   - `mobile-release.yml` — builds Android release APK/AAB and unsigned iOS `.xcarchive` (SPM) on `v*` tags or manual dispatch.
4. For automated Firebase CI deployments, add these repository secrets in GitHub:
   - `FIREBASE_SERVICE_ACCOUNT` (JSON credentials for Firebase deploy)
   - `FIREBASE_PROJECT_ID` (your Firebase project ID)

## Firebase Bootstrap & Deployment

Active Firebase project: **`holygod-a37e3`**
- Primary short URL: [`https://holy.web.app`](https://holy.web.app)
- Project default URL: [`https://holygod-a37e3.web.app`](https://holygod-a37e3.web.app)

Both Hosting sites are bound to target `app` in `.firebaserc` (`firebase.json` deploys both simultaneously).

All Firebase commands use `npx -y firebase-tools@latest`:

```bash
# 1. Authenticate and attach the project (saved in .firebaserc)
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use holygod-a37e3

# 2. Deploy Hosting, Firestore rules/indexes, and Auth configuration
npm run build
npx -y firebase-tools@latest deploy --only hosting,firestore,auth --project holygod-a37e3
```

### Web Environment Variables

Public Firebase Web SDK values for `holygod-a37e3` are committed in `apps/web/.env.production` for production builds. When Firebase variables are unset in custom builds, the web app falls back cleanly to **local Guest mode** backed by IndexedDB. To override for local dev, copy into `apps/web/.env.local`:

```bash
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=<PROJECT_ID>.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=<PROJECT_ID>
VITE_FIREBASE_STORAGE_BUCKET=<PROJECT_ID>.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
# Optional: override remote origin for native Capacitor on-demand /data/v1/** fallback
VITE_REMOTE_DATA_BASE=https://<PROJECT_ID>.web.app
```

### Native Mobile Firebase Configs & Emulators

For Google/Apple native sign-in (`@capacitor-firebase/authentication`) in signed mobile builds:

```bash
npx -y firebase-tools@latest apps:sdkconfig ANDROID <ANDROID_APP_ID> --project <PROJECT_ID> > apps/mobile/android/app/google-services.json
npx -y firebase-tools@latest apps:sdkconfig IOS <IOS_APP_ID> --project <PROJECT_ID> > apps/mobile/ios/App/App/GoogleService-Info.plist
```

Run local Firebase emulators (Auth `:9099`, Firestore `:8080`, Hosting `:5000`, Emulator UI `:4000`):

```bash
npm run build && npx -y firebase-tools@latest emulators:start
```
