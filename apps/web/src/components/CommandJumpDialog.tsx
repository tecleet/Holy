import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Grid3X3, Search, Sparkles, X } from 'lucide-react';
import {
  DAWIT_SEVEN_DAY_DIVISIONS,
  EOTC_CANON_REGISTRY,
  getTodayWorshipSummary,
  parseSmartReference,
  toGeezNumeral,
  type LangCode,
  type Manifest,
  type ParsedReference,
  type SearchHit
} from '@biblevdawit/core';
import { attachDialogLightDismissFallback } from '../lib/polyfills';
import { isCapacitorNative } from '../lib/remoteData';

export type JumpDialogTab = 'jump' | 'dawit' | 'search';

interface CommandJumpDialogProps {
  open: boolean;
  initialTab: JumpDialogTab;
  onClose: () => void;
  manifest: Manifest | null;
  geezNumerals: boolean;
  onNavigateScripture: (canonId: string, chapter: number, verse?: number, highlightQuery?: string) => void;
  onNavigateLiturgy: (target: string, options?: { dayKey?: string; month?: number; day?: number }) => void;
}

export function CommandJumpDialog({
  open,
  initialTab,
  onClose,
  manifest,
  geezNumerals,
  onNavigateScripture,
  onNavigateLiturgy
}: CommandJumpDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestSeqRef = useRef(0);

  const [tab, setTab] = useState<JumpDialogTab>(initialTab);
  const [query, setQuery] = useState('');
  const [searchLangs, setSearchLangs] = useState<LangCode[]>(['en', 'am', 'gez']);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [shardProgress, setShardProgress] = useState<{ loaded: number; total: number } | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const today = useMemo(() => getTodayWorshipSummary(), []);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const cleanupLightDismiss = attachDialogLightDismissFallback(dialog, onClose);
    const onNativeClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', onNativeClose);

    return () => {
      cleanupLightDismiss();
      dialog.removeEventListener('close', onNativeClose);
    };
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close('');
    }
  }, [open]);

  // Lazily spin up dedicated search Web Worker when Search tab or search action runs
  const ensureWorker = () => {
    if (!workerRef.current) {
      const worker = new Worker(new URL('../workers/search.worker.ts', import.meta.url), {
        type: 'module'
      });
      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data as
          | { type: 'progress'; loadedShards: number; totalShards: number }
          | { type: 'ready'; docCount: number }
          | { type: 'results'; requestId: number; hits: SearchHit[]; elapsedMs: number }
          | { type: 'error'; message: string };
        if (msg.type === 'progress') {
          setShardProgress({ loaded: msg.loadedShards, total: msg.totalShards });
        } else if (msg.type === 'ready') {
          setShardProgress(null);
        } else if (msg.type === 'results') {
          if (msg.requestId === requestSeqRef.current) {
            setHits(msg.hits);
            setElapsedMs(msg.elapsedMs);
            setSearchLoading(false);
          }
        } else if (msg.type === 'error') {
          setSearchError(msg.message);
          setSearchLoading(false);
        }
      };
      workerRef.current = worker;
    }
    return workerRef.current;
  };

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const parsed: ParsedReference = useMemo(() => parseSmartReference(query), [query]);

  const fuzzyBookSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const books = manifest?.books ?? EOTC_CANON_REGISTRY;
    return books
      .filter(
        (b) =>
          b.canonId.toLowerCase().includes(q) ||
          b.titles.en.toLowerCase().includes(q) ||
          b.titles.am.toLowerCase().includes(q) ||
          b.titles.gez.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [query, manifest]);

  const runWorkerSearch = (searchText: string) => {
    const clean = searchText.trim();
    if (!clean) {
      setHits([]);
      return;
    }
    setSearchError(null);
    setSearchLoading(true);
    const reqId = ++requestSeqRef.current;
    const worker = ensureWorker();
    worker.postMessage({
      type: 'search',
      requestId: reqId,
      query: clean,
      langs: searchLangs,
      limit: 60,
      nativeFallback: isCapacitorNative()
    });
  };

  useEffect(() => {
    if (tab !== 'search') return;
    const timer = window.setTimeout(() => {
      if (query.trim().length >= 2) {
        runWorkerSearch(query);
      } else {
        setHits([]);
      }
    }, 140);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, tab, searchLangs]);

  const executeParsed = (ref: ParsedReference) => {
    if (ref.kind === 'scripture') {
      onNavigateScripture(ref.canonId, ref.chapter, ref.verseStart);
      dialogRef.current?.close('');
      return;
    }
    if (ref.kind === 'liturgy') {
      onNavigateLiturgy(ref.target, {
        dayKey: ref.dayKey,
        month: ref.month,
        day: ref.day
      });
      dialogRef.current?.close('');
      return;
    }
    setTab('search');
    runWorkerSearch(ref.query);
  };

  const toggleSearchLang = (lang: LangCode) => {
    setSearchLangs((prev) => {
      if (prev.includes(lang)) {
        return prev.length === 1 ? prev : prev.filter((l) => l !== lang);
      }
      return [...prev, lang];
    });
  };

  const bookMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const b of manifest?.books ?? EOTC_CANON_REGISTRY) {
      m.set(b.canonId, b.titles.en);
    }
    return m;
  }, [manifest]);

  return (
    <dialog
      ref={dialogRef}
      id="jump-dialog"
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="jump-title"
    >
      <div className="flex flex-col max-h-[84dvh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
          <h1 id="jump-title" className="text-base font-bold flex items-center gap-2">
            <Search className="h-4 w-4 text-[var(--accent-crimson)]" aria-hidden="true" />
            <span>Instant Command Jump &amp; Search</span>
          </h1>
          <button
            type="button"
            className="toolbar-btn px-2.5"
            aria-label="Close jump dialog"
            onClick={() => dialogRef.current?.close('')}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-1.5 px-4 pt-3 pb-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <button
            type="button"
            className={`toolbar-btn text-xs ${tab === 'jump' ? 'is-active' : ''}`}
            onClick={() => setTab('jump')}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Quick Jump</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn text-xs ${tab === 'dawit' ? 'is-active' : ''}`}
            onClick={() => setTab('dawit')}
          >
            <Grid3X3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mezmure Dawit 1–151</span>
          </button>
          <button
            type="button"
            className={`toolbar-btn text-xs ${tab === 'search' ? 'is-active' : ''}`}
            onClick={() => {
              setTab('search');
              if (query.trim().length >= 2) runWorkerSearch(query);
            }}
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Full Search (EN / አማ / ግዕዝ)</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {tab !== 'dawit' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (tab === 'search') {
                  runWorkerSearch(query);
                } else {
                  executeParsed(parsed);
                }
              }}
              className="space-y-2"
            >
              <label htmlFor="jump-input" className="visually-hidden">
                Enter book reference, Psalm number, liturgy, or search phrase
              </label>
              <div className="flex gap-2">
                <input
                  id="jump-input"
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Try: Jn 3:16, ዮሐ 3 16, Dawit 91, Henok 14, 1Meq 1, Weddase Tue, እግዚአብሔር…"
                  className="flex-1 rounded-xl border px-3 py-2 text-sm bg-[var(--bg-page)] border-[var(--border-subtle)]"
                />
                <button type="submit" className="toolbar-btn is-active px-3.5">
                  <span>{tab === 'search' ? 'Search' : 'Go'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </form>
          )}

          {tab === 'jump' && (
            <div className="space-y-3">
              {query.trim() && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)] mb-1.5">
                    Instant Match
                  </p>
                  {parsed.kind === 'scripture' ? (
                    <button
                      type="button"
                      className="w-full text-left flex items-center justify-between gap-2 font-semibold text-[var(--accent-crimson)] hover:underline"
                      onClick={() => executeParsed(parsed)}
                    >
                      <span>
                        Open {bookMap.get(parsed.canonId) ?? parsed.canonId} {parsed.chapter}
                        {parsed.verseStart ? `:${parsed.verseStart}` : ''}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : parsed.kind === 'liturgy' ? (
                    <button
                      type="button"
                      className="w-full text-left flex items-center justify-between gap-2 font-semibold text-[var(--accent-crimson)] hover:underline"
                      onClick={() => executeParsed(parsed)}
                    >
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        Open Liturgy: {parsed.target}
                        {parsed.dayKey ? ` (${parsed.dayKey})` : ''}
                        {parsed.month ? ` Month ${parsed.month}` : ''}
                        {parsed.day ? ` Day ${parsed.day}` : ''}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="w-full text-left flex items-center justify-between gap-2 font-medium"
                      onClick={() => {
                        setTab('search');
                        runWorkerSearch(parsed.query);
                      }}
                    >
                      <span>Search full 81+ corpus for “{parsed.query}”</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              {fuzzyBookSuggestions.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)] mb-1.5">
                    Matching Books
                  </p>
                  <div className="grid sm:grid-cols-2 gap-1.5">
                    {fuzzyBookSuggestions.map((b) => (
                      <button
                        key={b.canonId}
                        type="button"
                        className="text-left rounded-lg border border-[var(--border-subtle)] px-3 py-2 hover:bg-[var(--bg-elevated)]"
                        onClick={() => {
                          onNavigateScripture(b.canonId, 1);
                          dialogRef.current?.close('');
                        }}
                      >
                        <div className="font-medium text-sm">{b.titles.en}</div>
                        <div className="text-xs text-[var(--text-secondary)]" lang="am">
                          {b.titles.am} · {b.chapters} ch
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!query.trim() && (
                <div className="grid sm:grid-cols-2 gap-2 text-xs text-[var(--text-secondary)]">
                  <div className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-1">
                    <p className="font-semibold text-[var(--text-primary)]">Scripture Examples</p>
                    <p>• <code className="text-[var(--accent-crimson)]">Jn 3:16</code> or <code className="text-[var(--accent-crimson)]">ዮሐ 3 16</code></p>
                    <p>• <code className="text-[var(--accent-crimson)]">Dawit 91</code> or <code className="text-[var(--accent-crimson)]">መዝ 50</code></p>
                    <p>• <code className="text-[var(--accent-crimson)]">Henok 14</code>, <code className="text-[var(--accent-crimson)]">Kufale 2</code>, <code className="text-[var(--accent-crimson)]">1Meq 1</code></p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-1">
                    <p className="font-semibold text-[var(--text-primary)]">Liturgy Shortcuts</p>
                    <p>• <code className="text-[var(--accent-crimson)]">Weddase Tue</code> / <code className="text-[var(--accent-crimson)]">ውዳሴ ማክሰኞ</code></p>
                    <p>• <code className="text-[var(--accent-crimson)]">Senkessar Meskerem 1</code></p>
                    <p>• <code className="text-[var(--accent-crimson)]">Misbak</code>, <code className="text-[var(--accent-crimson)]">Gitsawe</code>, <code className="text-[var(--accent-crimson)]">Seatat</code></p>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'dawit' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--text-secondary)]">
                Grouped by the 7 Traditional EOTC Daily Dawit Divisions. Today ({today.ethiopianDate.weekday.en} ·{' '}
                <span lang="am">{today.ethiopianDate.weekday.am}</span>) is highlighted.
              </p>
              {DAWIT_SEVEN_DAY_DIVISIONS.map((div) => {
                const isTodayDiv = div.dayKey === today.wudaseKey;
                const psalms = Array.from(
                  { length: div.end - div.start + 1 },
                  (_, idx) => div.start + idx
                );
                return (
                  <section
                    key={div.dayKey}
                    className={`rounded-xl border p-3 ${
                      isTodayDiv
                        ? 'border-[var(--accent-crimson)] bg-[var(--bg-surface)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h2 className="text-sm font-bold flex items-center gap-2">
                        <span>{div.titleEn}</span>
                        <span className="text-xs font-normal text-[var(--text-secondary)]" lang="am">
                          {div.titleAm}
                        </span>
                      </h2>
                      {isTodayDiv && (
                        <span className="text-[0.7rem] font-semibold px-2 py-0.5 rounded-full bg-[var(--accent-crimson)] text-[var(--accent-crimson-text)]">
                          Today&apos;s Portion
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                      {psalms.map((psNum) => (
                        <button
                          key={psNum}
                          type="button"
                          className="toolbar-btn justify-center text-xs px-1.5 py-1"
                          onClick={() => {
                            if (psNum === 151) {
                              onNavigateScripture('PS2', 1);
                            } else {
                              onNavigateScripture('PSA', psNum);
                            }
                            dialogRef.current?.close('');
                          }}
                        >
                          {geezNumerals ? toGeezNumeral(psNum) : psNum}
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}

          {tab === 'search' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[var(--text-secondary)]">Search scripts:</span>
                  {(
                    [
                      ['en', 'English'],
                      ['am', 'አማርኛ'],
                      ['gez', 'ግዕዝ']
                    ] as const
                  ).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      className="toolbar-btn text-xs px-2.5"
                      aria-pressed={searchLangs.includes(code)}
                      onClick={() => toggleSearchLang(code)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-[var(--text-secondary)]">
                  Ethiopic Fidel folding active (ሀ/ሐ/ኀ · ሠ/ሰ · አ/ዐ · ጸ/ፀ)
                </span>
              </div>

              {shardProgress && (
                <div className="space-y-1">
                  <p className="text-xs text-[var(--text-secondary)]">
                    Loading offline search index shards ({shardProgress.loaded}/{shardProgress.total})…
                  </p>
                  <progress
                    value={shardProgress.loaded}
                    max={shardProgress.total}
                    className="w-full h-2"
                  />
                </div>
              )}

              {searchError && (
                <p role="alert" className="text-sm text-[var(--rubric-red)]">
                  {searchError}
                </p>
              )}

              {!searchLoading && hits.length > 0 && (
                <p className="text-xs text-[var(--text-secondary)]">
                  Showing top {hits.length} matches{elapsedMs !== null ? ` in ${elapsedMs} ms` : ''}.
                </p>
              )}

              {!searchLoading && query.trim().length >= 2 && hits.length === 0 && !searchError && (
                <p className="text-sm text-[var(--text-secondary)]">
                  No matches found for “{query}”. Try fewer words or toggle another script.
                </p>
              )}

              <ul className="space-y-2">
                {hits.map((hit, idx) => {
                  const verseNum = Number.parseInt(hit.verseKey.split('-')[0] ?? '1', 10) || 1;
                  return (
                    <li key={`${hit.canonId}-${hit.chapter}-${hit.verseKey}-${hit.lang}-${idx}`}>
                      <button
                        type="button"
                        className="w-full text-left rounded-xl border border-[var(--border-subtle)] p-3 hover:bg-[var(--bg-elevated)] space-y-1"
                        onClick={() => {
                          onNavigateScripture(hit.canonId, hit.chapter, verseNum, query);
                          dialogRef.current?.close('');
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--accent-crimson)]">
                          <span>
                            {bookMap.get(hit.canonId) ?? hit.canonId} {hit.chapter}:{hit.verseKey}
                          </span>
                          <span className="uppercase">{hit.lang}</span>
                        </div>
                        <p
                          lang={hit.lang}
                          className={`text-sm line-clamp-2 ${
                            hit.lang === 'en' ? 'script-en' : 'script-am'
                          }`}
                        >
                          {hit.snippet}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
