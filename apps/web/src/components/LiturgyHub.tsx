import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, ExternalLink, FileText, Headphones, Play } from 'lucide-react';
import {
  ETHIOPIAN_MONTHS,
  fromGeezNumeral,
  getTodayWorshipSummary,
  toGeezNumeral,
  type GitsaweMonth,
  type LangCode,
  type LiturgyCompanion,
  type MelkaaEntry,
  type MelkaaIndex,
  type MisbakDay,
  type SeatatData,
  type SenkessarMonth,
  type WudaseData
} from '@biblevdawit/core';
import { canSpeakLanguage, hasDeviceSpeechVoice } from '../lib/audioTrack';
import {
  fetchGitsaweMonth,
  fetchLiturgyCompanions,
  fetchMelkaaEntry,
  fetchMelkaaIndex,
  fetchMisbak366,
  fetchSeatat,
  fetchSenkessarMonth,
  fetchWudase
} from '../lib/dataClient';
import type { LocalPrefs } from '../lib/db';
import type { AudioPlayRequest } from './StickyAudioPlayer';

export type LiturgyModuleId =
  | 'wudase'
  | 'misbak'
  | 'gitsawe'
  | 'senkessar'
  | 'seatat'
  | 'melkaa'
  | 'companions';

interface LiturgyHubProps {
  module: LiturgyModuleId;
  wudaseKey?: string;
  month?: number;
  day?: number;
  prefs: LocalPrefs;
  onChangeDisplayMode?: (mode: LocalPrefs['displayMode']) => void;
  onChangeModule: (mod: LiturgyModuleId) => void;
  onJumpPsalmRef: (refText: string) => void;
  onPlayAudio: (req: AudioPlayRequest) => void;
}

const MODULES: Array<{ id: LiturgyModuleId; label: string; am: string }> = [
  { id: 'wudase', label: 'Weddase Maryam', am: 'ውዳሴ ማርያም' },
  { id: 'misbak', label: '366 Misbak', am: 'ምስባክ' },
  { id: 'gitsawe', label: 'Gitsawe', am: 'ግጻዌ' },
  { id: 'senkessar', label: 'Senkessar', am: 'ስንክሳር' },
  { id: 'seatat', label: 'Seatat', am: 'ሰዓታት' },
  { id: 'melkaa', label: "32 Melka'a", am: 'መልክአ' },
  { id: 'companions', label: 'Qiddase & Companions', am: 'ቅዳሴ' }
];

const WUDASE_SUBTAB_LABELS: Record<string, { en: string; am: string }> = {
  daily: { en: 'Daily Prayer', am: 'ዘወትር' },
  monday: { en: 'Monday', am: 'ሰኞ' },
  tuesday: { en: 'Tuesday', am: 'ማክሰኞ' },
  wednesday: { en: 'Wednesday', am: 'ረቡዕ' },
  thursday: { en: 'Thursday', am: 'ሐሙስ' },
  friday: { en: 'Friday', am: 'ዓርብ' },
  saturday: { en: 'Saturday', am: 'ቅዳሜ' },
  sunday: { en: 'Sunday', am: 'እሑድ' },
  anqetse_birhan: { en: 'Anqetse Birhan', am: 'አንቀጸ ብርሃን' },
  yiwedsewa_melaekt: { en: 'Yiwedsewa Melaekt', am: 'ይዌድስዋ መላእክት' },
  melka_mariam: { en: "Melka'a Maryam", am: 'መልክአ ማርያም' },
  melka_eyesus: { en: "Melka'a Eyesus", am: 'መልክአ ኢየሱስ' }
};

const ROW_ALIGNED_WUDASE_KEYS = new Set([
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday'
]);

const RUBRIC_MARKERS = ['[Rubric]', 'ሰአሊ ለነ ቅድስት።', 'ሰአሊ ለነ ቅድስት', 'ቅድስት ሆይ ለምኝልን።', 'ቅድስት ሆይ ለምኝልን', 'He hath appeared.'];

/** Add zero-width break after unspaced Ethiopic word-separators (፡) for clean wrapping without altering text copy. */
function wrapEthiopicPunct(text: string): string {
  return text.replace(/፡(?=[^\s])/g, '፡\u200B');
}

function toReadableHeading(raw: string): string {
  if (!raw) return '';
  if (raw !== raw.toUpperCase()) return raw;
  const keepUpper = new Set(['ADAM', 'EVE', 'CHRIST', 'JESUS', 'MARY', 'GOD', 'LORD', 'DAVID']);
  const small = new Set(['of', 'the', 'for', 'and', 'in', 'to', 'a', 'an', 'on']);
  return raw
    .toLowerCase()
    .split(/\s+/)
    .map((w, idx) => {
      const clean = w.replace(/[()]/g, '');
      if (keepUpper.has(clean.toUpperCase())) return w.replace(clean, clean.charAt(0).toUpperCase() + clean.slice(1));
      if (idx > 0 && small.has(w)) return w;
      return w.replace(/[a-z]/i, (c) => c.toUpperCase());
    })
    .join(' ')
    .replace(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi, (m) => m[0]!.toUpperCase() + m.slice(1).toLowerCase());
}

/** Highlight ONLY [Rubric] directions or closing petitions in rubric red, leaving main hymn prose comfortable to read. */
function renderPrayerLineWithInlineRubric(rawLine: string, rubricRed: boolean): ReactNode {
  const line = wrapEthiopicPunct(rawLine);
  if (!rubricRed) return line;
  if (line.startsWith('ሥርዓት') || line.startsWith('ምዕራፍ') || line.startsWith('[Rubric]')) {
    return <span className="eotc-rubric">{line}</span>;
  }
  for (const marker of RUBRIC_MARKERS) {
    const idx = line.indexOf(marker);
    if (idx !== -1) {
      const before = line.slice(0, idx);
      const match = line.slice(idx, idx + marker.length);
      const after = line.slice(idx + marker.length);
      return (
        <>
          {before}
          <span className="eotc-rubric">{match}</span>
          {after}
        </>
      );
    }
  }
  return line;
}

