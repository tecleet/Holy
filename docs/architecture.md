# BIBLEVDAWIT — System & UX Architecture

**Date:** 2026-11-27  
**Workspace:** `/Users/guest2/Desktop/BIBLEVDAWIT`  
**Target GitHub Account:** `tecleet` (`https://github.com/tecleet`)  
**Target Backend & Hosting:** Google Firebase (Hosting CDN, Authentication, Cloud Firestore, Cloud Storage for open audio)  
**Companion Data Research:** [sources-manifest.json](../research/sources-manifest.json) | [sources-report.md](../research/sources-report.md)

---

## 1. Executive Summary & Ground-Truth Constraints

**BIBLEVDAWIT** is a unified **Web App (PWA)** and **Native Mobile App (iOS & Android)** for reading, searching, and listening to the full **Ethiopian Orthodox Tewahedo Church (EOTC)** canon—the **81+ book Bible**, **Mezmure Dawit** (Psalms 1–150 + Psalm 151 + 366-day *Misbak*), and **Liturgical & Prayer Books** (*Weddase Maryam*, *Anqetse Berhan*, *Senkessar*, *Gitsawe*, *Seatat*, *Melka'a*, plus PDF/audio companions for *Qiddase*, *Gebre Hemamat*, *Arganon*, and *Haymanote Abew*)—in **English**, **Amharic (አማርኛ)**, and **Ge'ez (ግዕዝ)** with **honest, tiered Audio**.

### 1.1 Verified GitHub & Local Environment Baseline

| Dimension | Verified State | Architectural Implication |
|---|---|---|
| **Existing `tecleet` Repos** | Checked `api.github.com/users/tecleet/repos` (16 public repos):<br>• `tecleet/wudase-mariam` — HTML/CSS/JS, `prayers.json` (`{ge, am, en}` keys for Daily, Mon–Sun *Wudase Mariam*, *Anqetse Berhan*, *Yiwedsewa Melaekt*, *Melka Mariam/Eyesus*), `begena.mp3`, `theme-vellum`, rubric red-letter toggle, `Noto Sans Ethiopic` + `Cinzel` + `Inter`, auto-scroll, wake lock, Ge'ez/Arabic numeral toggle.<br>• `tecleet/wudasemariam` — `mezmur/*.mp3` + *Wedase Mariam* text/PDF.<br>• `tecleet/tecleet.github.io` — **TypeScript 7 + React 19 + Vite 8 + Tailwind CSS v4 + `lucide-react` + `.github/workflows/`**. | Reuse `tecleet`'s proven TypeScript + React + Vite + Tailwind v4 stack and migrate `tecleet/wudase-mariam`'s beloved EOTC UX conventions (vellum theme, rubric highlights, Ge'ez numerals, *begena* ambient toggle) into a modular multi-platform architecture. |
| **Local macOS Tooling** | **Installed:** `node` v24.13.0, `npm` 11.6.2, `npx`, `git` (`user.name=tecleet`, `init.defaultbranch=main`), `python3` 3.9.6, OpenJDK `25.0.1`, Android SDK at `~/Library/Android/sdk` (`android-34`, `android-36`, `android-36.1`, `build-tools`, `platform-tools`, `emulator`, `ndk`), `npx -y firebase-tools@latest` v15.37.0 (not logged in).<br>**Missing:** `flutter`, `dart`, `gh`, `pod` (CocoaPods), `adb` on default `PATH`, and full `/Applications/Xcode.app` (`xcodebuild` points to CommandLineTools only). | **Android** APKs/AABs can build locally via Gradle + `~/Library/Android/sdk`. **iOS** builds must run in **GitHub Actions (`macos-latest`)** using **Swift Package Manager (SPM)** (no CocoaPods required) or locally after installing Xcode from the Mac App Store. No Flutter/Dart stack should be chosen. |
| **Data Reality (`research/`)** | No single repo has all 81 books in all 3 languages + audio (`biniama` lacks 54/66 books' Ge'ez and Gen 1 & 7; `dawitbaslyos` Bible is Amharic-only; `EOTCOpenSource` releases 404). Open data splits into **PD/CC0/Apache-2.0** (English PD Bible/DC + `natinael96/sinq` liturgy + `tecleet/wudase-mariam`) and **Non-Commercial / Unlicensed** (`cpradmin` Ge'ez `CC BY-NC-SA 4.0`, `henaorth16` Amharic 83 books, `Keflemariam` Psalms, `Wordproject` 66-book AM/EN MP3s). | Architecture uses a **build-time data normalization pipeline** producing chunked static JSON with explicit **license profiles** (`full-nc` default free/ad-free vs `pd-apache-only`), canonical IDs, merged-verse alignment, Psalm/Enoch/Jubilees crosswalks, and honest 3-tier audio metadata. |

---

## 2. Monorepo & Cross-Platform Strategy (Capacitor vs. Expo/React Native)

### 2.1 Tradeoff Comparison

| Criterion | **Vite + React PWA + Capacitor (with SPM)** | **Expo / React Native (+ React Native Web)** |
|---|---|---|
| **Code & UI Reuse** | **~98% shared.** Identical React + TypeScript + CSS rendering engine across Web, iOS (`WKWebView`), and Android (`WebView`). Parallel 3-column reading, inline red-letter rubrics, Ge'ez numeral formatting, CSS Custom Highlight API, and `Noto Sans Ethiopic` layout render once and work everywhere. | **~65–75% shared.** Text rendering, scroll virtualization, rich-text rubrics, multi-column split panes, dialogs, and audio players require diverging RN `<Text>`/`FlashList` vs Web DOM/CSS implementations or brittle `react-native-web` abstractions. |
| **Web Performance & Hosting** | Native Web platform output (`vite build`) deploys straight to **Firebase Hosting** CDN with zero hydration overhead, instant Service Worker offline cache, small bundle size, and full modern CSS (`@container`, `content-visibility: auto`, `<dialog>`, `popover`). | `react-native-web` adds runtime shim weight and breaks modern CSS platform primitives (`content-visibility`, `CSS.highlights`, native `<dialog>`, CSS Scroll-Driven Animations). |
| **Local Tooling Fit** | **Immediate local Web + Android readiness** (`node` 24, Java 25, `~/Library/Android/sdk`). Modern **Capacitor uses Swift Package Manager (SPM)** for iOS plugins, avoiding the missing `pod` (CocoaPods) binary completely. | Expo prebuild iOS relies heavily on CocoaPods (`pod install`) which is missing locally; local native debugging requires full Xcode + CocoaPods or paid/throttled EAS cloud builds. |
| **Native Capabilities** | Full native bridge via Capacitor plugins: native Google/Apple Auth (`@capacitor-firebase/authentication`), offline audio/data filesystem (`@capacitor/filesystem`), keep-awake (`@capacitor-community/keep-awake`), background audio & OS lock-screen controls (Media Session + native foreground media plugin). | Strong native media modules, but at the cost of maintaining RN native dependencies + Metro bundler + web parity divergences. |
| **Alignment with `tecleet`** | Matches `tecleet/tecleet.github.io` (React 19 + TS + Vite + Tailwind v4) and `tecleet/wudase-mariam` (web-native Ethiopic styling). | Requires adopting React Native / Metro / EAS ecosystem that `tecleet` has not used in existing repos. |

### 2.2 Concrete Recommendation

**Adopt a TypeScript npm-workspaces monorepo powered by React 19 + Vite + Tailwind CSS v4 (`apps/web`) wrapped with Capacitor (`apps/mobile`, SPM-based iOS + Gradle Android), backed by pure-TS shared domain packages (`packages/core`, `packages/data-pipeline`).**

```text
biblevdawit/
├── package.json                  # npm workspaces root + scripts (dev, build, verify:data, sync:mobile)
├── firebase.json                 # Firebase Hosting, Auth providers, Firestore rules & indexes
├── firestore.rules               # Strict owner-isolated rules with field validators
├── firestore.indexes.json        # Composite indexes + large-body exemptions
├── .github/workflows/
│   ├── ci.yml                    # Typecheck, unit tests, corpus integrity & accessibility checks
│   ├── firebase-preview.yml      # PR preview channels on Firebase Hosting
│   ├── firebase-live.yml         # Deploy Hosting + Firestore rules/indexes on push to main
│   └── mobile-release.yml        # Android APK/AAB (ubuntu) & iOS IPA/Archive (macos-latest + SPM)
├── packages/
│   ├── core/                     # Pure TS: Ethiopian calendar, canonical registry, Dawit/Enoch crosswalks,
│   │                             #   Ethiopic Fidel normalizer, search worker client, AudioEngine, sync types
│   └── data-pipeline/            # Node/Python build-time ingestion, validation, chunking & optional TTS script
├── apps/
│   ├── web/                      # Vite + React 19 + PWA (Service Worker, IndexedDB, Web Worker search)
│   │   ├── public/data/v1/       # Generated chunked Bible, Dawit, Liturgy JSON & search shards (gitignored or LFS/release artifact)
│   │   ├── public/fonts/         # Subsetted/self-hosted Noto Sans Ethiopic + Latin WOFF2
│   │   └── src/
│   └── mobile/                   # Capacitor 7+ container (bundles apps/web/dist for 100% offline first launch)
│       ├── capacitor.config.ts
│       ├── android/              # Gradle project targeting ~/Library/Android/sdk (API 34–36)
│       └── ios/                  # Swift Package Manager (SPM) Xcode project (built on macos-latest CI or local Xcode)
├── docs/                         # Architecture & operational docs
└── research/                     # Verified source manifest & audit report
```

#### Critical Mobile Integration Rules (Capacitor + Firebase)
1. **Bundled Starter Offline Corpus:** Copy essential light text chunks (`manifest.json`, `mezmure-dawit` 150+1 psalms, `liturgy/wudase.json`, `liturgy/misbak-366.json`, and current-month `gitsawe` + `senkessar`) into `apps/mobile`'s bundled web assets so the native app works **instantaneously offline on first install**; download remaining 80 Bible books & audio packs on demand into `@capacitor/filesystem` / IndexedDB.
2. **Auth Inside WebViews:** Never rely on `signInWithPopup` inside Capacitor WebViews (blocked by Google OAuth User-Agent rules and Safari ITP). Use `@capacitor-firebase/authentication` for native Google / Apple Sign-In on iOS & Android and exchange the native credential into the Firebase JS SDK (`signInWithCredential`), while Web uses standard `signInWithPopup` (see `firebase-auth-basics`).
3. **iOS & Android Tooling Notes:** Use Capacitor's **Swift Package Manager** setup (avoiding `pod`), and set Android Gradle properties to use OpenJDK 25 / compatible AGP JDK toolchain and `~/Library/Android/sdk`. Note that per `xcode_project_setup`, any programmatic `.pbxproj` updates for Firebase iOS plist/SPM should use Swift Package Manager tooling rather than Ruby/CocoaPods.

---

## 3. Fast Navigation & Simple, Smart User Scenarios

Design philosophy: **Content First, Zero Clutter, Two-Tap Max to Any Verse or Daily Prayer.**  
Guided directly by `modern-web-guidance` (`content-first-noise-reduction`, `dialog`, `navigation-drawer`, `navbar`, `toolbar`, `form-factor-adaptation`, `responsive-design`).

### 3.1 Information Architecture & Adaptive Shell

- **Persistent Top Bar (`<= 12%` viewport height, single row):**
  - Left: Drawer trigger (`Menu` / Books & Liturgy tree) + current location pill (e.g., `Psalms 91 · መዝ ፺፩` — tapping opens the **Instant Command-Jump** modal).
  - Right: 1-tap **Language Mode** switcher (`EN` | `አማ` | `ግዕዝ` | `Parallel`) + **Quick Search** (`⌘K` / `/`) + **More/Settings** popover (`popover="auto"`).
  - Auto-hides smoothly on downward scroll to maximize reading space and returns immediately on scroll-up or `:focus-within`, implemented via CSS `@container scroll-state((scrolled: bottom) and (scrollable: top))` with a passive `scroll` listener fallback for Firefox/Safari (per `content-first-noise-reduction`).
- **Desktop vs. Mobile Navigation:**
  - Single semantic `<nav>` inside `<header>` driven by a `ResizeObserver` comparing `scrollWidth <= clientWidth` rather than brittle hardcoded breakpoints (per `navbar`), plus an off-canvas **Books & Canon Drawer** built with native `<dialog>` + CSS horizontal `scroll-snap-type: x mandatory` + `IntersectionObserver` state sync for native-feeling swipe-to-dismiss on touch devices (per `navigation-drawer`).
- **Bottom Mini Audio Player + Safe Areas:**
  - Compact single-row sticky bar when audio is active; uses `padding-bottom: max(0.75rem, env(safe-area-inset-bottom, 0px))` and sets `scroll-padding-bottom` on the reading scroller so focused verses are never obscured behind the player (per `form-factor-adaptation`, WCAG 2.4.11).

### 3.2 Five Core Smart User Scenarios

#### Scenario A: Instant Command-Jump (`⌘K` / Tap Location Pill) & 7-Day Dawit Picker
- **UI Primitive:** Native modal `<dialog id="jump-dialog" closedby="any" aria-labelledby="jump-title">` opened via `showModal()` (or `command="show-modal"` with conditional `invokers-polyfill` check on `'commandForElement' in HTMLButtonElement.prototype`), paired with `overscroll-behavior: contain` on **both** `dialog:modal` and `dialog::backdrop` (`overflow: hidden`) and pointer-coordinate outside-click fallback for Safari (`!('closedBy' in HTMLDialogElement.prototype)`) per `dialog` and `declarative-dialog-popover-control`.
- **Smart Parser:** Accepts mixed-script, fuzzy, abbreviated, or full queries in < 5 ms:
  - Bible refs: `Jn 3:16`, `ዮሐ 3 16`, `Gen 1`, `ዘፍ 1`, `Henok 14`, `ሄኖክ 1`, `Kufale 2`, `1Meq 1`, `Tob 5`.
  - Dawit shortcuts: `Ps 23`, `Dawit 91`, `ዳዊት 119`, `መዝ 50`.
  - Liturgy shortcuts: `Weddase Tue`, `ውዳሴ ማክሰኞ`, `Senkessar Meskerem 1`, `Seatat`, `Misbak`.
- **One-Tap *Mezmure Dawit* 1–151 Visual Grid:** Inside the jump dialog's *Dawit* tab, a 15×10 + 151 matrix grouped by the **7 Traditional EOTC Daily Dawit Divisions** (Mon 1–30, Tue 31–60, Wed 61–80, Thu 81–105, Fri 106–120, Sat 121–135, Sun 136–150 + Ps 151) with today's weekday section highlighted automatically.

#### Scenario B: "Today in the Church" Smart Dashboard & Continue Reading
- **Zero-Network Ethiopian Calendar Engine (`packages/core/calendar.ts`):** Converts device local date to the 13-month **Ethiopian Calendar** (`Meskerem`–`Pagumen`, handling leap year *Pagumen 6*) and current weekday (*Zesenuy* through *Zesenbet*).
- **Today's Worship Card (1-Tap Launch Row):**
  1. **Today's *Weddase Maryam*** (automatically opens Monday–Sunday praise in trilingual view + optional *begena.mp3* / Zema audio).
  2. **Today's *Dawit* Portion** (today's weekday Psalm range + "Continue from Ps X:Y").
  3. **Today's *Misbak* & *Gitsawe*** (from `Keflemariam/misbak_daily_canonical.json` 366-day Ge'ez Misbak + `natinael96/sinq` 366-day Amharic Gitsawe lectionary + direct link to today's Misbak MP3 on `ethiopianorthodox.org`).
  4. **Today's *Senkessar*** (from `natinael96/sinq` 366-day bilingual Ge'ez + Amharic Synaxarium, with optional Budge English EPUB link/extract where mapped).
