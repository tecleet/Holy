#!/usr/bin/env node
/**
 * Standalone CI & build-time corpus verifier for /apps/web/public/data/v1/.
 *
 * Verifies:
 * 1. Valid JSON across EVERY file under apps/web/public/data/v1/
 * 2. Zero Unicode replacement characters (\uFFFD) anywhere in emitted JSON
 * 3. Non-empty chapters and verses across every referenced book & liturgy asset
 * 4. Genesis chapters 1 & 7 present in all available languages + Gen 7:2-3 merged row check
 * 5. 1-3 Meqabyan (1MEQ..3MEQ) titles fixed (NEVER "Maccabees")
 * 6. Psalm 151 (PS2), Dawit/Enoch-Jubilees crosswalks, liturgy modules, and search shards present & valid
 * 7. Ge'ez audio never mislabeled as human/tts when unavailable
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const DATA_DIR = path.join(ROOT, "apps/web/public/data/v1");
const AUDIO_DIR = path.join(ROOT, "apps/web/public/audio");

const ALLOWED_SECTIONS = new Set([
  "pentateuch",
  "historical",
  "wisdom",
  "major_prophets",
  "minor_prophets",
  "deuterocanon_ot",
  "gospels",
  "acts",
  "pauline",
  "general_epistles",
  "revelation",
  "deuterocanon_nt",
]);

function walkJsonFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkJsonFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".json")) {
      results.push(full);
    }
  }
  return results.sort();
}

function assert(cond, msg) {
  if (!cond) {
    throw new Error(msg);
  }
}

function main() {
  assert(fs.existsSync(DATA_DIR), `Missing corpus directory: ${DATA_DIR}`);
  const manifestPath = path.join(DATA_DIR, "manifest.json");
  assert(fs.existsSync(manifestPath), `Missing manifest.json at ${manifestPath}`);

  // 1. Validate EVERY .json file parses and has zero \uFFFD
  const allJsonFiles = walkJsonFiles(DATA_DIR);
  assert(allJsonFiles.length > 0, "No JSON files found under data/v1");

  let totalBytes = 0;
  for (const filePath of allJsonFiles) {
    const raw = fs.readFileSync(filePath, "utf8");
    totalBytes += Buffer.byteLength(raw, "utf8");
    assert(!raw.includes("\ufffd"), `Found U+FFFD replacement character in ${path.relative(ROOT, filePath)}`);
    JSON.parse(raw);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const isFull = manifest.profile === "full-nc";
  assert(Array.isArray(manifest.books) && manifest.books.length >= 66, "manifest.books must have >= 66 books");
  assert(manifest.canons && Array.isArray(manifest.canons["protestant-66"]), "manifest.canons missing protestant-66");
  assert(manifest.canons && Array.isArray(manifest.canons["narrow-81"]), "manifest.canons missing narrow-81");
  assert(manifest.canons && Array.isArray(manifest.canons["broad-81"]), "manifest.canons missing broad-81");

  let totalVerseRows = 0;
  let totalChapterFiles = 0;
  const booksById = new Map();

  for (const book of manifest.books) {
    assert(ALLOWED_SECTIONS.has(book.section), `Invalid section ${book.section} on ${book.canonId}`);
    assert(/^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/.test(book.canonId), `Invalid canonId format: ${book.canonId}`);
    booksById.set(book.canonId, book);

    // Fix check: 1-3 Meqabyan must NEVER carry Maccabees label and must match EPUB chapters cleanly
    if (["1MEQ", "2MEQ", "3MEQ"].includes(book.canonId)) {
      const titleCombo = `${book.titles?.en || ""} ${book.titles?.am || ""} ${book.titles?.gez || ""}`.toLowerCase();
      assert(!titleCombo.includes("maccab"), `${book.canonId} still mentions Maccabees: ${book.titles?.en}`);
      assert(titleCombo.includes("meqabyan"), `${book.canonId} missing Meqabyan title: ${book.titles?.en}`);
      assert(book.languages?.en === true, `${book.canonId} missing English Meqabyan translation`);
    }
    if (book.canonId === "2MEQ") {
      assert(book.chapterCountsByLang?.en === 21, `2MEQ EN chapters expected 21, got ${book.chapterCountsByLang?.en}`);
    }
    if (book.canonId === "3MEQ") {
      assert(book.chapterCountsByLang?.en === 10, `3MEQ EN chapters expected 10, got ${book.chapterCountsByLang?.en}`);
    }

    const bookDir = path.join(DATA_DIR, "books", book.canonId);
    assert(fs.existsSync(bookDir), `Missing book directory for ${book.canonId}`);
    const chFiles = fs.readdirSync(bookDir).filter((f) => f.endsWith(".json"));
    assert(chFiles.length > 0, `Book ${book.canonId} has 0 chapter JSON files`);

    for (const f of chFiles) {
      const ch = JSON.parse(fs.readFileSync(path.join(bookDir, f), "utf8"));
      assert(ch.canonId === book.canonId, `Chapter canonId mismatch in ${book.canonId}/${f}`);
      assert(Array.isArray(ch.verses) && ch.verses.length > 0, `Empty verses in ${book.canonId}/${f}`);
      for (const v of ch.verses) {
        assert(Boolean(v.en || v.am || v.gez), `Verse ${book.canonId} ${ch.chapter}:${v.key} has no text in any language`);
      }
      totalVerseRows += ch.verses.length;
      totalChapterFiles += 1;
    }

    // Audio contract check
    const audioPath = path.join(DATA_DIR, "audio", `${book.canonId}.json`);
    assert(fs.existsSync(audioPath), `Missing audio metadata at audio/${book.canonId}.json`);
    const audioPayload = JSON.parse(fs.readFileSync(audioPath, "utf8"));
    for (const ac of audioPayload.chapters || []) {
      for (const tr of ac.tracks || []) {
        if (tr.lang === "gez" && tr.tier === "tts") {
          throw new Error(`Forbidden Tier-2 TTS assigned to Ge'ez in ${book.canonId} ch ${ac.chapter}`);
        }
      }
    }
  }

  // 2. Genesis 1 & 7 check across all available languages
  const genMeta = booksById.get("GEN");
  assert(genMeta, "Missing GEN in manifest");
  for (const chNum of [1, 7]) {
    const chPath = path.join(DATA_DIR, "books/GEN", `${chNum}.json`);
    assert(fs.existsSync(chPath), `Missing GEN chapter ${chNum}`);
    const genCh = JSON.parse(fs.readFileSync(chPath, "utf8"));
    assert(genCh.verses.some((v) => Boolean(v.en)), `GEN ch ${chNum} missing English`);
    if (isFull) {
      assert(genCh.verses.some((v) => Boolean(v.am)), `GEN ch ${chNum} missing Amharic`);
      assert(genCh.verses.some((v) => Boolean(v.gez)), `GEN ch ${chNum} missing Ge'ez`);
    }
    if (chNum === 7 && isFull) {
      const merged23 = genCh.verses.find((v) => Array.isArray(v.merged) && v.merged.includes(2) && v.merged.includes(3));
      assert(merged23, "GEN ch 7 must preserve Amharic Gen 7:2-3 merged verse span");
    }
  }

  // 3. Judges 5 completeness check in full-nc (ensure we didn't emit truncated 1-verse henaorth16 JDG 5!)
  if (isFull) {
    const jdg5 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "books/JDG/5.json"), "utf8"));
    const amCount = jdg5.verses.filter((v) => Boolean(v.am)).length;
    assert(amCount >= 28, `JDG 5 Amharic appears truncated (found only ${amCount} verses)`);
  }

  // 3b. Verify 1MEQ, 2MEQ, 3MEQ, BAR, LJE, and MAN completeness
  if (isFull) {
    const meq1Ch1 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "books/1MEQ/1.json"), "utf8"));
    assert(meq1Ch1.verses.some((v) => Boolean(v.en)), "1MEQ ch 1 missing Wikisource EN translation");
    const man1 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "books/MAN/1.json"), "utf8"));
    assert(
      man1.verses.some((v) => Boolean(v.gez)) &&
        man1.verses.some((v) => Boolean(v.am)) &&
        man1.verses.some((v) => Boolean(v.en)),
      "MAN (Prayer of Manasseh) must be trilingual (GEZ + AM + EN)"
    );
    const bar1 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "books/BAR/1.json"), "utf8"));
    assert(bar1.verses.some((v) => Boolean(v.gez)), "BAR ch 1 missing Ge'ez text");
    const lje1 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "books/LJE/1.json"), "utf8"));
    assert(lje1.verses.some((v) => Boolean(v.gez)), "LJE ch 1 missing Ge'ez text");
  }
  const meq2Ch1 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "books/2MEQ/1.json"), "utf8"));
  assert(meq2Ch1.verses.length === 13, `2MEQ ch 1 expected 13 verses, got ${meq2Ch1.verses.length}`);
  assert(meq2Ch1.verses[0].en?.includes("Maqabis"), `2MEQ ch 1:1 EN text mismatch: ${meq2Ch1.verses[0].en}`);
  const meq3Ch1 = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "books/3MEQ/1.json"), "utf8"));
  assert(meq3Ch1.verses.length === 24 && Boolean(meq3Ch1.verses[0].en), "3MEQ ch 1 missing aligned EN verses");

  // 4. Psalm 151 (PS2) & Crosswalks checks
  const ps2 = booksById.get("PS2");
  assert(ps2 && ps2.chapters === 1, "PS2 (Psalm 151) missing or invalid chapter count");
  const ps2Audio = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "audio/PS2.json"), "utf8"));
  assert(
    ps2Audio.chapters[0].tracks.some((t) => t.lang === "en" && t.tier === "human" && t.url?.includes("Psalm151.mp3")),
    "PS2 audio missing eBible eng-webbe_056_Psalm151.mp3"
  );

  const psCw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "crosswalks/psalms.json"), "utf8"));
  assert(Array.isArray(psCw.chapters) && psCw.chapters.length === 151, "crosswalks/psalms.json must cover 151 chapters");
  const ejCw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "crosswalks/enoch-jubilees.json"), "utf8"));
  assert(ejCw.enoch?.ranges?.length >= 5 && ejCw.jubilees?.ranges?.length >= 4, "crosswalks/enoch-jubilees.json incomplete");

  // 5. Liturgy verification
  const wudase = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "liturgy/wudase.json"), "utf8"));
  assert(wudase.sections?.monday?.content?.en && wudase.sections?.monday?.content?.gez, "Wudase monday missing EN/GEZ");
  const misbak = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "liturgy/misbak-366.json"), "utf8"));
  assert(Array.isArray(misbak.days) && misbak.days.length === 366, `misbak-366 must have 366 days, found ${misbak.days?.length}`);
  const seatat = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "liturgy/seatat.json"), "utf8"));
  assert(Array.isArray(seatat.hours) && seatat.hours.length > 0, "seatat.json hours empty");
  const melkaaIdx = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "liturgy/melkaa/index.json"), "utf8"));
  assert(melkaaIdx.entries.length === 32, `Expected 32 Melka'a prayers, found ${melkaaIdx.entries.length}`);
  for (const mEntry of melkaaIdx.entries) {
    const mData = JSON.parse(fs.readFileSync(path.join(DATA_DIR, mEntry.path), "utf8"));
    assert(Array.isArray(mData.stanzas) && mData.stanzas.length > 0, `Empty stanzas in ${mEntry.path}`);
  }

  let gitsaweDays = 0;
  let senkessarDays = 0;
  for (let m = 1; m <= 13; m++) {
    const gMonth = JSON.parse(fs.readFileSync(path.join(DATA_DIR, `liturgy/gitsawe/${m}.json`), "utf8"));
    const sMonth = JSON.parse(fs.readFileSync(path.join(DATA_DIR, `liturgy/senkessar/${m}.json`), "utf8"));
    assert(gMonth.days.length > 0 && sMonth.days.length > 0, `Empty month ${m} in gitsawe/senkessar`);
    assert(sMonth.days.some((d) => Boolean(d.en)), `Missing English Senkessar in month ${m}`);
    gitsaweDays += gMonth.days.length;
    senkessarDays += sMonth.days.length;
  }
  assert(gitsaweDays === 366, `Expected 366 Gitsawe days, got ${gitsaweDays}`);
  assert(senkessarDays === 366, `Expected 366 Senkessar days, got ${senkessarDays}`);

  const companions = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "liturgy/companions.json"), "utf8"));
  assert(companions.companions?.length === 4, "liturgy/companions.json must contain 4 companion modules");
  const haymanote = companions.companions.find((c) => c.id === "haymanote_abew");
  assert(haymanote?.pdfs?.length >= 10 && haymanote.pdfs.every((p) => p.url.endsWith(".pdf")), "haymanote_abew must link directly to PDFs");
  for (const deadToken of [
    "haimanoteabew.html",
    "08qalsegalebese.wma",
    "01aatebtogeneu.wma",
    "08%20-%20zemiazia/5%20-%203%20zenegh.mp3",
    "08%20-%20zemiazia/7%20-%204%20zenegh.mp3",
    "08%20-%20zemiazia/9%20-%205%20zenegh.mp3",
    "09%20-%20zeginbot/7%20-%204%20zenegh.mp3",
    "09%20-%20zeginbot/9%20-%205%20zenegh.mp3",
  ]) {
    const liturgyBlob = [
      fs.readFileSync(path.join(DATA_DIR, "liturgy/companions.json"), "utf8"),
      fs.readFileSync(path.join(DATA_DIR, "liturgy/seatat.json"), "utf8"),
      fs.readFileSync(path.join(DATA_DIR, "liturgy/misbak-366.json"), "utf8"),
    ].join("\n");
    assert(!liturgyBlob.includes(deadToken), `Dead 404 URL token ${deadToken} found in liturgy outputs`);
  }

  // 6. Search shards verification
  const searchManifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "search/manifest.json"), "utf8"));
  assert(searchManifest.shards?.length > 0, "No search shards emitted");
  let totalSearchDocs = 0;
  for (const shard of searchManifest.shards) {
    const sPath = path.join(DATA_DIR, shard.path);
    assert(fs.existsSync(sPath), `Missing search shard ${shard.path}`);
    const sData = JSON.parse(fs.readFileSync(sPath, "utf8"));
    assert(sData.entries.length === shard.docCount && sData.entries.length > 0, `Shard ${shard.id} count mismatch`);
    totalSearchDocs += sData.entries.length;
  }

  // 7. First-party audio check
  assert(fs.existsSync(path.join(AUDIO_DIR, "begena.mp3")), "Missing apps/web/public/audio/begena.mp3");

  const mb = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(
    JSON.stringify(
      {
        status: "PASS",
        profile: manifest.profile,
        totalJsonFiles: allJsonFiles.length,
        totalBytes,
        totalMegabytes: Number(mb),
        books: manifest.books.length,
        canons: {
          protestant66: manifest.canons["protestant-66"].length,
          narrow81: manifest.canons["narrow-81"].length,
          broad81: manifest.canons["broad-81"].length,
        },
        chapters: totalChapterFiles,
        verseRows: totalVerseRows,
        liturgyDays: { gitsawe: gitsaweDays, senkessar: senkessarDays, misbak: misbak.days.length },
        melkaaCount: melkaaIdx.entries.length,
        searchShards: searchManifest.shards.length,
        searchEntries: totalSearchDocs,
      },
      null,
      2
    )
  );
}

main();
