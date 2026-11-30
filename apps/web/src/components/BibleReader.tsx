import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Headphones,
  Highlighter,
  NotebookPen,
  Trash2
} from 'lucide-react';
import {
  EOTC_CANON_REGISTRY,
  getDawitDivisionForPsalm,
  getEnochJubileesConcordance,
  reconcilePsalmChapter,
  toGeezNumeral,
  type BookAudioPayload,
  type ChapterPayload,
  type EnochJubileesCrosswalk,
  type LangCode,
  type Manifest,
  type PsalmsCrosswalk,
  type VerseRow
} from '@biblevdawit/core';
import {
  deleteBookmark,
  deleteHighlight,
  deleteNote,
  getBookmarksForChapter,
  getHighlightsForChapter,
  getNotesForChapter,
  putBookmark,
  putHighlight,
  putNote,
  type HighlightPalette,
  type LocalBookmark,
  type LocalHighlight,
  type LocalNote,
  type LocalPrefs
} from '../lib/db';
import { fetchBookAudio, fetchChapter } from '../lib/dataClient';
import { resolveUiChapterAudio } from '../lib/audioTrack';
import { applyTransientSearchHighlights } from '../lib/searchHighlight';
import {
  deleteBookmarkFromCloud,
  deleteHighlightFromCloud,
  pushBookmarkToCloud,
  pushHighlightToCloud,
  pushNoteToCloud
} from '../lib/firebaseSync';
import type { AudioPlayRequest } from './StickyAudioPlayer';

interface BibleReaderProps {
  manifest: Manifest | null;
  canonId: string;
  chapter: number;
  targetVerse?: number;
  highlightQuery?: string;
  prefs: LocalPrefs;
  syncUid: string | null;
  psalmsCrosswalk: PsalmsCrosswalk | null;
  enochJubileesCrosswalk: EnochJubileesCrosswalk | null;
  onNavigate: (canonId: string, chapter: number, verse?: number) => void;
  onChangeDisplayMode: (mode: LocalPrefs['displayMode']) => void;
  onPlayAudio: (req: AudioPlayRequest) => void;
  onAnnounce: (msg: string) => void;
  onOpenDawitGrid: () => void;
}

const HIGHLIGHT_PALETTES: Array<{ id: HighlightPalette; label: string; dot: string }> = [
  { id: 'gold', label: 'Gold', dot: '#f59e0b' },
  { id: 'rose', label: 'Crimson', dot: '#dc2626' },
  { id: 'sky', label: 'Sky', dot: '#0284c7' },
  { id: 'sage', label: 'Sage', dot: '#16a34a' }
];