- **Continue Reading Strip:** Persistent top card showing last-read book/chapter/verse AND last-paused audio position (synced offline-first in IndexedDB and across devices via Firestore).

#### Scenario C: 1-Tap Trilingual Switcher & Aligned Parallel / Interlinear Reader
- **Toolbar Controls (`role="toolbar"`, `focusgroup="toolbar wrap"` with roving-tabindex fallback per `toolbar`):**
  - Single-language pills (`EN`, `አማ`, `ግዕዝ`) for ultra-clean distraction-free reading.
  - Multi-language modes adapting automatically via CSS `@container` queries (`responsive-design`):
    - **Parallel 2-Column** (any two languages, e.g., Ge'ez + Amharic or Ge'ez + English).
    - **Trilingual 3-Column** on wide containers (`inline-size > 58rem`).
    - **Interlinear Verse Stack** (`Ge'ez → Amharic → English` inside each verse card) on narrow mobile screens (`inline-size <= 58rem`) so lines stay within readable `45ch–65ch` measure without horizontal scrolling (WCAG 1.4.10).
- **Truthful Alignment & Edge-Case UX (Directly Reflecting Verified Data Caveats):**
  1. **Merged Verses (`verse_spans`):** Amharic texts often merge verses (e.g., `Gen 7:2-3`). Each aligned row renders a single `verse_key` (e.g., `2-3`) combining English `v2 + v3` and Ge'ez `v2 + v3` beside Amharic `2-3` so subsequent verses (`4+`) stay strictly synchronized.
  2. **Dawit Chapter Numbering Toggle:** Canonical **1–150 (+151)** is the primary key (matching 100% of English & Amharic audio files), while an optional toggle shows traditional **Ge'ez/LXX numbering badges** (`Ps 9+10 → ፱`, `23+24`, `114+115 → ፻፲፫`, `126+127`, `147` split) using `Keflemariam`'s verified crosswalk.
  3. **Enoch & Jubilees Structural Divergence Banner:** Because Amharic *1 Enoch* (`42` ch) and *Kufale/Jubilees* (`34` ch) have different chapter divisions from Ge'ez/R.H. Charles (`108` ch / `50` ch), switching languages inside these two books displays an inline non-blocking section concordance banner rather than misaligning chapter 12 to chapter 12.
  4. **Honest Partial-Language Badges:** Books/liturgies that lack one open digitized language (e.g., *Seatat* / *Gitsawe* / *32 Melka'a* lacking full English body; *Qiddase* / *Arganon* / *Haymanote Abew* existing only as unstructured EOTC PDFs) display clear availability badges and open the verified bilingual view or EOTC PDF companion—never broken or empty columns.
  5. **Corrected EOTC Titles:** Ingestion explicitly fixes `henaorth16/80-weahadu` files `24–26` from mislabeled *"1–3 Maccabees"* to **"1–3 Meqabyan"** (verified Ethiopian books opening with Ṣiruṣaydan).

#### Scenario D: Instant Offline-Indexed Trilingual Search (Web Worker + Ethiopic Normalization)
- **Non-Blocking Execution:** Indexing & querying run inside a dedicated **Web Worker** (respecting the `performance` guide's `> 250ms` rule; UI previews yield via `scheduler.yield()` with `setTimeout(0)` fallback) so typing in the search bar maintains 60fps / low INP.
- **Ethiopic Fidel Homophone Folding:** Both index builder and query parser fold classical Amharic/Ge'ez sound-equivalent letters (`ሀ/ሐ/ኀ` → `ሀ`, `ሠ/ሰ` → `ሰ`, `አ/ዐ` → `አ`, `ጸ/ፀ` → `ፀ`, plus optional vowel-order normalization) so searches succeed regardless of spelling variations across `henaorth16`, `sinq`, `cpradmin`, and `Keflemariam`.
- **Zero-DOM-Churn Highlighting:** Transient search-hit highlighting inside the open chapter uses the **CSS Custom Highlight API (`CSS.highlights` + `::highlight(search-match)`)** walking text nodes via `TreeWalker` (never `innerHTML`), with `<mark>` fallback when `!CSS.highlights` (`highlight-text-ranges`), while user-saved persistent highlights use semantic `<mark>` markup.

#### Scenario E: Sticky Mini Audio Player & Continuous Worship Mode
- **Controls:** Play/Pause, chapter step (`Prev`/`Next`), skip (`-15s`/`+15s`), speed (`0.75x`, `1x`, `1.25x`, `1.5x`), Sleep Timer (`15m`, `30m`, `End of Chapter`, `End of Today's Dawit`), **Continuous Auto-Advance**, and **Begena Ambient Layer** (`tecleet/wudase-mariam/begena.mp3` independent volume slider).
- **Audio Language Independence:** Users can read Ge'ez + English text while listening to Amharic audio—essential because 0 native Ge'ez Bible recordings exist.
- **Native Lock-Screen Integration:** Registers `navigator.mediaSession.metadata` + action handlers (`play`, `pause`, `previoustrack`, `nexttrack`, `seekbackward`, `seekforward`) on Web and bridges background playback in Capacitor.

---

## 4. Typography, Themes, Accessibility & Modern Web Standards

All client UI rules follow `modern-web-guidance` directly:
- **Ethiopic + Latin Mixed Typography (`typography`, `visually-stable-mixed-fonts`, `respect-os-text-scale`):**
  - Include `<meta name="text-scale" content="scale" />` in `<head>` and **never** hardcode root `font-size` on `html` or `:root` so OS Dynamic Type / text scaling works natively.
  - Use `rem` for font sizes, unitless `line-height` (`1.65` for Ethiopic script legibility, `1.55` for Latin), `max-inline-size: 62ch` per column, and `clamp()` with font-relative bounds (`max <= 2.5 * min`) for headings.
  - Self-host subsetted WOFF2 fonts (`Noto Sans Ethiopic`, `Abyssinica SIL`, `Inter`, `Source Serif 4`) preloaded with `<link rel="preload" as="font" type="font/woff2" crossorigin>` (no `fetchpriority="high"` on fonts per `performance` guide).
  - Normalize x-height across mixed Ge'ez/Amharic/English verse blocks with `font-size-adjust: from-font` and `@supports not (font-size-adjust: from-font)` fallback rules.
- **Themes & Dark Mode (`dark-mode`, `dark-mode-toggle`, `color`):**
  - Default to system preference via `<meta name="color-scheme" content="light dark">` + `:root { color-scheme: light dark; }` mapped via `:root:has(> head > meta[name="color-scheme"][content="dark|light"])`.
  - Include a tiny inline non-module `<script>` right after `<meta name="color-scheme">` reading `localStorage` (`try/catch`) to eliminate initial theme FOUC (its exact `sha256-...` digest is allowlisted in `firebase.json`'s `Content-Security-Policy` `script-src`).
  - Expose the 3-state selector (**System (Currently light/dark)** | **Light / Vellum** | **Dark**) inside the Settings popover/dialog (not cluttering the main header).
  - Ensure `>= 4.5:1` text contrast and `>= 3:1` non-text UI contrast (including traditional EOTC rubric red `#B91C1C` on light/vellum and `#FCA5A5` on dark), full `@media (forced-colors: active)` support using system color keywords, and `color-mix(in oklab, ...)` (avoiding `in oklch` with neutrals).
- **Accessibility & Rendering Performance (`accessibility`, `defer-rendering-heavy-content`, `form-factor-adaptation`):**
  - Always tag text containers with exact BCP-47 `lang="en"`, `lang="am"`, or `lang="gez"` (WCAG 3.1.2).
  - Minimum `44×44` CSS px touch targets under `@media (pointer: coarse)` (`24×24` desktop minimum), `:focus-visible` outlines with `outline-offset`, and `prefers-reduced-motion` guards on all transitions.
  - Apply `content-visibility: auto` + `contain-intrinsic-block-size: auto 4.5rem` ONLY to below-the-fold verse blocks in long chapters (e.g., Psalm 119's 176 verses), never on above-the-fold containers.
  - Use a single centralized `aria-live="polite"` status region for copy/bookmark/offline download confirmations and `aria-live="assertive"` only for critical errors; never inject raw HTML strings (`textContent` / React JSX escaping only).

---

## 5. Data Architecture, Offline Cache & Firebase Hosting CDN

### 5.1 Licensing Gate & Build-Time Ingestion Pipeline (`packages/data-pipeline`)

Never ship monolithic 8–12 MB JSON bundles (`dawitbaslyos` / `henaorth16`) or scrape third-party GitHub repos at runtime. A deterministic build script ingests, normalizes, aligns, validates, and shards all sources into `/apps/web/public/data/v1/`:

| Canon / Domain | English Source | Amharic Source | Ge'ez Source | License Profile |
|---|---|---|---|---|
| **66 Protocanonical** | HelloAO `BSB` + eBible `eng-webbe` (PD) | `henaorth16/80-weahadu` (cross-checked vs HelloAO `amh_amh` & `sinq` `am-1980`) | `cpradmin/ethiopian-bible` (`CC BY-NC-SA 4.0`) + `Tau` spot-check | EN: `PD`<br>AM/GE: `NC / Free Attribution` |
| **Shared LXX Deuterocanon (10)** | eBible `eng-webbe` (PD: Tob, Jdt, ESG, DAG, Wis, Sir, Bar+LJE, Man, PS2) | `henaorth16` (9/10) + `dawitbaslyos` (Ps 151) | `cpradmin` (8/10: Tob, Jdt, Wis, Sir, Esth 13ch, Dan 14ch, Ps 151) | EN: `PD`<br>AM/GE: `NC / Free Attribution` |
| **Ethiopic Unique OT (9)** | `IA CC0` (1–3 Meqabyan), Wikisource PD (1 Enoch), Pseudepigrapha PD (Jubilees), `eng-webbe` PD (1–2 Esdras), `cpradmin` NC (4 Baruch) | `henaorth16` (all 9, fixing `24–26` English labels to *1–3 Meqabyan*) | `cpradmin` (7/9: Jub, 1En, 1–3Meq, 4Bar, ApEz) | EN (excl. 4Bar): `PD/CC0`<br>AM/GE/4Bar: `NC` |
| **Broader NT / Church Order** | ECW / NewAdvent PD (1 Clement, Didascalia) | `henaorth16` (1 Clement, Didascalia) | `cpradmin` (Sinod, Clem, TestLd) + `Tau` (Didascalia, Tezaz) | EN: `PD`<br>AM/GE: `NC` |
| **Mezmure Dawit (150 + 151 + Misbak)** | `Keflemariam` + HelloAO `BSB` + `eng-webbe` PS2 | `Keflemariam` + `henaorth16` + `dawitbaslyos` (Ps 151) | `Keflemariam` (150 + 366 Misbak) + `cpradmin` (Ps 151) | `PD` (BSB/WEBBE) + `NC/Attribution` |
| **Weddase Maryam, Senkessar, Gitsawe, Seatat, Melka'a** | `tecleet/wudase-mariam` (Mon–Sun) + IA Budge Synaxarium (opt.) | `tecleet/wudase-mariam` + `natinael96/sinq` (`Apache-2.0`) | `tecleet/wudase-mariam` + `natinael96/sinq` (`Apache-2.0`) | `Apache-2.0` + First-Party (`tecleet`) |
| **Qiddase, Gebre Hemamat, Arganon, Haymanote Abew** | External PDF / EOTC links | EOTC PDF companions | EOTC PDF companions + real MP3 chants | Reference links / non-redistributed EOTC portal |

- **Build Profile Switch (`--profile=full-nc|pd-apache-only`):** Default `full-nc` builds the complete free, ad-free, non-commercial EOTC app with full attribution; `--profile=pd-apache-only` automatically filters out `CC BY-NC-SA` / UBS-restricted sources if a commercial distribution build is ever required.
- **Automated Corpus Verification (`verify-corpus`):** Fails CI if any JSON contains U+FFFD (`\uFFFD`), empty chapter arrays in expected books, Genesis missing Chapters 1 or 7, or mislabeled `Maccabees` for `1-3Meq`.

### 5.2 Chunked Static JSON Schema

```text
/data/v1/
├── manifest.json                   # ~18 KB gz: canon lists (narrow-81, broad-81, 66), book metadata,
│                                   #   lang flags {en, am, gez}, audio tiers, divergence flags
├── crosswalks/
│   ├── psalms.json                 # Canonical 1..151 <-> Ge'ez/LXX <-> yonatannnn M4A timestamps
│   └── enoch-jubilees.json         # Section concordance between EOTC Amharic (42/34 ch) & Ge'ez/EN (108/50 ch)
├── books/{canonId}/{chapter}.json  # ~4–25 KB/ch (or single bundle per small book < 80 KB):
│                                   #   { canonId, chapter, verses: [{ key, order, merged?: number[], en?, am?, gez?, translit? }] }
├── liturgy/
│   ├── wudase.json                 # Daily, Mon–Sun, Anqetse Berhan, Yiwedsewa Melaekt, Melka Mariam/Eyesus
│   ├── misbak-366.json             # 366-day Ge'ez Misbak + EOTC MP3 reference URLs
│   ├── gitsawe/{month}.json        # 13 Ethiopian months
│   ├── senkessar/{month}.json      # 13 Ethiopian months (Ge'ez + Amharic)
│   ├── seatat.json                 # Seatat + 8 Canonical Hours
│   └── melkaa/{id}.json            # 32 Melka'a prayers
└── search/
    ├── index-{lang}-{shard}.json   # Normalized inverted index shards for Web Worker search
```

### 5.3 Offline Caching Architecture (Service Worker + IndexedDB)

- **Service Worker (Workbox):**
  - `navigate` (HTML): **`NetworkFirst`** with offline app-shell fallback.
  - Static hashed assets (`/assets/**`, `/fonts/**`) & immutable `/data/v1/books/**`: **`CacheFirst`** with `CacheableResponsePlugin({ statuses: [200] })` and `ExpirationPlugin` quota caps.
  - `/data/v1/manifest.json`: **`StaleWhileRevalidate`** (or `NetworkFirst`) so corpus revisions roll out cleanly by bumping `v1` -> `v2` or content hashes.
  - Never send `Cache-Control: no-store` on public/app-shell pages so browser **bfcache** stays intact (per `performance`).
- **IndexedDB (`idb`) + Offline Pack Manager:**
  - Stores user-downloaded **Offline Packs** (*"Mezmure Dawit Text + Audio"*, *"Daily Prayers & Liturgy"*, *"Full 81-Book Text (~15 MB)"*) plus cached search index shards and local reading state so zero-network usage works smoothly even before signing in.

### 5.4 Firebase Hosting Configuration (`firebase.json`)

Following `firebase-hosting-basics` and `security`:
- `"public": "apps/web/dist"`, `"cleanUrls": true`, `"trailingSlash": false`
- SPA rewrite `"source": "**"` → `"/index.html"` (static files in `/data/v1/**` and `/assets/**` are served directly before rewrite).
- **Caching & Cross-Origin Headers:**
  - `/assets/**`, `/fonts/**`, `/data/v1/books/**`, `/data/v1/liturgy/**`: `Cache-Control: public, max-age=31536000, immutable`
  - `/index.html`, `/sw.js`, `/data/v1/manifest.json`: `Cache-Control: no-cache, max-age=0, must-revalidate`
  - **CORP & CORS Split for Capacitor Compatibility (`security` §3.5):** Apply `Cross-Origin-Resource-Policy: same-origin` on HTML/app-shell routes (`/` and `/index.html`), and explicitly override `/data/v1/**`, `/fonts/**`, and public CDN audio paths with `Cross-Origin-Resource-Policy: cross-origin` and `Access-Control-Allow-Origin: *` (no credentials) so Capacitor WebViews (`https://localhost` on Android, `capacitor://localhost` on iOS) can fetch on-demand offline packs and fonts without CORP blocking.
- **Security Headers & Staged CSP (`security` §2.2, §3.2–3.4):**
  - Global headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` (preserves Firebase Google/Apple OAuth popups while isolating `window.opener`), `Permissions-Policy: camera=(), geolocation=(), microphone=()`, and `Strict-Transport-Security` (incrementally ramped from `max-age=300` to `31536000; includeSubDomains; preload`).
  - **CSP (`Content-Security-Policy` + `Reporting-Endpoints`):** Compute and pin the exact `sha256-...` hash of the inline FOUC-prevention `<script>` alongside Vite's module script hashes / `'strict-dynamic' 'report-sample'`, `object-src 'none'`, `base-uri 'none'`, and `frame-ancestors 'none'`. Stage `require-trusted-types-for 'script'` first via **`Content-Security-Policy-Report-Only`** with `Reporting-Endpoints` + `report-to` before enforcing Trusted Types across Vite/Firebase SDK chunks.

---

## 6. Audio Architecture (Honest 3-Tier Playback + Transcode + Offline)

### 6.1 Audio Coverage & Source Routing

`AudioEngine` resolves `{ canonId, chapter, lang }` to a deterministic source descriptor—never guessing or faking missing languages:

| Tier | Badge in UI | Covered Corpus (Verified) | Delivery & Caching Strategy |
|---|---|---|---|
| **Tier 1: Real Human Recording** | `Human Recording` | • **English (81 books + Enoch/Jubilees):** `eBible eng-webbe/mp3/` (**1,402 PD MP3s across 81 books** = 66 protocanonical + 15 Deuterocanonical incl. **`eng-webbe_056_Psalm151.mp3`**), LibriVox `Jubilees` (50 PD MP3s), IA `1 Enoch` (24 MP3s).<br>• **Amharic (66 books):** `Wordproject` (`audio/17/{unpaddedBookId}/{ch}.mp3`, 1,189 chapters incl. 150 Psalms) + optional `yonatannnn` R2 M4A (141.5 MB byte-range timestamped single file for offline Dawit download).<br>• **Ge'ez / EOTC Chants:** `ethiopianorthodox.org` (`annualmisbak.html`: **771 `.mp3` + 122 `.wma`** [+ 24 `.pdf`]; `liturgy.html`: **43 `.mp3`** [+ 1 `.pdf`]; `passionfriday.html`: **19 `.mp3` + 2 `.wma`** [+ 6 `.pdf`]; Seatat MP3/WMA; Weddase Maryam Zema predominantly `.wma`) + `tecleet` `begena.mp3` & `mezmur/*.mp3`. | Mirror **Public Domain** MP3s (`eng-webbe`, LibriVox) and **transcoded open/cleared chants** to Firebase Storage / CDN with `Access-Control-Allow-Origin: *`, `Cross-Origin-Resource-Policy: cross-origin`, and `Accept-Ranges: bytes` so Safari/iOS, Capacitor WebViews, `CacheStorage`, and offline downloads work without CORS opaque-response failures. Legacy **`.wma`** files (including **122 Misbak `.wma`**, **Weddase Maryam Zema `.wma`**, **2 Passion Friday `.wma`**, and Evening Prayer/Seatat `.wma`) are **never served raw**; pre-transcode via `ffmpeg` to AAC/MP3 (`.m4a`/`.mp3`) if cleared for re-hosting, or link externally if not. |
| **Tier 2: Pre-Generated Neural TTS** | `AI Read-Aloud` | • **Amharic Gaps:** 15–17 Deuterocanonical/Ethiopic books (plus Psalm 151), *Senkessar* Amharic, *Seatat* Amharic.<br>• **English Gaps:** *1–3 Meqabyan* and *4 Baruch* (note: *Psalm 151* is already covered in Tier 1 via `eng-webbe_056_Psalm151.mp3`). | Pre-synthesize static chapter MP3s at build/publish time via **Azure AI Speech (`am-ET-MekdesNeural` / `am-ET-AmehaNeural`, `en-US`)** or **Google Cloud TTS** (never live undocumented client scraping!) and serve from CDN with a visible `AI Read-Aloud` pill. |
| **Tier 3: Honest Ge'ez Unavailability** | `Text Only` | • **Ge'ez Bible chapters** (66 + DC) where 0 open recordings AND 0 Ge'ez TTS voices exist anywhere (verified across Edge/Azure, GCP, macOS, iOS, Android). | **Never feed Ge'ez text to an English/Amharic TTS engine.** Display `"Ge'ez reading audio unavailable — Listen in Amharic / English"` with a 1-tap audio-language switch, and surface real Ge'ez Zema chants wherever *Misbak*, *Qiddase*, or *Weddase Maryam* recordings exist. |

### 6.2 Playback & Accessibility Mechanics
- **Single Shared Audio Controller:** Avoids dozens of eager `<audio>` network fetches; when inline preview `<audio>` tags are rendered below the fold, apply `controls`, `loading="lazy"`, and `preload="none"` with an `IntersectionObserver` fallback (`Object.hasOwn(HTMLMediaElement.prototype, 'loading')`) per `lazy-load-video-and-audio`.
- **WCAG Compliance:** Every audio track has the full synchronized chapter text visible right alongside it (WCAG 1.2.1) and persistent pause/stop/volume controls (WCAG 1.4.2).
- **Offline Chapter Audio Caching:** Users can cache chapter MP3s or full books (e.g., *Mezmure Dawit* 1–150) via explicit Fetch + `CacheStorage` (`audio-offline-v1`) on Web or `@capacitor/filesystem` on Mobile (storing only CORS-enabled `200`/`206` responses—never opaque responses, per `performance`).

---

## 7. Authentication, Firestore Data Model, Security Rules & Indexes

### 7.1 Authentication (`firebase-auth-basics`)
- **Zero-Barrier Guest Mode:** Reading, searching, offline packs, and audio work **100% anonymously with zero sign-in prompt** (local IndexedDB/localStorage).
- **Optional Cloud Sync Sign-In (`firebase.json` `auth` config):**
  - Configure `anonymous: true`, `emailPassword: true`, and `googleSignIn` in `firebase.json` (plus **Apple Sign-In** in Firebase Console for iOS App Store compliance) and deploy via `npx -y firebase-tools@latest deploy --only auth`:
    ```json
    "auth": {
      "providers": {
        "anonymous": true,
        "emailPassword": true,
        "googleSignIn": {
          "oAuthBrandDisplayName": "BIBLEVDAWIT",
          "supportEmail": "teklitkidane000@gmail.com",
          "authorizedRedirectUris": [
            "https://<PROJECT_ID>.firebaseapp.com/__/auth/handler",
            "http://localhost:5173"
          ]
        }
      }
    }
    ```
  - Ensure `localhost` (without protocol or port!) and Hosting domains are added to Firebase Console Authorized Domains.

### 7.2 Cloud Firestore Schema & Edition Guidance (`firebase-firestore`)
- **Database Edition:** Use **Firestore Standard Edition (`(default)`)** so Web & Mobile get native **offline persistence (`persistentLocalCache` + `persistentMultipleTabManager`)** and real-time **`onSnapshot` sync** across devices out of the box. *(If provisioned on Enterprise Native Mode instead, note that `firebase-firestore` requires preferring Pipeline queries unless offline caching/real-time listeners are strictly required—which user-sync requires.)*
- **Strict User-Scoped Collections (Zero PII Exposure, Zero Mixed Content):**
  - `users/{uid}` *(owner-only read/write; stores preferences only—no public listing)*:
    `{ uid, displayName, preferredLangs: ['gez','am','en'], canonMode: 'narrow-81'|'broad-81'|'protestant-66', theme: 'system'|'light'|'dark', fontScale, rubricRed: bool, lastRead: { canonId, chapter, verse }, updatedAt: timestamp }`
  - `users/{uid}/bookmarks/{bookmarkId}`:
    `{ uid, canonId, chapter, verseStart, verseEnd, lang, label, color, createdAt, updatedAt }`
  - `users/{uid}/notes/{noteId}`:
    `{ uid, canonId, chapter, verseStart, verseEnd, title, body, tags: string[], createdAt, updatedAt }`
  - `users/{uid}/highlights/{highlightId}`:
    `{ uid, canonId, chapter, verse, lang, palette, createdAt, updatedAt }`
  - `users/{uid}/playlists/{playlistId}` + subcollection `items/{itemId}`:
    Playlist doc `{ uid, name, itemCount, createdAt, updatedAt }`; item doc `{ uid, canonId, chapter, lang, order, createdAt }` (supports arbitrary playlist length with full per-item validation).
  - `users/{uid}/progress/{canonId}`:
    `{ uid, canonId, lastChapter, lastVerse, audioSec, completedMask: string (hex bitmask up to 128 chars), updatedAt }`

### 7.3 Security Rules Blueprint (`firestore.rules` — per `firestore-rules-creation`)

Every rule follows **default deny**, **strict owner isolation (`request.auth.uid == userId`)**, **no blanket `allow read: if true` or `isAuthenticated()`**, **immutable `uid`/`createdAt`**, and **explicit domain validator functions on BOTH `create` and `update`** (including `.size()` bounds on every string and array to prevent 1 MB DoS / schema pollution). Implemented verbatim in [`firestore.rules`](../firestore.rules):

- **`canonId`:** `2..32` chars (`^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$`), supporting both USFM Bible codes (`GEN`, `1MEQ`, `PS2`) and liturgical IDs (`wudase-mon`, `senkessar`).
- **`chapter` & `verse`:** `chapter` `1..366` (covering 151 Psalms, 108 ch Enoch, and 366-day *Misbak*/*Gitsawe*/*Senkessar*); `verse` `1..300`.
- **`completedMask`:** `^[0-9a-f]{1,128}$` (covering up to 512 chapters/days in compact bitmask form).
- **Timestamps:** `isValidTimestamp(ts)` requires `2020-01-01 <= ts <= request.time + 5m` and `updatedAt >= createdAt`.
- **Batch-safe Subcollection Guard:** `/playlists/{playlistId}/items/{itemId}` checks `existsAfter(...)` on the parent playlist document.

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} { allow read, write: if false; }

    function isOwner(uid) { return request.auth != null && request.auth.uid == uid; }
    function hasOnly(fields) { return request.resource.data.keys().hasOnly(fields); }
    function hasReq(fields) { return request.resource.data.keys().hasAll(fields); }
    function validStr(val, min, max) { return val is string && val.size() >= min && val.size() <= max; }
    function validLang(l) { return l is string && l in ['en','am','gez']; }
    function validCanonId(canonId) {
      return canonId is string && canonId.size() >= 2 && canonId.size() <= 32
        && canonId.matches('^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$');
    }
    function validRef(d) {
      return validCanonId(d.canonId)
        && d.chapter is int && d.chapter >= 1 && d.chapter <= 366;
    }
    function validTs(ts) {
      return ts is timestamp && ts >= timestamp.date(2020, 1, 1) && ts <= request.time + duration.value(5, 'm');
    }
    function uidPinned(uid) { return request.resource.data.uid == uid; }
    function immutable(keys) { return !request.resource.data.diff(resource.data).affectedKeys().hasAny(keys); }

    function isValidUserPrefs(uid) {
      let d = request.resource.data;
      return hasOnly(['uid','displayName','preferredLangs','canonMode','theme','fontScale','rubricRed','lastRead','updatedAt'])
        && hasReq(['uid','updatedAt']) && uidPinned(uid)
        && (!('displayName' in d) || validStr(d.displayName, 0, 60))
        && (!('preferredLangs' in d) || (d.preferredLangs is list && d.preferredLangs.size() >= 1 && d.preferredLangs.size() <= 3 && d.preferredLangs.hasOnly(['en','am','gez'])))
        && (!('canonMode' in d) || d.canonMode in ['narrow-81','broad-81','protestant-66'])
        && (!('theme' in d) || d.theme in ['system','light','dark'])
        && (!('fontScale' in d) || (d.fontScale is number && d.fontScale >= 0.75 && d.fontScale <= 2.5))
        && (!('rubricRed' in d) || d.rubricRed is bool)
        && (!('lastRead' in d) || (
          d.lastRead is map
          && d.lastRead.keys().hasOnly(['canonId','chapter','verse'])
          && d.lastRead.keys().hasAll(['canonId','chapter','verse'])
          && validCanonId(d.lastRead.canonId)
          && d.lastRead.chapter is int && d.lastRead.chapter >= 1 && d.lastRead.chapter <= 366
          && d.lastRead.verse is int && d.lastRead.verse >= 1 && d.lastRead.verse <= 300
        ))
        && validTs(d.updatedAt);
    }

    function isValidBookmark(uid) {
      let d = request.resource.data;
      return hasOnly(['uid','canonId','chapter','verseStart','verseEnd','lang','label','color','createdAt','updatedAt'])
        && hasReq(['uid','canonId','chapter','verseStart','lang','createdAt','updatedAt']) && uidPinned(uid)
        && validRef(d) && validLang(d.lang)
        && d.verseStart is int && d.verseStart >= 1 && d.verseStart <= 300
        && (!('verseEnd' in d) || (d.verseEnd is int && d.verseEnd >= d.verseStart && d.verseEnd <= 300))
        && (!('label' in d) || validStr(d.label, 0, 120))
        && (!('color' in d) || d.color in ['gold','crimson','sapphire','emerald'])
        && validTs(d.createdAt) && validTs(d.updatedAt) && d.updatedAt >= d.createdAt;
    }

    function isValidNote(uid) {
      let d = request.resource.data;
      return hasOnly(['uid','canonId','chapter','verseStart','verseEnd','title','body','tags','createdAt','updatedAt'])
        && hasReq(['uid','canonId','chapter','verseStart','body','createdAt','updatedAt']) && uidPinned(uid)
        && validRef(d)
        && d.verseStart is int && d.verseStart >= 1 && d.verseStart <= 300
        && (!('verseEnd' in d) || (d.verseEnd is int && d.verseEnd >= d.verseStart && d.verseEnd <= 300))
        && (!('title' in d) || validStr(d.title, 0, 120))
        && validStr(d.body, 1, 8000)
        && (!('tags' in d) || (d.tags is list && d.tags.size() <= 5
          && (d.tags.size() < 1 || validStr(d.tags[0], 1, 24))
          && (d.tags.size() < 2 || validStr(d.tags[1], 1, 24))
          && (d.tags.size() < 3 || validStr(d.tags[2], 1, 24))
          && (d.tags.size() < 4 || validStr(d.tags[3], 1, 24))
          && (d.tags.size() < 5 || validStr(d.tags[4], 1, 24))))
        && validTs(d.createdAt) && validTs(d.updatedAt) && d.updatedAt >= d.createdAt;
    }

    function isValidHighlight(uid) {
      let d = request.resource.data;
      return hasOnly(['uid','canonId','chapter','verse','lang','palette','createdAt','updatedAt'])
        && hasReq(['uid','canonId','chapter','verse','lang','palette','createdAt','updatedAt']) && uidPinned(uid)
        && validRef(d) && validLang(d.lang)
        && d.verse is int && d.verse >= 1 && d.verse <= 300
        && d.palette in ['gold','rose','sky','sage']
        && validTs(d.createdAt) && validTs(d.updatedAt) && d.updatedAt >= d.createdAt;
    }

    function isValidPlaylist(uid) {
      let d = request.resource.data;
      return hasOnly(['uid','name','itemCount','createdAt','updatedAt'])
        && hasReq(['uid','name','itemCount','createdAt','updatedAt']) && uidPinned(uid)
        && validStr(d.name, 1, 80)
        && d.itemCount is int && d.itemCount >= 0 && d.itemCount <= 200
        && validTs(d.createdAt) && validTs(d.updatedAt) && d.updatedAt >= d.createdAt;
    }

    function isValidPlaylistItem(uid) {
      let d = request.resource.data;
      return hasOnly(['uid','canonId','chapter','lang','order','createdAt'])
        && hasReq(['uid','canonId','chapter','lang','order','createdAt']) && uidPinned(uid)
        && validRef(d) && validLang(d.lang)
        && d.order is int && d.order >= 0 && d.order <= 200
        && validTs(d.createdAt);
    }

    function isValidProgress(uid, canonId) {
      let d = request.resource.data;
      return hasOnly(['uid','canonId','lastChapter','lastVerse','audioSec','completedMask','updatedAt'])
        && hasReq(['uid','canonId','lastChapter','lastVerse','updatedAt']) && uidPinned(uid)
        && d.canonId == canonId && validCanonId(d.canonId)
        && d.lastChapter is int && d.lastChapter >= 1 && d.lastChapter <= 366
        && d.lastVerse is int && d.lastVerse >= 1 && d.lastVerse <= 300
        && (!('audioSec' in d) || (d.audioSec is number && d.audioSec >= 0 && d.audioSec <= 86400))
        && (!('completedMask' in d) || (d.completedMask is string && d.completedMask.matches('^[0-9a-f]{1,128}$')))
        && validTs(d.updatedAt);
    }

    match /users/{uid} {
      allow read: if isOwner(uid);
      allow create: if isOwner(uid) && isValidUserPrefs(uid);
      allow update: if isOwner(uid) && isValidUserPrefs(uid) && immutable(['uid']);
      allow delete: if isOwner(uid);

      match /bookmarks/{bookmarkId} {
        allow read: if isOwner(uid);
        allow create: if isOwner(uid) && isValidBookmark(uid);
        allow update: if isOwner(uid) && isValidBookmark(uid) && immutable(['uid','createdAt']);
        allow delete: if isOwner(uid);
      }

      match /notes/{noteId} {
        allow read: if isOwner(uid);
        allow create: if isOwner(uid) && isValidNote(uid);
        allow update: if isOwner(uid) && isValidNote(uid) && immutable(['uid','createdAt']);
        allow delete: if isOwner(uid);
      }

      match /highlights/{highlightId} {
        allow read: if isOwner(uid);
        allow create: if isOwner(uid) && isValidHighlight(uid);
        allow update: if isOwner(uid) && isValidHighlight(uid) && immutable(['uid','createdAt']);
        allow delete: if isOwner(uid);
      }

      match /playlists/{playlistId} {
        allow read: if isOwner(uid);
        allow create: if isOwner(uid) && isValidPlaylist(uid);
        allow update: if isOwner(uid) && isValidPlaylist(uid) && immutable(['uid','createdAt']);
        allow delete: if isOwner(uid);

        match /items/{itemId} {
          allow read: if isOwner(uid);
          allow create: if isOwner(uid)
            && existsAfter(/databases/$(database)/documents/users/$(uid)/playlists/$(playlistId))
            && isValidPlaylistItem(uid);
          allow update: if isOwner(uid)
            && existsAfter(/databases/$(database)/documents/users/$(uid)/playlists/$(playlistId))
            && isValidPlaylistItem(uid) && immutable(['uid','createdAt']);
          allow delete: if isOwner(uid);
        }
      }

      match /progress/{canonId} {
        allow read: if isOwner(uid);
        allow create: if isOwner(uid) && isValidProgress(uid, canonId);
        allow update: if isOwner(uid) && isValidProgress(uid, canonId) && immutable(['uid','canonId']);
        allow delete: if isOwner(uid);
      }
    }
  }
}
```
*(Prototype Security Rules — validate syntax with `npx -y firebase-tools@latest deploy --only firestore:rules --dry-run` and complete the 21-point Devil's Advocate check from `firestore-rules-creation` before broad launch.)*

### 7.4 Composite Indexes & Field Overrides (`firestore.indexes.json`)

```json
{
  "indexes": [
    {
      "collectionGroup": "notes",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "canonId", "order": "ASCENDING" },
        { "fieldPath": "updatedAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "notes",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "tags", "arrayConfig": "CONTAINS" },
        { "fieldPath": "updatedAt", "order": "DESCENDING" }
      ]
    },
    {
      "collectionGroup": "bookmarks",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "canonId", "order": "ASCENDING" },
        { "fieldPath": "chapter", "order": "ASCENDING" }
      ]
    },
    {
      "collectionGroup": "highlights",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "canonId", "order": "ASCENDING" },
        { "fieldPath": "chapter", "order": "ASCENDING" }
      ]
    }
  ],
  "fieldOverrides": [
    {
      "collectionGroup": "notes",
      "fieldPath": "body",
      "indexes": []
    }
  ]
}
```
*Note:* Exempting `notes.body` prevents large-string index bloat, while single-field queries (e.g., `orderBy('updatedAt', 'desc')`) use Standard Edition automatic single-field indexes.

---

## 8. GitHub Repository & CI/CD Pipeline (`tecleet`)

Target repository: `https://github.com/tecleet/Holy` (default branch `main`, matching `git config init.defaultbranch=main`).

| Workflow | Trigger | Jobs & Commands | Secrets / Requirements |
|---|---|---|---|
| **`.github/workflows/ci.yml`** | `pull_request`, `push` to `main` | 1. `npm ci` + `tsc --noEmit` + Vitest (`calendar`, `psalms-crosswalk`, `ethiopic-normalizer`, `merged-verses`).<br>2. `npm run verify:data` (validates chunk JSON integrity, zero `\uFFFD`, Genesis 1 & 7 present, `1-3Meq` labels corrected).<br>3. `npm run build -w apps/web` + automated `axe-core`/Lighthouse CI accessibility check. | None (public/repo actions only) |
| **`.github/workflows/firebase-preview.yml`** | `pull_request` (same-repo PRs) | Builds `apps/web` and deploys ephemeral preview URL via `npx -y firebase-tools@latest hosting:channel:deploy pr-${{ github.event.number }} --expires 7d --project $FIREBASE_PROJECT_ID`. | `FIREBASE_SERVICE_ACCOUNT`, `FIREBASE_PROJECT_ID` |
| **`.github/workflows/firebase-live.yml`** | `push` to `main` | Runs build + `verify:data`, then runs `npx -y firebase-tools@latest deploy --only hosting,firestore --project $FIREBASE_PROJECT_ID` (and `--only auth` when `firebase.json` auth config changes). | `FIREBASE_SERVICE_ACCOUNT`, `FIREBASE_PROJECT_ID` |
| **`.github/workflows/mobile-release.yml`** | `workflow_dispatch` / tag `v*` | • **`android` (`ubuntu-latest`):** Java 21 + Android SDK, `npm run cap:sync`, `./gradlew assembleRelease bundleRelease`, signs AAB/APK.<br>• **`ios` (`macos-latest`):** Xcode + SPM (`npm run cap:sync`, zero CocoaPods), `xcodebuild archive` / signed `.ipa` export. | Android (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, optional `ANDROID_GOOGLE_SERVICES_JSON`); Apple (`IOS_CERTIFICATE_BASE64`, `IOS_CERTIFICATE_PASSWORD`, `IOS_PROVISION_PROFILE_BASE64`, `APPLE_TEAM_ID`, optional `IOS_GOOGLE_SERVICE_INFO_PLIST`) |

### Bootstrap Checklist (One-Time Setup Before First Deploy)
1. **Authenticate Firebase CLI:** Run `npx -y firebase-tools@latest login` (or `--no-localhost`).
2. **Create Firebase Project & Apps:** Create project (or select existing), register Web, Android, and iOS apps via `npx -y firebase-tools@latest apps:create`, fetch native configs (`apps:sdkconfig ANDROID` → `google-services.json`, `apps:sdkconfig IOS` → `GoogleService-Info.plist`), and create Standard Edition Firestore database (`--location` colocated with users).
3. **Push to GitHub Repo (`tecleet/Holy`):** Set `git remote add origin https://github.com/tecleet/Holy.git`, push `main`, and add `FIREBASE_SERVICE_ACCOUNT` + `FIREBASE_PROJECT_ID` repository secrets.

---

## 9. Standards Compliance Summary

- **Modern Web Guidance (`modern-web-guidance`):**
  - **Overlays & Navigation:** `dialog` (native modal `<dialog>` with `overscroll-behavior: contain` on both `:modal` and `::backdrop`, Safari `closedby` pointer-coordinate fallback), `declarative-dialog-popover-control` (`command="show-modal"`/`commandfor` with `HTMLButtonElement.prototype` feature detect), `navigation-drawer` (`<dialog>` + CSS scroll-snap + `IntersectionObserver`), `navbar` (single `<nav>` + `ResizeObserver`), `content-first-noise-reduction` (`<= 12%` sticky header, `scroll-state` + passive scroll fallback), `toolbar` (`role="toolbar"` + `focusgroup` + roving-tabindex fallback).
  - **Typography, Color & Accessibility:** `responsive-design` & `form-factor-adaptation` (`dvh`/`dvw`, `@container`, `44×44` touch targets, `env(safe-area-inset-*)`, `scroll-padding-bottom`), `typography`, `visually-stable-mixed-fonts` (`font-size-adjust: from-font` + `@supports` fallback), `respect-os-text-scale` (`<meta name="text-scale" content="scale">` without root `font-size` override), `dark-mode` & `dark-mode-toggle` (`<meta name="color-scheme" content="light dark">` + `:root:has(...)` + `light-dark()` + FOUC guard), `color` (4.5:1 / 3:1 contrast, `forced-colors: active`, `color-mix(in oklab, ...)`), `accessibility` (BCP-47 `lang` tags, landmarks, centralized `aria-live`), `highlight-text-ranges` (`CSS.highlights` + `TreeWalker` with `<mark>` fallback).
  - **Performance, Media & Security:** `performance` & `defer-rendering-heavy-content` (`content-visibility: auto` + `contain-intrinsic-block-size` on offscreen verses, Web Worker + `scheduler.yield()`, Workbox caching without `no-store` bfcache breakage), `lazy-load-video-and-audio` (`controls` + `preload="none"` + `IntersectionObserver` fallback), `security` (`COOP: same-origin-allow-popups`, `CORP`, HSTS, `nosniff`, CSP).
- **Firebase Skills (`firebase-hosting-basics`, `firebase-firestore`, `firebase-auth-basics`, `firestore-rules-creation`, `xcode-project-setup`):**
  - Always invoke CLI via `npx -y firebase-tools@latest`, configure Hosting cleanly in `firebase.json`, enable Auth providers via `firebase.json` + `--only auth` + Authorized Domains (`localhost` without port), target Standard Edition Firestore for offline sync + `onSnapshot`, write strict schema-validated `firestore.rules` (noting prototype status + 21-point Devil's Advocate check before production launch), and use SPM (`xcode_spm_setup`) rather than Ruby/CocoaPods for iOS Firebase linking.

