# Ethiopian Orthodox Books, Trilingual Texts & Audio Sources Report

**Generated:** 2026-11-27  
**Workspace:** `/Users/guest2/Desktop/BIBLEVDAWIT`  
**Machine-Readable Inventory:** [sources-manifest.json](file:///Users/guest2/Desktop/BIBLEVDAWIT/research/sources-manifest.json)  
**Verification Standard:** Every URL, GitHub repository, API endpoint, file count, Ethiopic UTF-8 character payload, license, and MP3/M4A/WMA/PDF header cited below was **tested live** via `curl`, `git`, and Python inspection on 2026-11-27.

---

## 1. Executive Summary & Critical Audit Findings

Building a fast, honest, trilingual (**English, Amharic, Ge'ez**) + **Audio** Ethiopian Orthodox Tewahedo Church (EOTC) Bible, *Mezmure Dawit*, and Liturgy app is **completely achievable**, but **no single repository contains all 81 books across all 3 languages plus audio**. Several popular repos carry silent gaps or license caveats that only live auditing uncovered:

1. **`biniama/ethiopic-bible-data` (`Apache-2.0` code) is NOT complete across 3 languages or 66 books:** Live audit of all 66 JSON files (`31,280` verses) showed **`gez` is 0 verses across all 27 New Testament books and 27 OT books** (only `12/66` OT books have Ge'ez: Genesis–1 Kings + Psalms = `11,974` verses), AND **`01-genesis.json` is missing Chapters 1 and 7** (`48` chapters instead of `50`, totaling `1,187` chapters instead of `1,189`).
2. **`dawitbaslyos/EOTC-Bible-Study` is Amharic-only in its Bible JSON:** Despite its README claiming Ge'ez/Amharic/English, `bible-content.json` (`81` books) only contains Amharic (`verse_keys=['text','verse']`), `80-weahadu.json` lists only `71` books, and `wudase-liturgy.json` has empty `english: ""` strings.
3. **`EOTCOpenSource/bible_mobile_app` (`PolyForm-Noncommercial-1.0.0`) remote edition endpoints are HTTP 404:** Both `https://80-weahadu.vercel.app/` and `https://github.com/EOTCOpenSource/80-weahadu/releases` returned `404`.
4. **`henaorth16/80-weahadu` has all 83 Amharic books (`42,139` verses),** including full EOTC Deuterocanonicals + Clement + Didascalia + Genesis ch 1 & 7, **but mislabels Ethiopian 1–3 Meqabyan as English "1–3 Maccabees"** (`24-1 maccabees.json` opens with Ṣiruṣaydan, proving it is Ethiopian 1 Meqabyan) and has **no LICENSE file**.
5. **`cpradmin/ethiopian-bible` (`CC BY-NC-SA 4.0`) provides 100% Ge'ez + transliteration across 84 books (`37,136` verses)** including 1 Enoch, Jubilees, 1–3 Meqabyan, Psalm 151, 4 Baruch, Sinodos, Clement, and Testament of Our Lord — **but** only 4/84 books have English (`1En`, `4Bar`, `KN`, partial `Jub`), and `CC BY-NC-SA 4.0` forbids commercial use.
6. **Mezmure Dawit (Psalms) is uniquely strong:** `Keflemariam/mezmure-dawit` provides all 150 Psalms in **English, Amharic, and Ge'ez** plus a **verse crosswalk**, **chapter reconciliation table** (resolving English 150 vs Amharic 149 vs Ge'ez 148 merges), and **366 daily Ge'ez Misbak entries**; meanwhile **full 150-Psalm Amharic human audio** is live at both Wordproject (`150` MP3s) and `yonatannnn/psalms` Cloudflare R2 (`141.5 MB` timestamped M4A).
7. **Public Domain English + Audio covers 81+ books cleanly:** `HelloAO` (`BSB`, Public Domain, 66 books) + `eBible.org eng-webbe` (Public Domain, **82 books + 1,402 MP3s across 81 books** including 15 Deuterocanonicals & Psalm 151!) + Internet Archive **`CC0 1.0` Three Books of Meqabyan** + Public Domain **1 Enoch** (Wikisource), **Jubilees** (Pseudepigrapha.com + **50 LibriVox MP3s**), **1 Clement & Didascalia** (ECW/NewAdvent).
8. **Liturgical JSON jackpot (`Apache-2.0`):** `natinael96/sinq` ships clean UTF-8 JSON for **366 days of bilingual Ge'ez + Amharic Senkessar**, **366 days of Gitsawe**, **Seatat**, **8 Canonical Hours**, and **32 Melka'a**; `tecleet/wudase-mariam` (user-owned) ships **trilingual Mon–Sun Weddase Maryam** + `begena.mp3`.

---

## 2. Coverage Matrices

### 2.1 EOTC 81-Book Bible Canon Coverage Matrix

> Note on numbering: The EOTC 81-book canon uses different chapter/verse boundaries than Western Bibles for Psalms (LXX merges), Daniel (14 ch incl. Susanna & Bel/Dragon), Esther (11–13 ch incl. Greek additions), Enoch (Ge'ez 108 ch vs Amharic 42 ch), and Jubilees (Ge'ez 50 ch vs Amharic 34 ch).

| Canonical Section | Books | English Text (Best Verified) | Amharic Text (Best Verified) | Ge'ez Text (Best Verified) | Real Human Audio |
|---|---|---|---|---|---|
| **Standard 66 Protocanonical** | Gen–Mal (39), Matt–Rev (27) | **66/66** — HelloAO `BSB` / `eng_web` & eBible `eng-webbe` (Public Domain) | **66/66** — `henaorth16/80-weahadu`, HelloAO `amh_amh` (UBS NC), `natinael96/sinq` (`am-1980`), `magna25` | **66/66** — `cpradmin/ethiopian-bible` (`CC BY-NC-SA 4.0`); `Tau Biblia Aethiopica` (NC: Octateuch, Psalms, full NT); `biniama` (only 12/66 OT books!) | **EN:** 66/66 (`eng-webbe` PD & Wordproject)<br>**AM:** 66/66 (`Wordproject audio/17`, `1,189` MP3s)<br>**GE:** **0/66** (none online) |
| **Shared LXX Deuterocanon** | Tobit, Judith, Wisdom, Sirach, Baruch, Letter of Jeremiah, Add. Esther, Add. Daniel, Prayer of Manasseh, Psalm 151 | **10/10** — eBible `eng-webbe` (Public Domain) | **9/10** in `henaorth16` (all except Manasseh; Ps 151 in `dawitbaslyos` `bible-content.json`) | **8/10** in `cpradmin` (`Tob`, `Jdt`, `Wis`, `Sir`, `Esth` 13ch, `Dan` 14ch, `Ps` 151; lacks standalone `Baruch` 1-5 & `Man`) | **EN:** 9/10 (`eng-webbe/mp3/`: TOB, JDT, WIS, SIR, BAR, ESG, DAG, MAN, **PS2/Psalm151**; LJE in BAR 6)<br>**AM:** **0/10**<br>**GE:** **0/10** |
| **Ethiopic OT Unique Books** | Jubilees (Kufale), 1 Enoch (Henok), 1–3 Meqabyan, Ezra Sutuel (2 Esdras), Ezra Kale (1 Esdras), 4 Baruch (Terefe Baruch), Book of Admonition (Tegsas) | **8/9** PD/CC0 (`1-3 Meqabyan` IA `CC0 1.0`; `1 Enoch` Wikisource PD; `Jubilees` Pseudepigrapha PD; `1-2 Esdras` `eng-webbe` PD); `4 Baruch` only in `cpradmin` (`CC BY-NC-SA 4.0`); `Tegsas` ≈ Prov 25–31 | **9/9** — `henaorth16/80-weahadu` (`15-kufale`, `16-enoch`, `19-ezrasutuel`, `20-ezrakale`, `24-26` 1–3 Meqabyan, `30-admonition`, `40-Teref Baruch`) | **7/9** — `cpradmin` (`Jub`, `1En`, `1-3Meq`, `4Bar`, `ApEz`; lacks standalone `Tegsas` & `Ezra Kale` split) | **EN:** `Jubilees` 50 MP3s (LibriVox PD), `1 Enoch` 24 MP3s (IA), `1-2 Esdras` 25 MP3s (`eng-webbe`); `1-3 Meq` & `4Bar` **0**<br>**AM:** **0/9**<br>**GE:** **0/9** |
| **EOTC Broader NT (8 Church Order Books)** | Sinodos (4), Book of the Covenant I & II (Metsihafe Kidan), 1 Clement (Qalementos), Didascalia | **2/8** cleanly online (`1 Clement` & `Didascalia` via ECW/NewAdvent); `Testament of Our Lord` scan on IA | **2/8** structured JSON in `henaorth16` (`82-1_celement`, `83-didascalia`); `sinq` `canon.json` has slots 86–94 empty | **4/8** in `cpradmin` (`Sinod` 36 ch, `Clem` 67 ch, `TestLd` 60 ch — 1 verse blob/ch) + `Tau` (`Didas/`, `Tezaz/`) | **0/8** across EN, AM, GE |

### 2.2 Mezmure Dawit (መዝሙረ ዳዊት — Psalms of David) Matrix

| Component | English | Amharic | Ge'ez | Audio Availability |
|---|---|---|---|---|
| **Psalms 1–150** | `Keflemariam` (150, 2,461 v, KJV) + `HelloAO BSB` (150, PD) + `eng-webbe` (150, PD) | `Keflemariam` (150, 2,468 v) + `henaorth16` (150, 2,444 v) + `sinq` (1962 & 1980) | `Keflemariam` (150, 2,585 v) + `cpradmin` (150+1) + `biniama` (150, 2,614 v) + `Tau` | **AM:** 150 ch via `Wordproject` MP3s **AND** `yonatannnn` R2 M4A (141.5 MB, all 150 timestamps)<br>**EN:** 150 ch via `eng-webbe` PD & `Wordproject`<br>**GE:** No full reading; 893 annual **Misbak** audio chants (`771` MP3 + `122` WMA) on `ethiopianorthodox.org` |
| **Psalm 151** | `ebible.org/eng-webbe` (`PS2`, PD) | `dawitbaslyos/bible-content.json` (`Psalms` ch 151) | `cpradmin/ethiopian-bible` (`Ps/151.json`, 7 verses, `CC BY-NC-SA 4.0`) | **EN:** **Yes** (`eng-webbe_056_Psalm151.mp3`, PD `228 KB`)<br>**AM/GE:** None (TTS fallback for AM) |
| **Psalm Crosswalk & Daily Misbak** | `Keflemariam/psalm_verse_crosswalk.json` & `CHAPTER_RECONCILIATION_TABLE.md` | Crosswalked in `Keflemariam` (`9-10` merged) | `Keflemariam/misbak_daily_canonical.json` (366 days) + Ge'ez merges (`9-10`, `23-24`, `114-115`, `126-127`) | 893 daily Misbak audio files (`771` MP3 + `122` WMA, + 24 PDFs = 917 links) on `ethiopianorthodox.org/amharic/yeqolotbet/annualmisbak.html` |

### 2.3 Major EOTC Liturgical & Prayer Books Coverage Matrix

| Liturgical / Prayer Work | English | Amharic | Ge'ez | Structured JSON Available? | Real Audio Available? |
|---|---|---|---|---|---|
| **Weddase Maryam (ውዳሴ ማርያም, Mon–Sun)** | **Full** (`tecleet/wudase-mariam/prayers.json` Mon–Sun) | **Full** (`tecleet`, `natinael96/sinq`, `dawitbaslyos`) | **Full** (`tecleet`, `dawitbaslyos`, EOTC PDF) | **Yes** (`tecleet` Mon–Sun 3-lang; `sinq` `Apache-2.0`) | **Yes (Zema + Mezmur):** 77 links on `ethiopianorthodox.org/amharic/yeqolotbet/wudasemarzema.html` (mostly `.wma` — needs transcode) + `tecleet` `begena.mp3` & `mezmur/*.mp3` |
| **Anqetse Berhan (አንቀጸ ብርሃን)** | Missing (14-char stub in `tecleet`) | **Full** (`tecleet`, `sinq`, `dawitbaslyos`) | **Full** (`tecleet`, `dawitbaslyos`) | **Yes (AM+GE)** | Partial `.wma` on `wudasemarzema.html` |
| **Senkessar (ስንክሳር, 366 days)** | **Full** EPUB/PDF/txt (`Archive.org` Budge) | **Full 13 months / 366 days** (`natinael96/sinq`) | **Full 13 months / 366 days** (`natinael96/sinq`) | **Yes (GE+AM)** (`natinael96/sinq`, `Apache-2.0`) | None (TTS fallback for AM/EN) |
| **Gitsawe (ግጻዌ, Daily Lectionary)** | Missing (titles only) | **Full 13 months / 366 days** (`natinael96/sinq`) | **Partial** (Misbak & references in `sinq`, PDF on EOTC) | **Yes** (`natinael96/sinq`, `Apache-2.0`) | Linked daily via 893 Misbak audio files (`771` MP3 + `122` WMA, + 24 PDFs = 917 links) on EOTC |
| **Seatat / Horologium (መጽሐፈ ሰዓታት)** | Missing | **Full** (`natinael96/sinq` 1.26 MB JSON + 8 Canonical Hours) | **Partial** (`sinq` + EOTC `Metsehafeseatat.pdf`) | **Yes** (`natinael96/sinq`, `Apache-2.0`) | **Partial:** 16 MP3/WMA links on `ethiopianorthodox.org/churchmusic/horologium.html` |
| **Qiddase (ቅዳሴ, 14 Anaphoras)** | Minimal (French PDFs on EOTC; empty schema in `YaredDejene`) | **PDFs only** (22 PDFs in EOTC `14 kidasewoch/`) | **PDF only** (`Metshafe Kidasse Be Geez ena Be Amarigna`) | **No** (`YaredDejene` has schema/UI only, 0 bundled liturgy corpus) | **Yes:** 43 MP3s (+ 1 PDF = 44 links) on `ethiopianorthodox.org/churchmusic/liturgy.html` (Apostles, St. Mary, Our Lord, Easter, Christmas) |
| **Gebre Hemamat (ግብረ ሕማማት)** | Missing | Missing structured open text | Missing structured open text | **No** | **Yes:** 21 audio files (`19` MP3 + `2` WMA, + 6 PDFs = 27 links) on `ethiopianorthodox.org/churchmusic/passionfriday.html` |
| **Arganon (አርጋኖን)** | Missing | **PDF only** (`metsehafearganon.pdf`, 1.34 MB) | Embedded in EOTC PDF only | **No** | None |
| **Haymanote Abew (ሃይማኖተ አበው)** | Missing | **PDFs only** (10 PDFs in `haimanote/` & `kidaneweldehaimanoteabewu/`) | Embedded in EOTC PDFs only | **No** | None |
| **Melka'a Prayers (መልክአ ቅዱሳን)** | Titles only (`sinq`) | Partial metadata | **32 Melka'a** (`sinq`) + 2 (`tecleet`) | **Yes** (`natinael96/sinq`, `Apache-2.0`) | None |

---

## 3. Live-Verified Source Catalog

| Source | Verified URL | HTTP / Git Check | Format | License | Books / Items |
|---|---|---|---|---|---|
| **henaorth16/80-weahadu** | `https://github.com/henaorth16/80-weahadu` | `git clone` OK; raw JSON `200` | JSON (83 books + singleChapter) | None specified | 83 Amharic books (1,522 ch, 42,139 v) |
| **cpradmin/ethiopian-bible** | `https://github.com/cpradmin/ethiopian-bible` | `git clone` OK; `canon.json` `200` | tar.gz of 1,819 JSONs | `CC-BY-NC-SA-4.0` | 84 Ge'ez+translit books (37,136 v), 4 with EN |
| **biniama/ethiopic-bible-data** | `https://github.com/biniama/ethiopic-bible-data` | `codeload` tar.gz `200` (26 MB) | JSON + `.json.gz` | `Apache-2.0` (scraped `ethiopicbible.com`) | 66 books (1,187 ch; missing Gen 1 & 7; Ge'ez only in 12 OT books) |
| **dawitbaslyos/EOTC-Bible-Study** | `https://github.com/dawitbaslyos/EOTC-Bible-Study` | `git clone` OK; JSON `200` | Monolithic JSON (8.18 MB) | None specified | 81 Amharic books (incl. Ps 151) + Ge'ez/Amharic Wudase |
| **EOTCOpenSource/bible_mobile_app** | `https://github.com/EOTCOpenSource/bible_mobile_app` | `git clone` OK; release URLs `404` | Flutter JSON + 12 TTFs | `PolyForm-NC-1.0.0` | 1 sample book + 81 Amharic intros + daily verses |
| **HelloAO Bible API** | `https://bible.helloao.org/api/available_translations.json` | `GET` `200` (`BSB`, `amh_amh`) | REST JSON API | `BSB` PD / `amh_amh` UBS NC | 66 books (EN PD + AM UBS 1962) |
| **eBible `eng-webbe`** | `https://ebible.org/eng-webbe/` | `GET` `200`; zip `200`; MP3 `200` | HTML zip, EPUB, 1,402 MP3s | **Public Domain** | 82 EN books (66 + 16 DC + PS2) + 81 books audio (incl. Psalm 151) |
| **IA Meqabyan CC0** | `https://archive.org/details/three-books-of-meqabyan-cc0-translation` | EPUBs `200` (`168 KB`, `178 KB`) | EPUB, PDF, djvu.txt | **`CC0-1.0` (Public Domain)** | 1–3 Meqabyan (EN + parallel GE/AM EPUB) |
| **Wikisource / Pseudo / ECW** | `https://en.wikisource.org/wiki/The_Book_of_Enoch_(Charles)` etc. | `GET` `200` (Enoch, Jub, 1Clem, Did) | HTML | **Public Domain** | 1 Enoch (108 ch), Jubilees (50 ch), 1 Clement, Didascalia |
| **Tau Biblia Aethiopica** | `https://www.tau.ac.il/~hacohen/Biblia.html` | `GET` `200` (OT, NT, Info) | HTML + scanned PDFs | Non-Commercial | Digitized Ge'ez Octateuch, Psalms, full NT + scans |
| **Keflemariam/mezmure-dawit** | `https://github.com/Keflemariam/mezmure-dawit` | `git clone` OK; raw `200` | JSON + crosswalk | None specified | 150 Psalms (EN/AM/GE) + 366 Ge'ez Misbak |
| **yonatannnn/psalms R2 Audio** | `https://pub-d3ef3793c5754c1bb80b42ca8b9f795e.r2.dev/mezmure-dawit-1-30_0Y7uayhV_compressed.m4a` | `HEAD` `200` (141.5 MB, range OK) | M4A + timestamps (1..150) | None specified | 150 Amharic Psalms (continuous M4A) |
| **Wordproject Audio (`17` & `1`)** | `https://www.wordproject.org/bibles/audio/17_amharic/index.htm` | `HEAD` `200` (sampled 66/66 books) | MP3 (`1,189` AM + `1,189` EN) | Streaming / UBS NC text | 66 books (1,189 ch AM + 1,189 ch EN) |
| **kalelbethel/bible-app-assets** | `https://github.com/kalelbethel-kalkord/bible-app-assets` | `HEAD` `200` (`audio-v1` + patch) | GitHub Release MP3s (`1,189`) | None (`LICENSE` `404`) | 66 Amharic books (1,189 MP3s) |
| **Archive.org Audio** | `https://archive.org/details/amharicAudioBible` etc. | `HEAD` `200` on MP3s | MP3 | PD (`amh_audio_bible`, `Jubilees`); None (`amharicAudioBible`, `Enoch`) | 27 AM NT books + 4 AM Gospels + 50 EN Jubilees + 24 EN Enoch |
| **natinael96/sinq** | `https://github.com/natinael96/sinq` | `git clone` OK; raw `200` | UTF-8 JSON | **`Apache-2.0`** | 366-day Senkessar (GE+AM), 366-day Gitsawe, Seatat, 32 Melka'a, 66 AM Bible |
| **tecleet/wudase-mariam** | `https://github.com/tecleet/wudase-mariam` | `git clone` OK; JSON/MP3 `200` | JSON + MP3 | User-owned (`tecleet`) | Trilingual Mon–Sun Wudase Mariam + GE/AM Daily & Anqetse Berhan + `begena.mp3` |
| **ethiopianorthodox.org** | `https://www.ethiopianorthodox.org/` | `GET`/`HEAD` `200` | PDF, MP3, WMA | EOTC portal (non-open) | 14 Kidasewoch PDFs & 43 MP3s, 893 Misbak audio (`771` MP3 + `122` WMA, + 24 PDFs), 77 Wudase WMA/PDFs, Arganon/Haymanote PDFs |
| **Edge / Cloud Neural TTS** | `speech.platform.bing.com/.../voices/list` | `GET` `200` (`318` voices) | Cloud Neural TTS | Commercial via Azure/GCP | `am-ET-AmehaNeural`, `am-ET-MekdesNeural`, `en-US` (0 Ge'ez voices) |

---

## 4. Recommended Concrete Data & Alignment Strategy

### 4.1 Licensing Decision Gate (Be Explicit Before Publishing)
- **Fully Commercial-Safe Core (`Public Domain` / `CC0` / `Apache-2.0`):**
  - **English Bible (81+ books + MP3s):** HelloAO `BSB` (66 books) + eBible `eng-webbe` (16 Deuterocanon + Psalm 151 + 1,402 MP3s incl. Psalm 151) + Archive CC0 `1–3 Meqabyan` + Public Domain `1 Enoch`, `Jubilees`, `1 Clement`, `Didascalia` + LibriVox `Jubilees` audio.
  - **Liturgy & Daily Prayer:** `natinael96/sinq` (`Apache-2.0`: 366-day Senkessar, 366-day Gitsawe, Seatat, Canonical Hours, 32 Melka'a) + `tecleet/wudase-mariam` (first-party repo!).
- **Non-Commercial / Unlicensed Data Caution:**
  - `cpradmin/ethiopian-bible` (`CC BY-NC-SA 4.0`) and `Tau Biblia Aethiopica` (NonCommercial) cover the 81-book Ge'ez text, while standard digital Amharic 1962/1988 texts carry UBS non-commercial restrictions (`amh_amh` on HelloAO) and `henaorth16` / `Keflemariam` have no LICENSE file.
  - **Actionable Recommendation:** Keep our app **free, non-commercial, with zero ads/paywalls** (matching EOTC tradition & `CC BY-NC-SA 4.0` / UBS terms), include explicit source attribution, OR acquire a Bible Society of Ethiopia / EOTC license before monetizing.

### 4.2 Ingestion Sources & Chunked Static JSON Output
Do **not** ship monolithic 8–12 MB JSON files (`dawitbaslyos` / `henaorth16`) or rely on live runtime scraping of third-party GitHub repos. Run a build-time normalization script that produces **chunked static JSON** on Firebase Hosting CDN (for IndexedDB + Service Worker offline caching):
- `manifest/canon.json` (canonical 81+ book registry, section groupings, narrow vs broad canon flags, language & audio availability flags per book)
- `books/{canonId}/{lang}/{chapter}.json` (or `books/{canonId}/{lang}.json` — per-book chunks ~30–180 KB gzipped so opening any book loads in <50 ms)
- `liturgy/wudase.json`, `liturgy/misbak.json`, `liturgy/gitsawe/{month}.json`, `liturgy/sinksar/{month}.json`, `liturgy/seatat.json`, `liturgy/melkaa/{id}.json`

**Exact Ingestion Mapping:**
1. **English:** `HelloAO BSB` (66) + `eBible eng-webbe` (14 overlapping EOTC Deuterocanonicals + Greek Esther/Daniel + `PS2` Psalm 151) + `Archive CC0` (1–3 Meqabyan) + `Wikisource/Pseudepigrapha/ECW` (1 Enoch, Jubilees, 1 Clement, Didascalia) + `cpradmin` (4 Baruch, NC builds).
2. **Amharic:** `henaorth16/80-weahadu` (83 books, fixing `24–26` English title labels from *Maccabees* -> *Meqabyan*!) + `dawitbaslyos` Psalm 151. Cross-validate the 66 standard books against `HelloAO amh_amh` / `natinael96/sinq` (`am-1980`).
3. **Ge'ez:** `Keflemariam/mezmure-dawit` (`psalms-ge.json`) + `cpradmin/ethiopian-bible` (84 books + transliteration, omitting non-biblical `KN`/`Lef` from the Bible tab or moving them to "EOTC Heritage"), using `Tau Biblia Aethiopica` to spot-check NT & Octateuch. **Do NOT ingest `biniama` as primary** due to missing Genesis ch 1 & 7 and 0/27 NT Ge'ez.
4. **Liturgy & Daily Companion:** `tecleet/wudase-mariam/prayers.json` (Mon–Sun trilingual Weddase Maryam + Daily/Anqetse Berhan GE/AM) + `natinael96/sinq` (Senkessar GE+AM, Gitsawe, Seatat, Hours, 32 Melka'a) + `Keflemariam` (`misbak_daily_canonical.json`).

### 4.3 Canonical Alignment Rules (English ↔ Amharic ↔ Ge'ez)
1. **Canonical ID Keying:** Use standardized USFM-inspired canonical IDs (`GEN`..`REV`, `JUB`, `1EN`, `EZS`, `EZK`, `TOB`, `JDT`, `ESG`, `1MEQ`, `2MEQ`, `3MEQ`, `TEG`, `WIS`, `SIR`, `BAR`, `LJE`, `4BAR`, `DAG`, `MAN`, `PS2`, `SIN`, `KID1`, `KID2`, `1CLM`, `DID`).
2. **Mezmure Dawit Chapter & Verse Reconciliation:**
   - Standardize UI chapter keys on **Canonical 1–150 (+ 151)** so English audio (`1–150`) and Wordproject Amharic audio (`1–150`) map 1:1.
   - Apply `Keflemariam/CHAPTER_RECONCILIATION_TABLE.md` & `psalm_verse_crosswalk.json` when displaying Ge'ez LXX/traditional Dawit numbering (canonical `9 & 10` → Ge'ez/LXX `9`; canonical `114 & 115` → Ge'ez `113` [LXX] / `112` [traditional]; canonical `147` split; plus traditional Dawit merges at `23–24` & `126–127`).
3. **Merged Verses (`start-end` spans):** Amharic translations frequently merge two verses (e.g., `Genesis 7:2-3`). Store `verse_key` + `merged_verses: [2, 3]` so side-by-side trilingual view renders a single aligned row with English `v2 + v3` paired cleanly against Amharic `2-3`, without off-by-one drift for verses `4+`.
4. **Structural Chapter Divergences (Enoch & Jubilees):** Amharic `16-enoch.json` (`42` ch) and `15-kufale.json` (`34` ch) use Ethiopian chapter divisions that differ from Ge'ez/R.H. Charles (`108` ch Enoch, `50` ch Jubilees). **Do NOT force naive 1:1 chapter syncing** for Enoch/Jubilees; instead align at book level with an explicit Ethiopian-vs-Charles section concordance table or clear UI banner when switching languages mid-chapter.

### 4.4 Honest 3-Tier Audio Strategy
1. **Tier 1 — Real Human Audio (Stream + Offline Chapter Cache):**
   - **English (81 books):** `eBible.org eng-webbe/mp3/` (`1,402` PD MP3s across `81` books, incl. `15` Deuterocanon + `eng-webbe_056_Psalm151.mp3`) + LibriVox `Jubilees` (`50` MP3s) + Archive `1 Enoch` (`24` MP3s).
   - **Amharic (66 books):** `Wordproject audio/17/{book}/{ch}.mp3` (`1,189` MP3s, unpadded book IDs) for lightweight per-chapter streaming; for **Mezmure Dawit**, also support `yonatannnn` R2 M4A (`141.5 MB` with `Accept-Ranges: bytes`) for single-download offline Dawit mode.
   - **Ge'ez Chants:** `ethiopianorthodox.org` MP3s (Qiddase `43` MP3s, Misbak `771` MP3s + `122` WMAs, Passion Friday `19` MP3s + `2` WMAs, Seatat MP3/WMA) + `tecleet` `begena.mp3` & `mezmur/*.mp3`. Legacy **`.wma`** files (`122` Misbak `.wma` tracks, `wudasemarzema.html`, Evening Prayer, Seatat/Passion `.wma` tracks) **cannot play directly in browser/iOS Safari** — pre-transcode to MP3/AAC (`ffmpeg`) on Firebase Storage if authorized/hosted.
2. **Tier 2 — Pre-Synthesized Neural TTS Fallback (Amharic & English Gaps):**
   - Verified **Microsoft Neural voices `am-ET-MekdesNeural` / `am-ET-AmehaNeural`** (available via Azure AI Speech; Google Cloud TTS also supports `am-ET`) can pre-generate static chapter MP3s during build for **Amharic Deuterocanonicals (15–17 books)**, **Senkessar/Seatat Amharic**, and **English 1–3 Meqabyan / 4 Baruch**.
   - **UI Requirement:** Clearly badge these tracks **`"AI Read-Aloud"`** (distinct from `"Human Recording"`).
3. **Tier 3 — Honest Ge'ez Audio Handling:**
   - **No Ge'ez TTS voice exists** in Azure/Edge, Google Cloud, macOS `say`, iOS, or Android.
   - **Never feed Ge'ez text silently to an English or misconfigured voice.** For Bible chapters without Ge'ez chant recordings, display **"Ge'ez audio unavailable — Listen in Amharic / English"** with a 1-tap audio-language switch, and surface real Ge'ez Zema chants wherever Misbak, Qiddase, or Weddase Maryam recordings exist.