interface ParsedStanza {
  label: string;
  text: string;
}

function parseNumberedStanzas(raw: string): ParsedStanza[] {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const stanzas: ParsedStanza[] = [];
  for (const line of lines) {
    const gzMatch = line.match(/^([፩-፼]+)\s*[.\-፡:]?\s*(.+)$/);
    const numMatch = line.match(/^(\d+)\s*\.\s*(.+)$/);
    if (gzMatch) {
      const numVal = fromGeezNumeral(gzMatch[1]!);
      stanzas.push({
        label: numVal ? `${gzMatch[1]} (${numVal})` : gzMatch[1]!,
        text: gzMatch[2]!
      });
    } else if (numMatch) {
      const n = Number.parseInt(numMatch[1]!, 10);
      stanzas.push({
        label: n > 0 ? `${toGeezNumeral(n)} (${n})` : numMatch[1]!,
        text: numMatch[2]!
      });
    } else if (stanzas.length > 0) {
      const prev = stanzas[stanzas.length - 1]!;
      prev.text = `${prev.text}\n${line}`;
    } else {
      stanzas.push({ label: '', text: line });
    }
  }
  return stanzas;
}

function resolveLiturgyColumns(availableLangs: LangCode[], prefs: LocalPrefs): {
  effectiveColumns: LangCode[];
  missingRequestedLangs: LangCode[];
} {
  let requested: LangCode[];
  if (prefs.displayMode === 'en') requested = ['en'];
  else if (prefs.displayMode === 'am') requested = ['am'];
  else if (prefs.displayMode === 'gez') requested = ['gez'];
  else if (prefs.displayMode === '2col') requested = [...prefs.parallelPair];
  else requested = ['gez', 'am', 'en'];

  const availSet = new Set(availableLangs);
  const missingRequestedLangs = requested.filter((l) => !availSet.has(l));
  const present = requested.filter((l) => availSet.has(l));
  return {
    effectiveColumns: present.length > 0 ? present : availableLangs,
    missingRequestedLangs
  };
}

