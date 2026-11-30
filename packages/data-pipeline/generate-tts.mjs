#!/usr/bin/env node
/**
 * Build-time Tier 2 Neural TTS pre-generator for BIBLEVDAWIT.
 *
 * Pre-synthesizes MP3 audio ONLY for real English / Amharic Tier-2 gaps
 * (e.g. Amharic Deuterocanonical/Ethiopic books, English 1-3 Meqabyan & 4 Baruch,
 * and Amharic Senkessar/Seatat) via official Azure AI Speech or Google Cloud TTS APIs.
 *
 * STRICT GUARDRAIL: NEVER synthesizes Ge'ez (`gez`) text with Amharic/English voices.
 *
 * Usage:
 *   node generate-tts.mjs --dry-run
 *   AZURE_SPEECH_KEY=... AZURE_SPEECH_REGION=eastus node generate-tts.mjs --provider azure --limit 20
 *   GOOGLE_TTS_API_KEY=... node generate-tts.mjs --provider gcp --limit 20
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const DATA_DIR = path.join(ROOT, "apps/web/public/data/v1");
const DEFAULT_OUT_DIR = path.join(ROOT, ".cache/tts");

const VOICES = {
  am: {
    azure: process.env.AZURE_AM_VOICE || "am-ET-MekdesNeural",
    gcp: { languageCode: "am-ET", name: "am-ET-Wavenet-A" },
  },
  en: {
    azure: process.env.AZURE_EN_VOICE || "en-US-AndrewMultilingualNeural",
    gcp: { languageCode: "en-US", name: "en-US-Neural2-D" },
  },
};

function parseArgs(argv) {
  const args = {
    provider: "azure",
    dryRun: false,
    limit: 50,
    outDir: DEFAULT_OUT_DIR,
    canon: "",
    lang: "",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--provider" && argv[i + 1]) args.provider = argv[++i];
    else if (a === "--limit" && argv[i + 1]) args.limit = Number(argv[++i]);
    else if (a === "--out-dir" && argv[i + 1]) args.outDir = path.resolve(argv[++i]);
    else if (a === "--canon" && argv[i + 1]) args.canon = argv[++i].toUpperCase();
    else if (a === "--lang" && argv[i + 1]) args.lang = argv[++i].toLowerCase();
  }
  return args;
}

function escapeXml(str) {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function chunkText(text, maxChars = 4200) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return [clean];
  const chunks = [];
  let cursor = 0;
  while (cursor < clean.length) {
    let end = Math.min(cursor + maxChars, clean.length);
    if (end < clean.length) {
      const splitAt = Math.max(
        clean.lastIndexOf("።", end),
        clean.lastIndexOf(".", end),
        clean.lastIndexOf(" ", end)
      );
      if (splitAt > cursor + 200) end = splitAt + 1;
    }
    chunks.push(clean.slice(cursor, end).trim());
    cursor = end;
  }
  return chunks.filter(Boolean);
}

async function synthesizeAzure(text, lang) {
  const key = process.env.AZURE_SPEECH_KEY;
  const region = process.env.AZURE_SPEECH_REGION;
  if (!key || !region) {
    throw new Error("Missing AZURE_SPEECH_KEY or AZURE_SPEECH_REGION environment variable.");
  }
  const voice = VOICES[lang].azure;
  const xmlLang = lang === "am" ? "am-ET" : "en-US";
  const chunks = chunkText(text, 3500);
  const buffers = [];
  for (const part of chunks) {
    const ssml = `<speak version="1.0" xml:lang="${xmlLang}"><voice name="${voice}">${escapeXml(
      part
    )}</voice></speak>`;
    const res = await fetch(
      `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": key,
          "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
          "User-Agent": "BIBLEVDAWIT-DataPipeline",
        },
        body: ssml,
      }
    );
    if (!res.ok) {
      throw new Error(`Azure Speech HTTP ${res.status}: ${await res.text()}`);
    }
    buffers.push(Buffer.from(await res.arrayBuffer()));
  }
  return Buffer.concat(buffers);
}

async function synthesizeGcp(text, lang) {
  const key = process.env.GOOGLE_TTS_API_KEY;
  if (!key) {
    throw new Error("Missing GOOGLE_TTS_API_KEY environment variable.");
  }
  const voiceCfg = VOICES[lang].gcp;
  const chunks = chunkText(text, 4000);
  const buffers = [];
  for (const part of chunks) {
    const res = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { text: part },
          voice: voiceCfg,
          audioConfig: { audioEncoding: "MP3", speakingRate: 0.96 },
        }),
      }
    );
    if (!res.ok) {
      throw new Error(`Google Cloud TTS HTTP ${res.status}: ${await res.text()}`);
    }
    const payload = await res.json();
    buffers.push(Buffer.from(payload.audioContent, "base64"));
  }
  return Buffer.concat(buffers);
}

function findTtsTargets(args) {
  const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "manifest.json"), "utf8"));
  const targets = [];

  for (const book of manifest.books) {
    if (args.canon && book.canonId !== args.canon) continue;
    const audioPath = path.join(DATA_DIR, "audio", `${book.canonId}.json`);
    if (!fs.existsSync(audioPath)) continue;
    const audioPayload = JSON.parse(fs.readFileSync(audioPath, "utf8"));

    for (const chEntry of audioPayload.chapters || []) {
      const chPath = path.join(DATA_DIR, "books", book.canonId, `${chEntry.chapter}.json`);
      if (!fs.existsSync(chPath)) continue;
      const chPayload = JSON.parse(fs.readFileSync(chPath, "utf8"));

      for (const track of chEntry.tracks || []) {
        if (track.lang === "gez") {
          // Tier 3 invariant: never fake Ge'ez audio with TTS.
          continue;
        }
        if (track.tier !== "tts") continue;
        if (args.lang && track.lang !== args.lang) continue;
        const lines = (chPayload.verses || [])
          .map((v) => v[track.lang])
          .filter(Boolean);
        if (lines.length === 0) continue;

        targets.push({
          canonId: book.canonId,
          chapter: chEntry.chapter,
          lang: track.lang,
          outFile: path.join(args.outDir, track.lang, book.canonId, `${chEntry.chapter}.mp3`),
          text: lines.join(" "),
        });
      }
    }
  }
  return targets;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.lang === "gez") {
    console.error("Refusing TTS for lang=gez: Ge'ez has no neural TTS voice (Tier 3 honest Text Only).");
    process.exit(1);
  }
  if (!fs.existsSync(path.join(DATA_DIR, "manifest.json"))) {
    console.error(`Missing built corpus at ${DATA_DIR}/manifest.json. Run build first.`);
    process.exit(1);
  }

  const targets = findTtsTargets(args);
  const byLang = targets.reduce((acc, t) => {
    acc[t.lang] = (acc[t.lang] || 0) + 1;
    return acc;
  }, {});

  console.log(`Found ${targets.length} eligible Tier-2 TTS chapters:`, byLang);
  if (args.dryRun) {
    console.log("Sample Tier-2 targets:", targets.slice(0, 10).map(({ canonId, chapter, lang, outFile }) => ({ canonId, chapter, lang, outFile })));
    return;
  }

  const selected = targets.slice(0, args.limit);
  let generated = 0;
  for (const job of selected) {
    if (fs.existsSync(job.outFile) && fs.statSync(job.outFile).size > 0) continue;
    fs.mkdirSync(path.dirname(job.outFile), { recursive: true });
    const mp3 =
      args.provider === "gcp"
        ? await synthesizeGcp(job.text, job.lang)
        : await synthesizeAzure(job.text, job.lang);
    fs.writeFileSync(job.outFile, mp3);
    generated += 1;
    console.log(`Synthesized ${job.canonId} ${job.chapter} (${job.lang}) -> ${job.outFile} (${mp3.length} B)`);
  }
  console.log(`Done. Synthesized ${generated} new MP3 files.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