export function BibleReader({
  manifest,
  canonId,
  chapter,
  targetVerse,
  highlightQuery,
  prefs,
  syncUid,
  psalmsCrosswalk,
  enochJubileesCrosswalk,
  onNavigate,
  onChangeDisplayMode,
  onPlayAudio,
  onAnnounce,
  onOpenDawitGrid
}: BibleReaderProps) {
  const articleRef = useRef<HTMLElement>(null);
  const [payload, setPayload] = useState<ChapterPayload | null>(null);
  const [bookAudio, setBookAudio] = useState<BookAudioPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [useGeezPsalmNumber, setUseGeezPsalmNumber] = useState(false);

  const [bookmarks, setBookmarks] = useState<LocalBookmark[]>([]);
  const [highlights, setHighlights] = useState<LocalHighlight[]>([]);
  const [notes, setNotes] = useState<LocalNote[]>([]);
  const [activeVerseKey, setActiveVerseKey] = useState<string | null>(null);
  const [editingNoteVerse, setEditingNoteVerse] = useState<number | null>(null);
  const [noteBody, setNoteBody] = useState('');

  const bookMeta = useMemo(() => {
    const inManifest = manifest?.books.find((b) => b.canonId === canonId);
    if (inManifest) return inManifest;
    const reg = EOTC_CANON_REGISTRY.find((b) => b.canonId === canonId);
    return reg
      ? {
          canonId: reg.canonId,
          order: reg.order,
          section: reg.section,
          titles: reg.titles,
          chapters: reg.chapters,
          languages: { en: true, am: true, gez: true },
          sourceIds: []
        }
      : undefined;
  }, [manifest, canonId]);

  // Fetch chapter text, audio metadata, and user bookmarks/highlights/notes
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    void fetchChapter(canonId, chapter)
      .then((data) => {
        if (!active) return;
        setPayload(data);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setPayload(null);
        setError(err instanceof Error ? err.message : 'Unable to load chapter');
        setLoading(false);
      });

    void fetchBookAudio(canonId)
      .then((a) => {
        if (active) setBookAudio(a);
      })
      .catch(() => {
        if (active) setBookAudio(null);
      });

    void Promise.all([
      getBookmarksForChapter(canonId, chapter),
      getHighlightsForChapter(canonId, chapter),
      getNotesForChapter(canonId, chapter)
    ]).then(([bms, hls, nts]) => {
      if (!active) return;
      setBookmarks(bms);
      setHighlights(hls);
      setNotes(nts);
    });

    return () => {
      active = false;
    };
  }, [canonId, chapter]);

  // Scroll to targetVerse when chapter loads
  useEffect(() => {
    if (!payload || !targetVerse) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`verse-${targetVerse}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [payload, targetVerse]);

  // Apply transient CSS Custom Highlights (or <mark> fallback) when arriving from Search
  useEffect(() => {
    if (!payload || !highlightQuery) return;
    return applyTransientSearchHighlights(articleRef.current, highlightQuery);
  }, [payload, highlightQuery, prefs.displayMode]);

  const psalmCanonical = canonId === 'PS2' ? 151 : canonId === 'PSA' ? chapter : null;
  const psalmCross = useMemo(
    () => (psalmCanonical ? reconcilePsalmChapter(psalmCanonical, psalmsCrosswalk ?? undefined) : null),
    [psalmCanonical, psalmsCrosswalk]
  );
  const dawitDivision = useMemo(
    () => (psalmCanonical ? getDawitDivisionForPsalm(psalmCanonical) : null),
    [psalmCanonical]
  );

  const enochConcordance = useMemo(() => {
    if (canonId !== '1EN' && canonId !== 'JUB') return null;
    const srcLang: LangCode =
      prefs.displayMode === 'am' ? 'am' : prefs.displayMode === 'gez' ? 'gez' : 'en';
    const tgtLang: LangCode = srcLang === 'am' ? 'gez' : 'am';
    return getEnochJubileesConcordance(
      canonId,
      chapter,
      srcLang,
      tgtLang,
      enochJubileesCrosswalk ?? undefined
    );
  }, [canonId, chapter, prefs.displayMode, enochJubileesCrosswalk]);

  const audioInfo = useMemo(
    () => resolveUiChapterAudio(bookAudio, chapter, prefs.audioLang),
    [bookAudio, chapter, prefs.audioLang]
  );

  // Detect actual verse language presence in this chapter
  const chapterLangPresence = useMemo(() => {
    const verses = payload?.verses ?? [];
    return {
      en: verses.some((v) => Boolean(v.en?.trim())),
      am: verses.some((v) => Boolean(v.am?.trim())),
      gez: verses.some((v) => Boolean(v.gez?.trim()))
    };
  }, [payload]);

  const activeColumns: LangCode[] = useMemo(() => {
    if (prefs.displayMode === 'en') return ['en'];
    if (prefs.displayMode === 'am') return ['am'];
    if (prefs.displayMode === 'gez') return ['gez'];
    if (prefs.displayMode === '2col') return [...prefs.parallelPair];
    return ['gez', 'am', 'en'];
  }, [prefs.displayMode, prefs.parallelPair]);

  const missingRequestedLangs = useMemo(() => {
    if (!payload) return [];
    return activeColumns.filter((l) => !chapterLangPresence[l]);
  }, [payload, activeColumns, chapterLangPresence]);

  // Omit chapter-wide absent languages from multi-column grids so data-cols matches rendered children 1:1
  const effectiveColumns: LangCode[] = useMemo(() => {
    const present = activeColumns.filter((l) => chapterLangPresence[l]);
    return present.length > 0 ? present : activeColumns;
  }, [activeColumns, chapterLangPresence]);

  const maxChapters = bookMeta?.chapters ?? 1;

  const handleStepChapter = (delta: number) => {
    const next = chapter + delta;
    if (next >= 1 && next <= maxChapters) {
      onNavigate(canonId, next);
    } else if (canonId === 'PSA' && next === 151) {
      onNavigate('PS2', 1);
    } else if (canonId === 'PS2' && next === 0) {
      onNavigate('PSA', 150);
    }
  };

  const toggleBookmark = async (row: VerseRow) => {
    const verseStart = row.merged?.[0] ?? row.order;
    const verseEnd = row.merged && row.merged.length > 1 ? row.merged[row.merged.length - 1] : undefined;
    const id = `${canonId}-${chapter}-${verseStart}`;
    const existing = bookmarks.find((b) => b.id === id);
    if (existing) {
      await deleteBookmark(id);
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
      if (syncUid) void deleteBookmarkFromCloud(syncUid, id);
      onAnnounce(`Removed bookmark for ${canonId} ${chapter}:${row.key}`);
      return;
    }
    const item: LocalBookmark = {
      id,
      canonId,
      chapter,
      verseStart,
      ...(verseEnd ? { verseEnd } : {}),
      lang: activeColumns[0] ?? 'en',
      label: `${bookMeta?.titles.en ?? canonId} ${chapter}:${row.key}`,
      color: 'crimson',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await putBookmark(item);
    setBookmarks((prev) => [...prev, item]);
    if (syncUid) void pushBookmarkToCloud(syncUid, item);
    onAnnounce(`Bookmarked ${bookMeta?.titles.en ?? canonId} ${chapter}:${row.key}`);
  };

  const setVerseHighlight = async (row: VerseRow, palette: HighlightPalette | null) => {
    const verse = row.merged?.[0] ?? row.order;
    const id = `${canonId}-${chapter}-${verse}`;
    if (!palette) {
      await deleteHighlight(id);
      setHighlights((prev) => prev.filter((h) => h.id !== id));
      if (syncUid) void deleteHighlightFromCloud(syncUid, id);
      onAnnounce(`Cleared highlight on verse ${row.key}`);
      return;
    }
    const item: LocalHighlight = {
      id,
      canonId,
      chapter,
      verse,
      lang: activeColumns[0] ?? 'en',
      palette,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await putHighlight(item);
    setHighlights((prev) => [...prev.filter((h) => h.id !== id), item]);
    if (syncUid) void pushHighlightToCloud(syncUid, item);
    onAnnounce(`Highlighted verse ${row.key} in ${palette}`);
  };

  const saveVerseNote = async (verseNum: number) => {
    const trimmed = noteBody.trim();
    const id = `${canonId}-${chapter}-${verseNum}`;
    if (!trimmed) {
      await deleteNote(id);
      setNotes((prev) => prev.filter((n) => n.id !== id));
      setEditingNoteVerse(null);
      onAnnounce(`Deleted note on verse ${verseNum}`);
      return;
    }
    const item: LocalNote = {
      id,
      canonId,
      chapter,
      verseStart: verseNum,
      title: `${bookMeta?.titles.en ?? canonId} ${chapter}:${verseNum}`,
      body: trimmed,
      tags: [canonId],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await putNote(item);
    setNotes((prev) => [...prev.filter((n) => n.id !== id), item]);
    if (syncUid) void pushNoteToCloud(syncUid, item);
    setEditingNoteVerse(null);
    setNoteBody('');
    onAnnounce(`Saved note on ${canonId} ${chapter}:${verseNum}`);
  };

  const copyVerse = async (row: VerseRow) => {
    const parts: string[] = [`${bookMeta?.titles.en ?? canonId} ${chapter}:${row.key}`];
    if (row.gez && activeColumns.includes('gez')) parts.push(row.gez);
    if (row.am && activeColumns.includes('am')) parts.push(row.am);
    if (row.en && activeColumns.includes('en')) parts.push(row.en);
    try {
      await navigator.clipboard.writeText(parts.join('\n'));
      onAnnounce(`Copied ${bookMeta?.titles.en ?? canonId} ${chapter}:${row.key}`);
    } catch {
      onAnnounce('Clipboard copy failed');
    }
  };

  const displayChapterBadge = useGeezPsalmNumber && psalmCross
    ? `${psalmCross.gezLocal} (Ge'ez/LXX)`
    : prefs.geezNumerals
      ? `${chapter} · ${toGeezNumeral(chapter)}`
      : String(chapter);

  return (
    <article ref={articleRef} className="space-y-4">
      {/* Chapter Header */}
      <header className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="heading-fluid">
                {bookMeta?.titles.en ?? canonId}{' '}
                <span className="text-[var(--accent-crimson)]">{displayChapterBadge}</span>
              </h1>
              {dawitDivision && (
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                  Dawit · {dawitDivision.titleEn}
                </span>
              )}
            </div>
            {bookMeta && (
              <p className="text-sm text-[var(--text-secondary)]">
                <span lang="am">{bookMeta.titles.am}</span>
                {bookMeta.titles.gez && bookMeta.titles.gez !== bookMeta.titles.am && (
                  <>
                    {' · '}
                    <span lang="gez">{bookMeta.titles.gez}</span>
                  </>
                )}
              </p>
            )}
          </div>

          {/* Chapter Navigation */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className="toolbar-btn px-2.5"
              aria-label="Previous chapter"
              aria-disabled={chapter <= 1 && canonId !== 'PS2'}
              onClick={() => handleStepChapter(-1)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Prev</span>
            </button>

            <label htmlFor="chapter-select" className="visually-hidden">
              Select chapter
            </label>
            <select
              id="chapter-select"
              value={chapter}
              onChange={(e) => onNavigate(canonId, Number.parseInt(e.target.value, 10))}
              className="rounded-full border px-3 py-1 text-sm bg-[var(--bg-card)] border-[var(--border-subtle)]"
            >
              {Array.from({ length: maxChapters }, (_, i) => i + 1).map((ch) => (
                <option key={ch} value={ch}>
                  Ch {ch} {prefs.geezNumerals ? `(${toGeezNumeral(ch)})` : ''}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="toolbar-btn px-2.5"
              aria-label="Next chapter"
              aria-disabled={chapter >= maxChapters && canonId !== 'PSA'}
              onClick={() => handleStepChapter(1)}
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>

            {(canonId === 'PSA' || canonId === 'PS2') && (
              <button
                type="button"
                className="toolbar-btn text-xs px-2.5"
                onClick={onOpenDawitGrid}
              >
                1–151 Grid
              </button>
            )}
          </div>
        </div>

        {/* Language Coverage & Audio Quick Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['gez', "Ge'ez ግዕዝ", chapterLangPresence.gez],
                ['am', 'Amharic አማ', chapterLangPresence.am],
                ['en', 'English', chapterLangPresence.en]
              ] as const
            ).map(([code, label, hasText]) => (
              <span
                key={code}
                className={`px-2 py-0.5 rounded-full border ${
                  hasText
                    ? 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                    : 'border-dashed border-[var(--border-subtle)] text-[var(--text-secondary)] opacity-75'
                }`}
              >
                {label}: {hasText ? 'Available' : 'Unavailable'}
              </span>
            ))}

            {psalmCross && (
              <button
                type="button"
                className="toolbar-btn text-xs px-2.5 py-0.5"
                aria-pressed={useGeezPsalmNumber}
                onClick={() => setUseGeezPsalmNumber((v) => !v)}
                title="Toggle Canonical (1-150) vs Ge'ez/LXX Psalm numbering"
              >
                Ge&apos;ez/LXX #{psalmCross.gezLocal} {useGeezPsalmNumber ? '(Active)' : ''}
              </button>
            )}
          </div>

          <button
            type="button"
            className="toolbar-btn is-active text-xs px-3"
            onClick={() =>
              onPlayAudio({
                kind: 'chapter',
                canonId,
                chapter,
                title: `${bookMeta?.titles.en ?? canonId} ${chapter}`
              })
            }
            title={audioInfo.fallbackNotice ?? `Listen (${audioInfo.buttonLabel})`}
          >
            <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Listen ({audioInfo.buttonLabel})</span>
          </button>
        </div>
      </header>

      {/* Honest Missing Language Warning */}
      {missingRequestedLangs.length > 0 && payload && (
        <div
          role="status"
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            This chapter is not digitized in{' '}
            <strong>{missingRequestedLangs.map((l) => l.toUpperCase()).join(', ')}</strong>.
          </span>
          <div className="flex gap-1.5">
            {(['gez', 'am', 'en'] as const)
              .filter((l) => chapterLangPresence[l])
              .map((l) => (
                <button
                  key={l}
                  type="button"
                  className="toolbar-btn text-xs px-2.5"
                  onClick={() => onChangeDisplayMode(l)}
                >
                  Switch to {l.toUpperCase()}
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Psalm Merge / Split Note */}
      {psalmCross?.notes && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
          <strong className="text-[var(--accent-crimson)]">Mezmure Dawit Crosswalk:</strong>{' '}
          {psalmCross.notes.replace(/reconciled via crosswalks\/psalms\.json/gi, "canonical Ge'ez/LXX numbering alignment")} (Canonical {psalmCross.canonical} · AM {psalmCross.amLocal} · Ge&apos;ez/LXX{' '}
          {psalmCross.gezLocal})
        </div>
      )}

      {/* Enoch / Jubilees Structural Concordance Banner */}
      {(enochConcordance || payload?.divergenceNotice) && (
        <div className="rounded-xl border border-[var(--accent-gold)] bg-[var(--bg-surface)] px-4 py-3 text-sm space-y-1.5">
          <div className="flex items-start gap-2">
            <AlertTriangle
              className="h-4 w-4 text-[var(--accent-gold)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Structural Chapter Concordance{' '}
                {enochConcordance ? `— ${enochConcordance.sectionLabel}` : ''}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {(payload?.divergenceNotice ?? enochConcordance?.divergenceNote ?? '').replace(
                  /reconciled via crosswalks\/psalms\.json/gi,
                  "with automatic canonical Ge'ez/LXX numbering alignment"
                )}
              </p>
              {enochConcordance && (
                <p className="text-xs mt-1 font-medium">
                  Section alignment: {enochConcordance.sourceLang.toUpperCase()} Ch{' '}
                  {enochConcordance.sourceChapter} ↔ {enochConcordance.targetLang.toUpperCase()} Ch{' '}
                  {enochConcordance.targetStart}–{enochConcordance.targetEnd}{' '}
                  <button
                    type="button"
                    className="underline text-[var(--accent-crimson)] ms-1"
                    onClick={() => onNavigate(canonId, enochConcordance.targetStart)}
                  >
                    Jump to Ch {enochConcordance.targetStart}
                  </button>
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Loading / Error */}
      {loading && (
        <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
          Loading {bookMeta?.titles.en ?? canonId} {chapter}…
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-[var(--rubric-red)] p-4 text-sm">
          <p className="font-semibold text-[var(--rubric-red)]">Unable to load chapter</p>
          <p className="text-[var(--text-secondary)] mt-1">{error}</p>
        </div>
      )}

      {/* Verses Canvas */}
      {!loading && payload && (
        <div className="reading-surface space-y-2.5">
          {missingRequestedLangs.length === activeColumns.length && payload.verses.length > 0 ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-sm text-[var(--text-secondary)]">
              No verses are digitized in the selected language(s) for this chapter. Use one of the available scripts above to read.
            </div>
          ) : (
            payload.verses.map((row, idx) => {
              const verseNum = row.merged?.[0] ?? row.order;
              const bm = bookmarks.find((b) => b.id === `${canonId}-${chapter}-${verseNum}`);
              const hl = highlights.find((h) => h.id === `${canonId}-${chapter}-${verseNum}`);
              const nt = notes.find((n) => n.id === `${canonId}-${chapter}-${verseNum}`);
              const isTarget = targetVerse === verseNum;
              const isExpanded = activeVerseKey === row.key;
              const isMerged = Boolean(row.merged && row.merged.length > 1);
              const verseLabel = prefs.geezNumerals && !isMerged ? toGeezNumeral(verseNum) : row.key;

              return (
              <section
                key={row.key}
                id={`verse-${verseNum}`}
                className={`rounded-xl border p-3.5 transition-colors ${
                  isTarget
                    ? 'border-[var(--accent-crimson)] bg-[var(--bg-surface)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                } ${idx >= 12 ? 'verse-row-deferred' : ''}`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={`text-xs font-bold px-2 py-0.5 rounded-md border ${
                        prefs.rubricRed
                          ? 'text-[var(--rubric-red)] border-[var(--border-subtle)]'
                          : 'text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      }`}
                      onClick={() => setActiveVerseKey(isExpanded ? null : row.key)}
                      aria-expanded={isExpanded}
                      title="Verse actions (Bookmark, Highlight, Note, Copy)"
                    >
                      {verseLabel}
                      {prefs.geezNumerals && !isMerged ? ` (${row.key})` : ''}
                    </button>

                    {isMerged && (
                      <span className="text-[0.7rem] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                        Merged vv. {row.merged?.join('–')}
                      </span>
                    )}

                    {bm && (
                      <span className="text-[0.7rem] text-[var(--accent-crimson)] font-medium flex items-center gap-1">
                        <BookmarkCheck className="h-3 w-3" aria-hidden="true" /> Bookmarked
                      </span>
                    )}
                    {nt && (
                      <span className="text-[0.7rem] text-[var(--accent-gold)] font-medium flex items-center gap-1">
                        <NotebookPen className="h-3 w-3" aria-hidden="true" /> Note
                      </span>
                    )}
                  </div>

                  {/* Quick Copy + Actions trigger */}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="toolbar-btn px-2 py-0.5 text-xs"
                      aria-label={`Bookmark verse ${row.key}`}
                      aria-pressed={Boolean(bm)}
                      onClick={() => void toggleBookmark(row)}
                    >
                      {bm ? (
                        <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="toolbar-btn px-2 py-0.5 text-xs"
                      aria-label={`Highlight or add note for verse ${row.key}`}
                      aria-expanded={isExpanded}
                      onClick={() => setActiveVerseKey(isExpanded ? null : row.key)}
                    >
                      <Highlighter className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="toolbar-btn px-2 py-0.5 text-xs"
                      aria-label={`Copy verse ${row.key}`}
                      onClick={() => void copyVerse(row)}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Aligned Trilingual / Parallel / Single-Lang Columns */}
                <div
                  className="verse-columns"
                  data-cols={String(Math.min(3, Math.max(1, effectiveColumns.length)))}
                >
                  {effectiveColumns.map((lang) => {
                    const txt = row[lang];
                    if (!txt?.trim()) {
                      if (effectiveColumns.length === 1) return null;
                      return (
                        <p key={lang} className="text-xs italic text-[var(--text-secondary)]">
                          [{lang.toUpperCase()} text unavailable for this verse]
                        </p>
                      );
                    }
                    const scriptClass =
                      lang === 'en' ? 'script-en' : lang === 'am' ? 'script-am' : 'script-gez';

                    return (
                      <div key={lang} lang={lang} className={`verse-body ${scriptClass}`}>
                        {effectiveColumns.length > 1 && (
                          <span className="block text-[0.68rem] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-0.5">
                            {lang === 'gez' ? "Ge'ez" : lang === 'am' ? 'Amharic' : 'English'}
                          </span>
                        )}
                        {hl ? (
                          <mark className={`user-highlight user-highlight--${hl.palette}`}>
                            {txt}
                          </mark>
                        ) : (
                          <span>{txt}</span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Inline Verse Note Display */}
                {nt && editingNoteVerse !== verseNum && (
                  <div className="mt-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--accent-gold)]">Study Note</span>
                      <button
                        type="button"
                        className="underline text-[var(--text-secondary)]"
                        onClick={() => {
                          setEditingNoteVerse(verseNum);
                          setNoteBody(nt.body);
                        }}
                      >
                        Edit
                      </button>
                    </div>
                    <p>{nt.body}</p>
                  </div>
                )}

                {/* Expanded Highlight / Note Toolbar */}
                {isExpanded && (
                  <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-[var(--text-secondary)]">Highlight:</span>
                      {HIGHLIGHT_PALETTES.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={`toolbar-btn px-2 py-0.5 text-xs ${
                            hl?.palette === p.id ? 'is-active' : ''
                          }`}
                          aria-label={`Highlight ${p.label}`}
                          onClick={() =>
                            void setVerseHighlight(row, hl?.palette === p.id ? null : p.id)
                          }
                        >
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: p.dot }}
                            aria-hidden="true"
                          />
                          <span>{p.label}</span>
                        </button>
                      ))}
                      {hl && (
                        <button
                          type="button"
                          className="toolbar-btn px-2 py-0.5 text-xs"
                          onClick={() => void setVerseHighlight(row, null)}
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      className="toolbar-btn text-xs px-2.5"
                      onClick={() => {
                        setEditingNoteVerse(editingNoteVerse === verseNum ? null : verseNum);
                        setNoteBody(nt?.body ?? '');
                      }}
                    >
                      <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{nt ? 'Edit Note' : 'Add Note'}</span>
                    </button>
                  </div>
                )}

                {/* Note Editor */}
                {editingNoteVerse === verseNum && (
                  <form
                    className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-2.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveVerseNote(verseNum);
                    }}
                  >
                    <label htmlFor={`note-input-${verseNum}`} className="block text-xs font-semibold">
                      Personal Study Note ({bookMeta?.titles.en ?? canonId} {chapter}:{row.key})
                    </label>
                    <textarea
                      id={`note-input-${verseNum}`}
                      rows={3}
                      value={noteBody}
                      onChange={(e) => setNoteBody(e.target.value)}
                      placeholder="Write reflection, patristic note, or prayer…"
                      className="w-full rounded-lg border p-2 text-sm bg-[var(--bg-page)] border-[var(--border-subtle)]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      {nt && (
                        <button
                          type="button"
                          className="toolbar-btn text-xs px-2.5 text-[var(--rubric-red)]"
                          onClick={() => {
                            setNoteBody('');
                            void saveVerseNote(verseNum);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="toolbar-btn text-xs px-3"
                        onClick={() => setEditingNoteVerse(null)}
                      >
                        Cancel
                      </button>
                      <button type="submit" className="toolbar-btn is-active text-xs px-3">
                        Save Note
                      </button>
                    </div>
                  </form>
                )}
              </section>
            );
          })
          )}

          {/* Bottom Chapter Stepper */}
          <div className="flex items-center justify-between gap-2 pt-4">
            <button
              type="button"
              className="toolbar-btn px-4 py-2"
              aria-disabled={chapter <= 1 && canonId !== 'PS2'}
              onClick={() => handleStepChapter(-1)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Previous Chapter</span>
            </button>
            <button
              type="button"
              className="toolbar-btn is-active px-4 py-2"
              aria-disabled={chapter >= maxChapters && canonId !== 'PSA'}
              onClick={() => handleStepChapter(1)}
            >
              <span>Next Chapter</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
