import { cp, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gregorianToEthiopian } from '@biblevdawit/core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(__dirname, '..');
const webDistDir = path.resolve(mobileDir, '../web/dist');
const outBundleDir = path.resolve(mobileDir, 'web-bundle');

async function exists(targetPath) {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function copyIfExists(src, dest) {
  if (!(await exists(src))) return false;
  await mkdir(path.dirname(dest), { recursive: true });
  await cp(src, dest, { recursive: true, force: true });
  return true;
}

async function folderSizeBytes(dir) {
  let total = 0;
  if (!(await exists(dir))) return 0;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      total += await folderSizeBytes(full);
    } else if (entry.isFile()) {
      const s = await stat(full);
      total += s.size;
    }
  }
  return total;
}

async function main() {
  if (!(await exists(webDistDir))) {
    throw new Error(`Missing built web bundle at ${webDistDir}. Build apps/web before syncing mobile.`);
  }

  await rm(outBundleDir, { recursive: true, force: true });
  await mkdir(outBundleDir, { recursive: true });

  // Copy core PWA assets (HTML, JS/CSS bundles, fonts, icons, SW), skipping bulky full-canon /data/ and /audio/.
  const topEntries = await readdir(webDistDir, { withFileTypes: true });
  for (const entry of topEntries) {
    if (entry.name === 'data' || entry.name === 'audio') continue;
    await cp(path.join(webDistDir, entry.name), path.join(outBundleDir, entry.name), {
      recursive: true,
      force: true
    });
  }

  const dataSrc = path.join(webDistDir, 'data', 'v1');
  const dataDest = path.join(outBundleDir, 'data', 'v1');
  const audioSrc = path.join(webDistDir, 'audio');
  const audioDest = path.join(outBundleDir, 'audio');

  const today = gregorianToEthiopian(new Date());
  const monthStr = String(today.month);
  const bundledItems = [];

  const starterDataPaths = [
    'manifest.json',
    'crosswalks',
    'books/PSA',
    'books/PS2',
    'audio/PSA.json',
    'audio/PS2.json',
    'liturgy/wudase.json',
    'liturgy/misbak-366.json',
    'liturgy/seatat.json',
    'liturgy/melkaa/index.json',
    'liturgy/companions.json',
    `liturgy/gitsawe/${monthStr}.json`,
    `liturgy/senkessar/${monthStr}.json`
  ];

  for (const rel of starterDataPaths) {
    const copied = await copyIfExists(path.join(dataSrc, rel), path.join(dataDest, rel));
    if (copied) bundledItems.push(`data/v1/${rel}`);
  }

  if (await copyIfExists(path.join(audioSrc, 'begena.mp3'), path.join(audioDest, 'begena.mp3'))) {
    bundledItems.push('audio/begena.mp3');
  }

  await mkdir(dataDest, { recursive: true });
  await writeFile(
    path.join(dataDest, 'bundled-packs.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        ethiopianMonth: today.month,
        ethiopianMonthName: today.monthInfo.en,
        bundledItems
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  const totalBytes = await folderSizeBytes(outBundleDir);
  console.log(
    `[mobile:sync-corpus] Synced ${bundledItems.length} starter offline items into web-bundle (${(totalBytes / (1024 * 1024)).toFixed(2)} MB total)`
  );
}

main().catch((err) => {
  console.error('[mobile:sync-corpus] Failed:', err);
  process.exit(1);
});
