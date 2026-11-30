/// <reference lib="webworker" />
import { normalizeEthiopic, tokenizeSearchQuery } from '@biblevdawit/core';
import type { LangCode, SearchEntry, SearchHit, SearchManifest, SearchShard } from '@biblevdawit/core';
import { fetchDataWithFallback, parseJsonResponse } from '../lib/remoteData';

type WorkerRequest =
  | { type: 'init'; langs?: LangCode[]; nativeFallback?: boolean }
  | { type: 'search'; requestId: number; query: string; langs: LangCode[]; limit?: number; nativeFallback?: boolean };

type WorkerResponse =
  | { type: 'ready'; docCount: number }
  | { type: 'progress'; loadedShards: number; totalShards: number }
  | { type: 'results'; requestId: number; query: string; hits: SearchHit[]; elapsedMs: number }
  | { type: 'error'; message: string };

interface IndexedRow extends SearchEntry {
  lang: LangCode;
  normLower: string;
}

const loadedShards = new Set<string>();
const inflightShards = new Map<string, Promise<void>>();
const indexedRows: IndexedRow[] = [];
let manifestPromise: Promise<SearchManifest> | null = null;
let workerNativeFallback = false;

async function getSearchManifest(): Promise<SearchManifest> {
  if (!manifestPromise) {
    manifestPromise = fetchDataWithFallback('search/manifest.json', {
      nativeFallback: workerNativeFallback
    }).then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status} loading search manifest`);
      return parseJsonResponse<SearchManifest>(res, 'search/manifest.json');
    });
  }
  return manifestPromise;
}

async function ensureLangShardsLoaded(langs: LangCode[]): Promise<void> {
  const manifest = await getSearchManifest();
  const targetShards = manifest.shards.filter((s) => langs.includes(s.lang) && !loadedShards.has(s.id));
  if (targetShards.length === 0) return;

  let loadedCount = 0;
  for (const shardMeta of targetShards) {
    if (loadedShards.has(shardMeta.id)) {
      loadedCount++;
      continue;
    }
    let pending = inflightShards.get(shardMeta.id);
    if (!pending) {
      pending = (async () => {
        const res = await fetchDataWithFallback(shardMeta.path.replace(/^\/+/, ''), {
          nativeFallback: workerNativeFallback
        });
        if (res.ok) {
          const shard = await parseJsonResponse<SearchShard>(res, shardMeta.path);
          if (!loadedShards.has(shardMeta.id)) {
            for (const entry of shard.entries) {
              const normLower = normalizeEthiopic(entry.normalized || entry.text).toLowerCase();
              indexedRows.push({
                ...entry,
                lang: shard.lang,
                normLower
              });
            }
            loadedShards.add(shardMeta.id);
          }
        }
      })().finally(() => {
        inflightShards.delete(shardMeta.id);
      });
      inflightShards.set(shardMeta.id, pending);
    }
    await pending;
    loadedCount++;
    self.postMessage({
      type: 'progress',
      loadedShards: loadedCount,
      totalShards: targetShards.length
    } satisfies WorkerResponse);
  }

  self.postMessage({ type: 'ready', docCount: indexedRows.length } satisfies WorkerResponse);
}

function scoreMatch(row: IndexedRow, tokens: string[], rawPhraseNorm: string): number {
  let score = 0;
  for (const tok of tokens) {
    if (!row.normLower.includes(tok)) {
      return 0;
    }
    // Exact word boundary or start boost
    if (row.normLower.startsWith(tok)) score += 3;
    else if (row.normLower.includes(` ${tok}`)) score += 2;
    else score += 1;
  }
  if (rawPhraseNorm.length >= 3 && row.normLower.includes(rawPhraseNorm)) {
    score += 5;
  }
  return score;
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  void (async () => {
    const msg = event.data;
    if (typeof msg.nativeFallback === 'boolean') {
      workerNativeFallback = msg.nativeFallback;
    }
    try {
      if (msg.type === 'init') {
        await ensureLangShardsLoaded(msg.langs ?? ['en', 'am', 'gez']);
        self.postMessage({ type: 'ready', docCount: indexedRows.length } satisfies WorkerResponse);
        return;
      }

      if (msg.type === 'search') {
        const t0 = performance.now();
        const langs = msg.langs.length > 0 ? msg.langs : (['en', 'am', 'gez'] as LangCode[]);
        await ensureLangShardsLoaded(langs);

        const tokens = tokenizeSearchQuery(msg.query);
        if (tokens.length === 0) {
          self.postMessage({
            type: 'results',
            requestId: msg.requestId,
            query: msg.query,
            hits: [],
            elapsedMs: performance.now() - t0
          } satisfies WorkerResponse);
          return;
        }

        const phraseNorm = normalizeEthiopic(msg.query.toLowerCase(), { stripPunctuation: true });
        const limit = msg.limit ?? 60;
        const langSet = new Set(langs);
        const matches: SearchHit[] = [];

        for (const row of indexedRows) {
          if (!langSet.has(row.lang)) continue;
          const score = scoreMatch(row, tokens, phraseNorm);
          if (score > 0) {
            matches.push({
              canonId: row.canonId,
              chapter: row.chapter,
              verseKey: row.verseKey,
              lang: row.lang,
              snippet: row.text,
              score
            });
          }
        }

        matches.sort((a, b) => b.score - a.score);
        self.postMessage({
          type: 'results',
          requestId: msg.requestId,
          query: msg.query,
          hits: matches.slice(0, limit),
          elapsedMs: Math.round(performance.now() - t0)
        } satisfies WorkerResponse);
      }
    } catch (err) {
      self.postMessage({
        type: 'error',
        message: err instanceof Error ? err.message : 'Search worker error'
      } satisfies WorkerResponse);
    }
  })();
});