function cleanMelkaaTitle(title: string | undefined, fallback: string): string {
  const s = (title ?? fallback).replace(/[።፡]+$/g, '').trim();
  return s.replace(/\bMalke'a\b/g, "Melka'a");
}

function formatMelkaaStanza(raw: string): string {
  // Normalize "1 . ማርያም" or "1.ማርያም" -> strip leading digits (badge renders index) & put clean poetic breaks
  const withoutNum = raw.replace(/^\d+\s*\.\s*/, '').trim();
  return wrapEthiopicPunct(withoutNum);
}

function pickLiturgicalSpeech(
  amText: string | undefined,
  enText: string | undefined,
  audioLang: LangCode
): { lang: 'am' | 'en'; chunks: string[]; fallbackEnChunks: string[]; label: string } | null {
  const amLines = amText
    ? amText
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
    : [];
  const enLines = enText
    ? enText
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
    : [];
  const canAm = amLines.length > 0 && canSpeakLanguage('am');
  const canEn = enLines.length > 0 && canSpeakLanguage('en');

  if (audioLang === 'am' && canAm) {
    return {
      lang: 'am',
      chunks: amLines,
      fallbackEnChunks: enLines,
      label: hasDeviceSpeechVoice('am') ? 'AM' : 'AM Offline'
    };
  }
  if (canEn) {
    return { lang: 'en', chunks: enLines, fallbackEnChunks: enLines, label: 'EN' };
  }
  if (canAm) {
    return {
      lang: 'am',
      chunks: amLines,
      fallbackEnChunks: enLines,
      label: hasDeviceSpeechVoice('am') ? 'AM' : 'AM Offline'
    };
  }
  return null;
}

export function LiturgyHub({
  module,
  wudaseKey,
  month,
  day,
  prefs,
  onChangeDisplayMode,
  onChangeModule,
  onJumpPsalmRef,
  onPlayAudio
}: LiturgyHubProps) {
  const today = useMemo(() => getTodayWorshipSummary(), []);
  const [selectedWudaseKey, setSelectedWudaseKey] = useState(wudaseKey ?? today.wudaseKey);
  const [selectedMonth, setSelectedMonth] = useState(month ?? today.liturgyMonth);
  const [selectedDay, setSelectedDay] = useState(day ?? today.liturgyDay);

  const [wudase, setWudase] = useState<WudaseData | null>(null);
  const [misbakDays, setMisbakDays] = useState<MisbakDay[]>([]);
  const [gitsawe, setGitsawe] = useState<GitsaweMonth | null>(null);
  const [senkessar, setSenkessar] = useState<SenkessarMonth | null>(null);
  const [seatat, setSeatat] = useState<SeatatData | null>(null);
  const [selectedSeatatId, setSelectedSeatatId] = useState<string>('');
  const [melkaaIndex, setMelkaaIndex] = useState<MelkaaIndex | null>(null);
  const [selectedMelkaaPath, setSelectedMelkaaPath] = useState<string>('');
  const [melkaaEntry, setMelkaaEntry] = useState<MelkaaEntry | null>(null);
  const [companions, setCompanions] = useState<LiturgyCompanion[]>([]);
  const [loadingMod, setLoadingMod] = useState<LiturgyModuleId | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    if (wudaseKey) setSelectedWudaseKey(wudaseKey);
  }, [wudaseKey]);

  useEffect(() => {
    if (month) setSelectedMonth(month);
    if (day) setSelectedDay(day);
  }, [month, day]);

  useEffect(() => {
    let active = true;
    setLoadError(null);

    const runLoad = async () => {
      if (module === 'wudase' && !wudase) {
        setLoadingMod('wudase');
        const d = await fetchWudase();
        if (active) setWudase(d);
      } else if (module === 'misbak' && misbakDays.length === 0) {
        setLoadingMod('misbak');
        const d = await fetchMisbak366();
        if (active) setMisbakDays(d.days);
      } else if (module === 'gitsawe') {
        setLoadingMod('gitsawe');
        const [d, mis] = await Promise.all([
          fetchGitsaweMonth(selectedMonth),
          misbakDays.length === 0 ? fetchMisbak366().catch(() => null) : Promise.resolve(null)
        ]);
        if (active) {
          setGitsawe(d);
          if (mis?.days) setMisbakDays(mis.days);
        }
      } else if (module === 'senkessar') {
        setLoadingMod('senkessar');
        const d = await fetchSenkessarMonth(selectedMonth);
        if (active) setSenkessar(d);
      } else if (module === 'seatat' && !seatat) {
        setLoadingMod('seatat');
        const d = await fetchSeatat();
        if (active) {
          setSeatat(d);
          if (d.hours?.[0]) setSelectedSeatatId((prev) => prev || d.hours[0]!.id);
        }
      } else if (module === 'melkaa' && !melkaaIndex) {
        setLoadingMod('melkaa');
        const idx = await fetchMelkaaIndex();
        if (active) {
          setMelkaaIndex(idx);
          const maryam = idx.entries.find((e) => e.id === 'malke_maryam') ?? idx.entries[0];
          if (maryam) setSelectedMelkaaPath((prev) => prev || maryam.path);
        }
      } else if (module === 'companions' && companions.length === 0) {
        setLoadingMod('companions');
        const c = await fetchLiturgyCompanions();
        if (active) setCompanions(c.companions);
      }
    };

    void runLoad()
      .catch((err) => {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load liturgical resource.');
        }
      })
      .finally(() => {
        if (active) setLoadingMod(null);
      });

    return () => {
      active = false;
    };
  }, [module, selectedMonth, wudase, misbakDays.length, seatat, melkaaIndex, companions.length, retryNonce]);

  useEffect(() => {
    if (!selectedMelkaaPath) return;
    let active = true;
    void fetchMelkaaEntry(selectedMelkaaPath)
      .then((entry) => {
        if (active) setMelkaaEntry(entry);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Unable to load Melka’a hymn.');
      });
    return () => {
      active = false;
    };
  }, [selectedMelkaaPath]);

  const activeWudase = wudase?.sections?.[selectedWudaseKey];
  const activeMisbak = misbakDays.find(
    (d) => d.monthIndex === selectedMonth && d.ethiopianDay === selectedDay
  );
  const activeGitsawe = gitsawe?.days.find((d) => d.ethiopianDay === selectedDay);
  const activeSenkessar = senkessar?.days.find((d) => d.ethiopianDay === selectedDay);
  const activeSeatatHour = seatat?.hours.find((h) => h.id === selectedSeatatId) ?? seatat?.hours?.[0];

  const monthMaxDays = selectedMonth === 13 ? 6 : 30;

  const wudaseCols = useMemo(() => {
    if (!activeWudase) return { effectiveColumns: ['gez'] as LangCode[], missingRequestedLangs: [] as LangCode[] };
    const avail: LangCode[] = (['gez', 'am', 'en'] as const).filter((l) => Boolean(activeWudase.content[l]));
    return resolveLiturgyColumns(avail, prefs);
  }, [activeWudase, prefs]);

  const wudaseAlignedRows = useMemo(() => {
    if (!activeWudase || !ROW_ALIGNED_WUDASE_KEYS.has(activeWudase.id)) return null;
    const byLang: Partial<Record<LangCode, ParsedStanza[]>> = {};
    for (const lang of wudaseCols.effectiveColumns) {
      const raw = activeWudase.content[lang];
      if (raw) byLang[lang] = parseNumberedStanzas(raw);
    }
    const maxLen = Math.max(0, ...wudaseCols.effectiveColumns.map((l) => byLang[l]?.length ?? 0));
    if (maxLen === 0) return null;
    return Array.from({ length: maxLen }, (_, idx) => ({
      index: idx + 1,
      geezLabel:
        byLang[wudaseCols.effectiveColumns[0]!]?.[idx]?.label || `${toGeezNumeral(idx + 1)} (${idx + 1})`,
      byLang
    }));
  }, [activeWudase, wudaseCols.effectiveColumns]);

  const senkessarCols = useMemo(() => {
    if (!activeSenkessar) return { effectiveColumns: ['gez', 'am', 'en'] as LangCode[], missingRequestedLangs: [] as LangCode[] };
    const avail: LangCode[] = (['gez', 'am', 'en'] as const).filter((l) => Boolean(activeSenkessar[l]));
    return resolveLiturgyColumns(avail, prefs);
  }, [activeSenkessar, prefs]);

  const seatatCols = useMemo(() => {
    if (!activeSeatatHour) return { effectiveColumns: ['gez', 'am'] as LangCode[], missingRequestedLangs: [] as LangCode[] };
    const avail: LangCode[] = (['gez', 'am'] as const).filter((l) => Boolean(activeSeatatHour[l]));
    return resolveLiturgyColumns(avail, prefs);
  }, [activeSeatatHour, prefs]);

  const misbakCols = useMemo(() => {
    if (!activeMisbak) return { effectiveColumns: ['gez'] as LangCode[], missingRequestedLangs: [] as LangCode[] };
    const avail: LangCode[] = [];
    if (activeMisbak.lines.length > 0) avail.push('gez');
    if (activeMisbak.am) avail.push('am');
    if (activeMisbak.en) avail.push('en');
    return resolveLiturgyColumns(avail.length > 0 ? avail : ['gez'], prefs);
  }, [activeMisbak, prefs]);

  const gitsaweCols = useMemo(() => {
    if (!activeGitsawe) return { effectiveColumns: ['gez', 'am'] as LangCode[], missingRequestedLangs: [] as LangCode[] };
    const avail: LangCode[] = ['gez', 'am'];
    if (activeGitsawe.en) avail.push('en');
    return resolveLiturgyColumns(avail, prefs);
  }, [activeGitsawe, prefs]);

  const renderMissingLangBanner = (missing: LangCode[], available: LangCode[]) => {
    if (missing.length === 0 || !onChangeDisplayMode) return null;
    return (
      <div
        role="status"
        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
      >
        <span className="text-[var(--text-secondary)]">
          This prayer is not digitized in{' '}
          <strong>{missing.map((l) => l.toUpperCase()).join(', ')}</strong> — displaying available script(s).
        </span>
        <div className="flex flex-wrap gap-1.5">
          {available.map((l) => (
            <button
              key={l}
              type="button"
              className="toolbar-btn text-xs px-2.5"
              onClick={() => onChangeDisplayMode(l)}
            >
              Switch to {l === 'gez' ? "Ge'ez" : l === 'am' ? 'Amharic' : 'English'}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <header className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="heading-fluid">EOTC Liturgical &amp; Prayer Hub</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              መጻሕፍተ ጸሎት ወቅዳሴ · Daily worship, 366-day Misbak, Gitsawe, Senkessar, Seatat, and 32 Melka&apos;a
            </p>
          </div>
          <button
            type="button"
            className="toolbar-btn text-xs px-3"
            onClick={() => {
              setSelectedMonth(today.liturgyMonth);
              setSelectedDay(today.liturgyDay);
              setSelectedWudaseKey(today.wudaseKey);
            }}
          >
            Jump to Today ({today.ethiopianDate.monthInfo.en} {today.liturgyDay})
          </button>
        </div>

        {/* Module Sub-tabs */}
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Liturgy sections">
          {MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={module === m.id}
              className={`toolbar-btn text-xs px-3 ${module === m.id ? 'is-active' : ''}`}
              onClick={() => onChangeModule(m.id)}
            >
              <span>{m.label}</span>
              <span className="hidden sm:inline opacity-80" lang="am">
                · {m.am}
              </span>
            </button>
          ))}
        </div>
      </header>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--rubric-red)] bg-[var(--bg-surface)] p-4 text-sm flex flex-wrap items-center justify-between gap-2"
        >
          <span className="flex items-center gap-2 text-[var(--rubric-red)]">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            className="toolbar-btn text-xs px-3"
            onClick={() => setRetryNonce((n) => n + 1)}
          >
            Retry
          </button>
        </div>
      )}

      {/* Date Picker shared by Misbak / Gitsawe / Senkessar */}
      {(module === 'misbak' || module === 'gitsawe' || module === 'senkessar') && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 flex flex-wrap items-center gap-3 text-sm">
          <div className="flex items-center gap-2">
            <label htmlFor="liturgy-month" className="text-xs font-semibold">
              Ethiopian Month
            </label>
            <select
              id="liturgy-month"
              value={selectedMonth}
              onChange={(e) => {
                const m = Number.parseInt(e.target.value, 10);
                setSelectedMonth(m);
                if (m === 13 && selectedDay > 6) setSelectedDay(1);
              }}
              className="rounded-lg border px-2.5 py-1 bg-[var(--bg-page)] border-[var(--border-subtle)]"
            >
              {ETHIOPIAN_MONTHS.map((m) => (
                <option key={m.index} value={m.index}>
                  {m.index}. {m.en} ({m.am})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="liturgy-day" className="text-xs font-semibold">
              Day
            </label>
            <select
              id="liturgy-day"
              value={selectedDay}
              onChange={(e) => setSelectedDay(Number.parseInt(e.target.value, 10))}
              className="rounded-lg border px-2.5 py-1 bg-[var(--bg-page)] border-[var(--border-subtle)]"
            >
              {Array.from({ length: monthMaxDays }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  Day {d}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* 1. Weddase Maryam */}
      {module === 'wudase' && !wudase && loadingMod === 'wudase' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-sm text-[var(--text-secondary)]">
          Loading Weddase Maryam &amp; Daily Prayers…
        </section>
      )}
      {module === 'wudase' && wudase && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5" role="toolbar" aria-label="Weddase Maryam sections">
            {Object.values(wudase.sections).map((sec) => {
              const lbl = WUDASE_SUBTAB_LABELS[sec.id];
              return (
                <button
                  key={sec.id}
                  type="button"
                  aria-pressed={selectedWudaseKey === sec.id}
                  className={`toolbar-btn text-xs px-3 ${
                    selectedWudaseKey === sec.id ? 'is-active' : ''
                  }`}
                  onClick={() => setSelectedWudaseKey(sec.id)}
                >
                  <span>{lbl ? lbl.en : sec.id.replace(/_/g, ' ')}</span>
                  {lbl?.am && (
                    <span className="hidden md:inline opacity-80" lang="am">
                      · {lbl.am}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeWudase && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div className="space-y-0.5 min-w-0">
                  <h2 className="text-lg font-bold">
                    {toReadableHeading(activeWudase.title.en ?? activeWudase.id)}
                  </h2>
                  {activeWudase.title.am && (
                    <p className="text-sm script-am text-[var(--text-secondary)]" lang="am">
                      {activeWudase.title.am}
                    </p>
                  )}
                  {activeWudase.title.gez && (
                    <p className="text-xs script-gez text-[var(--text-secondary)]" lang="gez">
                      {wrapEthiopicPunct(activeWudase.title.gez)}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(() => {
                    const speech = pickLiturgicalSpeech(
                      activeWudase.content.am,
                      activeWudase.content.en,
                      prefs.audioLang
                    );
                    if (!speech) return null;
                    return (
                      <button
                        type="button"
                        className="toolbar-btn is-active px-3.5 text-xs"
                        onClick={() =>
                          onPlayAudio({
                            kind: 'tts',
                            title: toReadableHeading(activeWudase.title.en ?? activeWudase.id),
                            lang: speech.lang,
                            chunks: speech.chunks,
                            fallbackEnChunks: speech.fallbackEnChunks,
                            provider: 'Weddase Read-Aloud'
                          })
                        }
                      >
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Read Aloud ({speech.label})</span>
                      </button>
                    );
                  })()}
                  {activeWudase.audioUrl && (
                    <button
                      type="button"
                      className="toolbar-btn px-3 text-xs"
                      onClick={() =>
                        onPlayAudio({
                          kind: 'direct',
                          url: activeWudase.audioUrl!,
                          title: `${toReadableHeading(activeWudase.title.en ?? activeWudase.id)} (Zema / Chant)`,
                          lang: 'gez',
                          tier: activeWudase.audioTier ?? 'human',
                          provider: activeWudase.audioUrl!.includes('archive.org')
                            ? 'Archive.org (4zemazehamus)'
                            : activeWudase.audioUrl!.includes('ethiopianorthodox.org')
                              ? 'ethiopianorthodox.org'
                              : 'BIBLEVDAWIT Offline MP3'
                        })
                      }
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {activeWudase.audioUrl.includes('begena')
                          ? 'Play Begena'
                          : activeWudase.audioUrl.includes('archive.org')
                            ? 'Play Zema MP3'
                            : 'Play Hymn MP3'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {renderMissingLangBanner(
                wudaseCols.missingRequestedLangs,
                (['gez', 'am', 'en'] as const).filter((l) => Boolean(activeWudase.content[l]))
              )}

              {wudaseAlignedRows ? (
                <div className="reading-surface space-y-3">
                  {wudaseAlignedRows.map((row) => (
                    <article
                      key={row.index}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                          Stanza {row.geezLabel}
                        </span>
                      </div>
                      <div
                        className="verse-columns items-start"
                        data-cols={String(Math.min(3, Math.max(1, wudaseCols.effectiveColumns.length)))}
                      >
                        {wudaseCols.effectiveColumns.map((lang) => {
                          const item = row.byLang[lang]?.[row.index - 1];
                          const scriptClass =
                            lang === 'en' ? 'script-en' : lang === 'am' ? 'script-am' : 'script-gez';
                          return (
                            <div key={lang} lang={lang} className={`verse-body ${scriptClass} space-y-1.5`}>
                              {wudaseCols.effectiveColumns.length > 1 && (
                                <span className="block text-[0.68rem] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                                  {lang === 'gez' ? "Ge'ez" : lang === 'am' ? 'Amharic' : 'English'}
                                </span>
                              )}
                              {item ? (
                                item.text.split('\n').map((ln, li) => (
                                  <p key={li}>{renderPrayerLineWithInlineRubric(ln, prefs.rubricRed)}</p>
                                ))
                              ) : (
                                <p className="text-xs italic text-[var(--text-secondary)]">
                                  [Combined with adjacent stanza in {lang.toUpperCase()}]
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div
                  className="reading-surface verse-columns items-start"
                  data-cols={String(Math.min(3, Math.max(1, wudaseCols.effectiveColumns.length)))}
                >
                  {wudaseCols.effectiveColumns.map((lang) => {
                    const raw = activeWudase.content[lang];
                    if (!raw) return null;
                    const scriptClass =
                      lang === 'en' ? 'script-en' : lang === 'am' ? 'script-am' : 'script-gez';
                    return (
                      <div key={lang} lang={lang} className={`space-y-2 ${scriptClass}`}>
                        {wudaseCols.effectiveColumns.length > 1 && (
                          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                            {lang === 'gez' ? "Ge'ez" : lang === 'am' ? 'Amharic' : 'English'}
                          </h3>
                        )}
                        {raw.split('\n').map((line, idx) => (
                          <p key={idx}>{renderPrayerLineWithInlineRubric(line, prefs.rubricRed)}</p>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}

              {activeWudase.zemaLinks && activeWudase.zemaLinks.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    Traditional EOTC Zema Chants ({activeWudase.zemaLinks.length} recordings — external EOTC archive)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeWudase.zemaLinks.map((z) =>
                      !z.needsTranscode ? (
                        <button
                          key={z.url}
                          type="button"
                          className="toolbar-btn text-xs px-2.5"
                          onClick={() =>
                            onPlayAudio({
                              kind: 'direct',
                              url: z.url,
                              title: `${toReadableHeading(activeWudase.title.en ?? activeWudase.id)} — ${z.label}`,
                              lang: 'gez',
                              tier: 'human',
                              provider: 'ethiopianorthodox.org'
                            })
                          }
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>{z.label}</span>
                        </button>
                      ) : (
                        <a
                          key={z.url}
                          href={z.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="toolbar-btn text-xs px-2.5"
                        >
                          <span>{z.label} (WMA)</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )
                    )}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* 2. 366-Day Misbak */}
      {module === 'misbak' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
          {activeMisbak ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">
                    {activeMisbak.ethiopianMonth} {activeMisbak.ethiopianDay} Misbak
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Ge&apos;ez liturgical prokeimenon · {activeMisbak.type ?? 'daily'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(() => {
                    const speech = pickLiturgicalSpeech(
                      activeMisbak.am,
                      activeMisbak.en,
                      prefs.audioLang
                    );
                    if (!speech) return null;
                    return (
                      <button
                        type="button"
                        className="toolbar-btn is-active px-3.5 text-xs"
                        onClick={() =>
                          onPlayAudio({
                            kind: 'tts',
                            title: `Misbak — ${activeMisbak.ethiopianMonth} ${activeMisbak.ethiopianDay}`,
                            lang: speech.lang,
                            chunks: speech.chunks,
                            fallbackEnChunks: speech.fallbackEnChunks,
                            provider: 'Misbak Read-Aloud'
                          })
                        }
                      >
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Read Aloud ({speech.label})</span>
                      </button>
                    );
                  })()}
                  {activeMisbak.psalmRef && (
                    <button
                      type="button"
                      className="toolbar-btn px-3"
                      onClick={() => onJumpPsalmRef(activeMisbak.psalmRef!)}
                    >
                      Open {activeMisbak.psalmRef}
                    </button>
                  )}
                  {activeMisbak.audioUrl && !activeMisbak.needsTranscode && (
                    <button
                      type="button"
                      className="toolbar-btn px-3.5"
                      onClick={() =>
                        onPlayAudio({
                          kind: 'direct',
                          url: activeMisbak.audioUrl!,
                          title: `Misbak — ${activeMisbak.ethiopianMonth} ${activeMisbak.ethiopianDay}`,
                          lang: 'gez',
                          tier: 'human',
                          provider: 'ethiopianorthodox.org'
                        })
                      }
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Play Chant MP3</span>
                    </button>
                  )}
                  {activeMisbak.audioUrl && activeMisbak.needsTranscode && (
                    <a
                      href={activeMisbak.audioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="toolbar-btn px-3 text-xs"
                    >
                      <span>Legacy WMA Chant</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
              {renderMissingLangBanner(
                misbakCols.missingRequestedLangs,
                (['gez', 'am', 'en'] as const).filter((l) =>
                  l === 'gez' ? activeMisbak.lines.length > 0 : Boolean(activeMisbak[l])
                )
              )}
              <div
                className="reading-surface verse-columns items-start"
                data-cols={String(Math.min(3, Math.max(1, misbakCols.effectiveColumns.length)))}
              >
                {misbakCols.effectiveColumns.map((lang) => {
                  if (lang === 'gez') {
                    return (
                      <blockquote
                        key="gez"
                        lang="gez"
                        className="w-full !max-w-none script-gez rounded-xl bg-[var(--bg-surface)] p-4 border-s-4 border-[var(--accent-crimson)] space-y-1.5"
                      >
                        {misbakCols.effectiveColumns.length > 1 && (
                          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                            Ge&apos;ez (ግዕዝ)
                          </p>
                        )}
                        {activeMisbak.lines.map((line, i) => (
                          <p key={i}>{wrapEthiopicPunct(line)}</p>
                        ))}
                      </blockquote>
                    );
                  }
                  const text = lang === 'am' ? activeMisbak.am : activeMisbak.en;
                  if (!text) return null;
                  return (
                    <blockquote
                      key={lang}
                      lang={lang}
                      className={`w-full !max-w-none ${lang === 'am' ? 'script-am' : 'script-en'} rounded-xl bg-[var(--bg-surface)] p-4 border-s-4 border-[var(--border-subtle)] space-y-1.5`}
                    >
                      {misbakCols.effectiveColumns.length > 1 && (
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                          {lang === 'am' ? 'Amharic (አማርኛ)' : 'English (Psalm Match)'}
                        </p>
                      )}
                      <p>{lang === 'am' ? wrapEthiopicPunct(text) : text}</p>
                    </blockquote>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">Loading Misbak entry…</p>
          )}
        </section>
      )}

      {/* 3. Gitsawe */}
      {module === 'gitsawe' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">
                Gitsawe — {ETHIOPIAN_MONTHS[selectedMonth - 1]?.en} {selectedDay}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Ge&apos;ez &amp; Amharic daily lectionary
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(() => {
                const speech = activeGitsawe
                  ? pickLiturgicalSpeech(
                      activeGitsawe.am || activeMisbak?.am,
                      activeGitsawe.en || activeMisbak?.en,
                      prefs.audioLang
                    )
                  : null;
                if (!speech) return null;
                return (
                  <button
                    type="button"
                    className="toolbar-btn is-active text-xs px-3"
                    onClick={() =>
                      onPlayAudio({
                        kind: 'tts',
                        title: `Gitsawe — ${ETHIOPIAN_MONTHS[selectedMonth - 1]?.en} ${selectedDay}`,
                        lang: speech.lang,
                        chunks: speech.chunks,
                        fallbackEnChunks: speech.fallbackEnChunks,
                        provider: 'Gitsawe Read-Aloud'
                      })
                    }
                  >
                    <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Read Aloud ({speech.label})</span>
                  </button>
                );
              })()}
              {activeMisbak?.audioUrl && !activeMisbak.needsTranscode && (
                <button
                  type="button"
                  className="toolbar-btn text-xs px-3"
                  onClick={() =>
                    onPlayAudio({
                      kind: 'direct',
                      url: activeMisbak.audioUrl!,
                      title: `Misbak Chant — ${activeMisbak.ethiopianMonth} ${activeMisbak.ethiopianDay}`,
                      lang: 'gez',
                      tier: 'human',
                      provider: 'ethiopianorthodox.org'
                    })
                  }
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Play Daily Misbak Chant</span>
                </button>
              )}
              {activeMisbak?.psalmRef && (
                <button
                  type="button"
                  className="toolbar-btn text-xs px-3"
                  onClick={() => onJumpPsalmRef(activeMisbak.psalmRef!)}
                >
                  Open {activeMisbak.psalmRef}
                </button>
              )}
            </div>
          </div>
          {activeGitsawe ? (
            <div className="space-y-3 reading-surface">
              {renderMissingLangBanner(
                gitsaweCols.missingRequestedLangs,
                (['gez', 'am', 'en'] as const).filter((l) =>
                  l === 'en' ? Boolean(activeGitsawe.en || activeMisbak?.en) : true
                )
              )}
              {activeGitsawe.commemoration && (
                <p className="script-am font-semibold text-[var(--rubric-red)] !max-w-none" lang="am">
                  {wrapEthiopicPunct(activeGitsawe.commemoration)}
                </p>
              )}
              {(activeGitsawe.en || activeMisbak?.am) && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1.5 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-crimson)]">
                    Daily Misbak Summary ({activeMisbak?.psalmRef ?? 'Psalms'})
                  </p>
                  {activeMisbak?.am && (
                    <p className="script-am !max-w-none" lang="am">
                      {wrapEthiopicPunct(activeMisbak.am)}
                    </p>
                  )}
                  {(activeGitsawe.en || activeMisbak?.en) && (
                    <p className="script-en text-[var(--text-secondary)] !max-w-none" lang="en">
                      {activeGitsawe.en ?? activeMisbak?.en}
                    </p>
                  )}
                </div>
              )}
              {activeGitsawe.readings && (
                <dl className="space-y-2.5">
                  {Object.entries(activeGitsawe.readings).map(([k, v]) => {
                    const segments = v.split(' | ').map((seg) => seg.trim()).filter(Boolean);
                    return (
                      <div
                        key={k}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1.5"
                      >
                        <dt className="font-bold text-sm text-[var(--accent-crimson)]" lang="gez">
                          {k}
                        </dt>
                        <dd className="text-sm script-gez !max-w-none space-y-1" lang="gez">
                          {segments.map((seg, si) => (
                            <p key={si}>{wrapEthiopicPunct(seg)}</p>
                          ))}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              )}
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">Loading Gitsawe…</p>
          )}
        </section>
      )}

      {/* 4. Senkessar */}
      {module === 'senkessar' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">
                Senkessar — {ETHIOPIAN_MONTHS[selectedMonth - 1]?.en} {selectedDay}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Trilingual Synaxarium · Ge&apos;ez · Amharic · English
              </p>
            </div>
            {(() => {
              const speech = activeSenkessar
                ? pickLiturgicalSpeech(activeSenkessar.am, activeSenkessar.en, prefs.audioLang)
                : null;
              if (!speech) return null;
              return (
                <button
                  type="button"
                  className="toolbar-btn is-active text-xs px-3.5"
                  onClick={() =>
                    onPlayAudio({
                      kind: 'tts',
                      title: `Senkessar — ${ETHIOPIAN_MONTHS[selectedMonth - 1]?.en} ${selectedDay}`,
                      lang: speech.lang,
                      chunks: speech.chunks,
                      fallbackEnChunks: speech.fallbackEnChunks,
                      provider: 'Synaxarium Read-Aloud'
                    })
                  }
                >
                  <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Listen (Read Aloud {speech.label})</span>
                </button>
              );
            })()}
          </div>
          {activeSenkessar ? (
            <>
              {renderMissingLangBanner(
                senkessarCols.missingRequestedLangs,
                (['gez', 'am', 'en'] as const).filter((l) => Boolean(activeSenkessar[l]))
              )}
              <div
                className="reading-surface verse-columns items-start"
                data-cols={String(Math.min(3, Math.max(1, senkessarCols.effectiveColumns.length)))}
              >
                {senkessarCols.effectiveColumns.map((lang) => {
                  const text =
                    lang === 'gez'
                      ? activeSenkessar.gez
                      : lang === 'am'
                        ? activeSenkessar.am
                        : activeSenkessar.en;
                  if (!text) return null;
                  return (
                    <div
                      key={lang}
                      lang={lang}
                      className={`${
                        lang === 'gez' ? 'script-gez' : lang === 'am' ? 'script-am' : 'script-en'
                      } space-y-2`}
                    >
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        {lang === 'gez'
                          ? "Ge'ez (ግዕዝ)"
                          : lang === 'am'
                            ? 'Amharic (አማርኛ)'
                            : 'English (Synaxarium)'}
                      </h3>
                      {text.split('\n\n').map((p, i) => (
                        <p key={i}>{lang === 'en' ? p : wrapEthiopicPunct(p)}</p>
                      ))}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">Loading Senkessar…</p>
          )}
        </section>
      )}

      {/* 5. Seatat */}
      {module === 'seatat' && !seatat && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-sm text-[var(--text-secondary)]">
          Loading Seatat (Metsihafe Seatat — Book of Hours)…
        </section>
      )}
      {module === 'seatat' && seatat && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5" role="toolbar" aria-label="Seatat hours">
            {seatat.hours.map((h) => {
              const isSel = activeSeatatHour?.id === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  aria-pressed={isSel}
                  className={`toolbar-btn text-xs px-2.5 ${isSel ? 'is-active' : ''}`}
                  onClick={() => setSelectedSeatatId(h.id)}
                >
                  <span lang="gez">{h.title.gez || h.title.am || h.title.en || h.id}</span>
                </button>
              );
            })}
          </div>
          {activeSeatatHour && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <div>
                  <h2 className="text-lg font-bold" lang="gez">
                    {activeSeatatHour.title.gez || activeSeatatHour.title.am || activeSeatatHour.id}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {activeSeatatHour.title.en ?? activeSeatatHour.id}
                    {activeSeatatHour.title.am && activeSeatatHour.title.am !== activeSeatatHour.title.gez
                      ? ` · ${activeSeatatHour.title.am}`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeSeatatHour.am && canSpeakLanguage('am') && (
                    <button
                      type="button"
                      className="toolbar-btn is-active text-xs px-3"
                      onClick={() =>
                        onPlayAudio({
                          kind: 'tts',
                          title: `Seatat — ${activeSeatatHour.title.en ?? activeSeatatHour.id}`,
                          lang: 'am',
                          chunks: activeSeatatHour.am!.split('\n\n').filter(Boolean),
                          provider: 'Seatat Read-Aloud'
                        })
                      }
                    >
                      <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        Read Office Aloud ({hasDeviceSpeechVoice('am') ? 'AM' : 'AM Offline'})
                      </span>
                    </button>
                  )}
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    Ge&apos;ez &amp; Amharic
                  </span>
                </div>
              </div>
              {renderMissingLangBanner(
                seatatCols.missingRequestedLangs,
                (['gez', 'am'] as const).filter((l) => Boolean(activeSeatatHour[l]))
              )}
              {activeSeatatHour.audioLinks && activeSeatatHour.audioLinks.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {activeSeatatHour.audioLinks.map((a) =>
                    !a.needsTranscode ? (
                      <button
                        key={a.url}
                        type="button"
                        className="toolbar-btn is-active text-xs px-3"
                        onClick={() =>
                          onPlayAudio({
                            kind: 'direct',
                            url: a.url,
                            title: `Seatat — ${a.label}`,
                            lang: 'gez',
                            tier: 'human',
                            provider: 'ethiopianorthodox.org'
                          })
                        }
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{a.label}</span>
                      </button>
                    ) : (
                      <a
                        key={a.url}
                        href={a.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="toolbar-btn text-xs px-2.5"
                      >
                        <span>{a.label} (WMA)</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )
                  )}
                </div>
              )}
              <div
                className="reading-surface verse-columns items-start"
                data-cols={String(Math.min(2, Math.max(1, seatatCols.effectiveColumns.length)))}
              >
                {seatatCols.effectiveColumns.map((lang) => {
                  const text = lang === 'gez' ? activeSeatatHour.gez : activeSeatatHour.am;
                  if (!text) return null;
                  return (
                    <div
                      key={lang}
                      lang={lang}
                      className={`${lang === 'gez' ? 'script-gez' : 'script-am'} space-y-2`}
                    >
                      {seatatCols.effectiveColumns.length > 1 && (
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                          {lang === 'gez' ? "Ge'ez (ግዕዝ)" : 'Amharic (አማርኛ)'}
                        </h3>
                      )}
                      {text.split('\n\n').map((p, i) => (
                        <p key={i}>{wrapEthiopicPunct(p)}</p>
                      ))}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* 6. 32 Melka'a */}
      {module === 'melkaa' && !melkaaIndex && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-sm text-[var(--text-secondary)]">
          Loading 32 Melka&apos;a Hymns…
        </section>
      )}
      {module === 'melkaa' && melkaaIndex && (
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <aside className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 max-h-[65dvh] overflow-y-auto space-y-1">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)] px-2 pb-1">
              32 Melka&apos;a Hymns (Ge&apos;ez)
            </h2>
            {melkaaIndex.entries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-sm ${
                  selectedMelkaaPath === entry.path
                    ? 'bg-[var(--accent-crimson)] text-[var(--accent-crimson-text)] font-semibold'
                    : 'hover:bg-[var(--bg-elevated)]'
                }`}
                onClick={() => setSelectedMelkaaPath(entry.path)}
              >
                <span className="block truncate">{cleanMelkaaTitle(entry.title.en, entry.id)}</span>
                <span className="block text-xs opacity-80" lang="gez">
                  {cleanMelkaaTitle(entry.title.gez ?? entry.title.am, entry.id)}
                </span>
              </button>
            ))}
          </aside>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3 min-w-0">
            {melkaaEntry ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                  <div>
                    <h2 className="text-lg font-bold">
                      {cleanMelkaaTitle(melkaaEntry.title.en, melkaaEntry.id)}
                    </h2>
                    <p className="text-sm script-gez text-[var(--text-secondary)]" lang="gez">
                      {cleanMelkaaTitle(melkaaEntry.title.gez ?? melkaaEntry.title.am, melkaaEntry.id)}
                    </p>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    Ge&apos;ez text only
                  </span>
                </div>
                <div className="reading-surface script-gez !max-w-none space-y-3" lang="gez">
                  {(melkaaEntry.stanzas && melkaaEntry.stanzas.length > 0
                    ? melkaaEntry.stanzas.map((s) => s.gez ?? s.am ?? '')
                    : (melkaaEntry.gez ?? melkaaEntry.am ?? '').split('\n\n')
                  ).map((stanza, i) => (
                    <p key={i} className="leading-relaxed">
                      <span className={prefs.rubricRed ? 'eotc-rubric mr-1.5' : 'mr-1.5 font-semibold'}>
                        {prefs.geezNumerals ? `${toGeezNumeral(i + 1)}.` : `${i + 1}.`}
                      </span>
                      {formatMelkaaStanza(stanza)}
                    </p>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">Select a Melka&apos;a hymn…</p>
            )}
          </section>
        </div>
      )}

      {/* 7. Qiddase, Gebre Hemamat, Arganon, Haymanote Abew Companions */}
      {module === 'companions' && companions.length === 0 && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-sm text-[var(--text-secondary)]">
          Loading Qiddase &amp; Companion texts…
        </section>
      )}
      {module === 'companions' && companions.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {companions.map((comp) => (
            <article
              key={comp.id}
              className="min-w-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3"
            >
              <div className="min-w-0">
                <h2 className="text-lg font-bold break-words">{comp.title.en}</h2>
                <p className="text-sm script-am text-[var(--text-secondary)] break-words" lang="am">
                  {comp.title.am}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1 break-words">{comp.description}</p>
              </div>

              {comp.pdfs.length > 0 && (
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    Verified EOTC PDF Editions
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {comp.pdfs.map((pdf) => (
                      <a
                        key={pdf.url}
                        href={pdf.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="toolbar-btn text-xs px-2.5 max-w-full"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{pdf.label}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {comp.audio.length > 0 && (
                <div className="space-y-1.5 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    Recordings ({comp.audio.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                    {comp.audio.map((track) =>
                      !track.needsTranscode ? (
                        <button
                          key={track.url}
                          type="button"
                          className="toolbar-btn text-xs px-2.5 max-w-full"
                          onClick={() =>
                            onPlayAudio({
                              kind: 'direct',
                              url: track.url,
                              title: `${comp.title.en} — ${track.label}`,
                              lang: 'gez',
                              tier: 'human',
                              provider: 'ethiopianorthodox.org'
                            })
                          }
                        >
                          <Play className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{track.label}</span>
                        </button>
                      ) : (
                        <a
                          key={track.url}
                          href={track.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="toolbar-btn text-xs px-2.5 opacity-80 max-w-full"
                          title="Legacy WMA requires external player or transcode"
                        >
                          <span className="truncate">{track.label} (WMA)</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      )
                    )}
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
