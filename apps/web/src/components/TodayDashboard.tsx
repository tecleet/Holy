import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Compass,
  Headphones,
  Play,
  Sparkles,
  Volume2
} from 'lucide-react';
import {
  EOTC_CANON_REGISTRY,
  getTodayWorshipSummary,
  toGeezNumeral,
  type GitsaweDay,
  type Manifest,
  type MisbakDay,
  type SenkessarDay,
  type WudaseData
} from '@biblevdawit/core';
import {
  fetchGitsaweMonth,
  fetchMisbak366,
  fetchSenkessarMonth,
  fetchWudase
} from '../lib/dataClient';
import type { LocalPrefs } from '../lib/db';
import type { AudioPlayRequest } from './StickyAudioPlayer';

interface TodayDashboardProps {
  manifest: Manifest | null;
  prefs: LocalPrefs;
  onOpenBible: (canonId: string, chapter: number, verse?: number) => void;
  onOpenLiturgy: (module: 'wudase' | 'misbak' | 'gitsawe' | 'senkessar' | 'seatat' | 'melkaa' | 'companions', dayKey?: string) => void;
  onOpenDawitGrid: () => void;
  onPlayAudio: (req: AudioPlayRequest) => void;
}

export function TodayDashboard({
  manifest,
  prefs,
  onOpenBible,
  onOpenLiturgy,
  onOpenDawitGrid,
  onPlayAudio
}: TodayDashboardProps) {
  const today = useMemo(() => getTodayWorshipSummary(), []);
  const [wudase, setWudase] = useState<WudaseData | null>(null);
  const [misbakDay, setMisbakDay] = useState<MisbakDay | null>(null);
  const [gitsaweDay, setGitsaweDay] = useState<GitsaweDay | null>(null);
  const [senkessarDay, setSenkessarDay] = useState<SenkessarDay | null>(null);

  useEffect(() => {
    let active = true;
    const { liturgyMonth, liturgyDay } = today;

    void fetchWudase()
      .then((d) => active && setWudase(d))
      .catch(() => undefined);

    void fetchMisbak366()
      .then((d) => {
        if (!active) return;
        const match = d.days.find(
          (item) => item.monthIndex === liturgyMonth && item.ethiopianDay === liturgyDay
        );
        setMisbakDay(match ?? d.days[0] ?? null);
      })
      .catch(() => undefined);

    void fetchGitsaweMonth(liturgyMonth)
      .then((m) => {
        if (!active) return;
        const match = m.days.find((d) => d.ethiopianDay === liturgyDay);
        setGitsaweDay(match ?? m.days[0] ?? null);
      })
      .catch(() => undefined);

    void fetchSenkessarMonth(liturgyMonth)
      .then((m) => {
        if (!active) return;
        const match = m.days.find((d) => d.ethiopianDay === liturgyDay);
        setSenkessarDay(match ?? m.days[0] ?? null);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [today]);

  const lastBook = useMemo(() => {
    const list = manifest?.books ?? EOTC_CANON_REGISTRY;
    return list.find((b) => b.canonId === prefs.lastRead.canonId);
  }, [manifest, prefs.lastRead.canonId]);

  const todayWudaseSection = wudase?.sections?.[today.wudaseKey];
  const wudaseExcerpt =
    todayWudaseSection?.content?.gez?.split('\n')[0] ??
    todayWudaseSection?.content?.am?.split('\n')[0] ??
    '';

  const senkessarPreview = useMemo(() => {
    if (!senkessarDay) return '';
    const raw = senkessarDay.am || senkessarDay.gez || '';
    return raw.replace(/\s+/g, ' ').trim().slice(0, 220);
  }, [senkessarDay]);

  const gitsaweReadings = useMemo(() => {
    if (!gitsaweDay?.readings) return [];
    return Object.entries(gitsaweDay.readings).slice(0, 2);
  }, [gitsaweDay]);

  const senkessarExcerpt = senkessarPreview.replace(/፡(?=[^\s])/g, '፡\u200B');

  return (
    <div className="space-y-6">
      {/* Zero-network Ethiopian Calendar Banner */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-crimson)] flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Today in the Ethiopian Orthodox Church</span>
            </p>
            <h1 className="heading-fluid">{today.ethiopianDate.formattedEn}</h1>
            <p className="text-base script-am text-[var(--text-primary)]" lang="am">
              {today.ethiopianDate.formattedAm}
            </p>
            <p className="text-sm script-gez text-[var(--text-secondary)]" lang="gez">
              {today.ethiopianDate.formattedGeez}
              {today.ethiopianDate.isLeapYear ? ' · ዘመነ ሉቃስ (Leap Year)' : ''}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="toolbar-btn is-active px-3.5 py-2"
              onClick={() => onOpenBible('PSA', today.dawitRange.start)}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Today&apos;s Dawit ({today.dawitRange.labelEn})</span>
            </button>
            <button
              type="button"
              className="toolbar-btn px-3.5 py-2"
              onClick={onOpenDawitGrid}
            >
              <span>Dawit 1–151 Grid</span>
            </button>
          </div>
        </div>
      </section>

      {/* Continue Reading & Audio Resume Strip */}
      <section
        aria-label="Continue reading"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="space-y-0.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            Continue Reading
          </p>
          <p className="font-semibold text-base">
            {lastBook?.titles.en ?? prefs.lastRead.canonId} {prefs.lastRead.chapter}:
            {prefs.lastRead.verse}{' '}
            {lastBook && (
              <span className="text-sm font-normal text-[var(--text-secondary)]" lang="am">
                · {lastBook.titles.am}{' '}
                {prefs.geezNumerals
                  ? toGeezNumeral(prefs.lastRead.chapter)
                  : prefs.lastRead.chapter}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="toolbar-btn px-3"
            onClick={() =>
              onPlayAudio({
                kind: 'chapter',
                canonId: prefs.lastRead.canonId,
                chapter: prefs.lastRead.chapter,
                title: `${lastBook?.titles.en ?? prefs.lastRead.canonId} ${prefs.lastRead.chapter}`
              })
            }
          >
            <Headphones className="h-4 w-4" aria-hidden="true" />
            <span>Listen</span>
          </button>
          <button
            type="button"
            className="toolbar-btn is-active px-4"
            onClick={() =>
              onOpenBible(prefs.lastRead.canonId, prefs.lastRead.chapter, prefs.lastRead.verse)
            }
          >
            <span>Resume</span>
          </button>
        </div>
      </section>

      {/* Today's 4 Core Worship Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* 1. Today's Weddase Maryam */}
        <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-crimson)]">
                1 · Today&apos;s Weddase Maryam
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                EN · አማ · ግዕዝ
              </span>
            </div>
            <h2 className="text-lg font-bold">
              {today.ethiopianDate.weekday.en} Praise ·{' '}
              <span lang="am">{today.ethiopianDate.weekday.am}</span>
            </h2>
            {wudaseExcerpt ? (
              <p className="text-sm script-gez text-[var(--text-secondary)] line-clamp-2" lang="gez">
                {wudaseExcerpt}
              </p>
            ) : (
              <p className="text-sm text-[var(--text-secondary)]">
                St. Ephrem&apos;s {today.ethiopianDate.weekday.en} praise of St. Mary in Ge&apos;ez, Amharic, and English.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              className="toolbar-btn is-active px-3.5"
              onClick={() => onOpenLiturgy('wudase', today.wudaseKey)}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Open Today&apos;s Weddase</span>
            </button>
            {todayWudaseSection?.audioUrl && (
              <button
                type="button"
                className="toolbar-btn px-3"
                onClick={() =>
                  onPlayAudio({
                    kind: 'direct',
                    url: todayWudaseSection.audioUrl!,
                    title: `Weddase Maryam — ${today.ethiopianDate.weekday.en}`,
                    lang: 'gez',
                    tier: 'human',
                    provider: 'tecleet/wudasemariam'
                  })
                }
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Play Zema</span>
              </button>
            )}
          </div>
        </article>

        {/* 2. Today's Dawit Portion */}
        <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-crimson)]">
                2 · Today&apos;s Mezmure Dawit
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                {today.dawitRange.labelAm}
              </span>
            </div>
            <h2 className="text-lg font-bold">{today.dawitRange.labelEn}</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Traditional 7-day Psalter cycle for {today.ethiopianDate.weekday.en}. Audio available in Amharic &amp; English.
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                today.dawitRange.start,
                today.dawitRange.start + 5,
                Math.min(today.dawitRange.end, today.dawitRange.start + 10),
                today.dawitRange.end
              ].map((psNum) => (
                <button
                  key={psNum}
                  type="button"
                  className="toolbar-btn text-xs px-2.5"
                  onClick={() =>
                    psNum === 151 ? onOpenBible('PS2', 1) : onOpenBible('PSA', psNum)
                  }
                >
                  Ps {psNum}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              className="toolbar-btn is-active px-3.5"
              onClick={() => onOpenBible('PSA', today.dawitRange.start)}
            >
              <span>Start Ps {today.dawitRange.start}</span>
            </button>
            <button
              type="button"
              className="toolbar-btn px-3"
              onClick={() =>
                onPlayAudio({
                  kind: 'chapter',
                  canonId: 'PSA',
                  chapter: today.dawitRange.start,
                  title: `Mezmure Dawit ${today.dawitRange.start}`
                })
              }
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>Play Ps {today.dawitRange.start}</span>
            </button>
          </div>
        </article>

        {/* 3. Today's Misbak & Gitsawe */}
        <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-crimson)]">
                3 · Today&apos;s Misbak &amp; Gitsawe
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                ግዕዝ · አማ
              </span>
            </div>
            <h2 className="text-lg font-bold">
              {today.ethiopianDate.monthInfo.en} {today.liturgyDay}{' '}
              {misbakDay?.psalmRef ? `· ${misbakDay.psalmRef}` : ''}
            </h2>
            {misbakDay && (
              <blockquote
                lang="gez"
                className={`w-full text-sm script-gez !max-w-none rounded-xl bg-[var(--bg-surface)] p-3 border-s-4 border-[var(--accent-crimson)] ${
                  prefs.rubricRed ? 'text-[var(--text-primary)]' : ''
                }`}
              >
                {misbakDay.lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </blockquote>
            )}
            {gitsaweDay?.commemoration && (
              <p className="text-xs text-[var(--text-secondary)] line-clamp-2" lang="am">
                <strong className="text-[var(--rubric-red)]">Commemoration:</strong>{' '}
                {gitsaweDay.commemoration.replace(/፡(?=[^\s])/g, '፡\u200B')}
              </p>
            )}
            {gitsaweReadings.length > 0 && (
              <ul className="text-xs text-[var(--text-secondary)] space-y-1" lang="gez">
                {gitsaweReadings.map(([k, v]) => (
                  <li key={k} className="truncate">
                    <strong>{k}:</strong> {v.replace(/፡(?=[^\s])/g, '፡\u200B')}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              className="toolbar-btn is-active px-3.5"
              onClick={() => onOpenLiturgy('gitsawe')}
            >
              <span>Open Gitsawe &amp; Misbak</span>
            </button>
            {misbakDay?.audioUrl && !misbakDay.needsTranscode && (
              <button
                type="button"
                className="toolbar-btn px-3"
                onClick={() =>
                  onPlayAudio({
                    kind: 'direct',
                    url: misbakDay.audioUrl!,
                    title: `Misbak — ${today.ethiopianDate.monthInfo.en} ${today.liturgyDay}`,
                    lang: 'gez',
                    tier: 'human',
                    provider: 'ethiopianorthodox.org'
                  })
                }
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Play Misbak Chant</span>
              </button>
            )}
          </div>
        </article>

        {/* 4. Today's Senkessar */}
        <article className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-crimson)]">
                4 · Today&apos;s Senkessar (Synaxarium)
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                ግዕዝ · አማ
              </span>
            </div>
            <h2 className="text-lg font-bold">
              {today.ethiopianDate.monthInfo.en} {today.liturgyDay} Saints
            </h2>
            {senkessarDay?.saints && senkessarDay.saints.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {senkessarDay.saints.slice(0, 3).map((s, idx) => (
                  <span
                    key={idx}
                    className="text-xs px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                    lang="am"
                  >
                    {s}
                  </span>
                ))}
              </div>
            )}
            <p className="text-sm script-am text-[var(--text-secondary)]" lang="am">
              {senkessarExcerpt || 'Loading daily Ethiopian Synaxarium readings…'}
              {senkessarExcerpt ? '…' : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              className="toolbar-btn is-active px-3.5"
              onClick={() => onOpenLiturgy('senkessar')}
            >
              <span>Read Full Senkessar</span>
            </button>
          </div>
        </article>
      </div>

      {/* Quick Canon Highlights */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Compass className="h-4 w-4 text-[var(--accent-crimson)]" aria-hidden="true" />
            <span>Explore EOTC 81+ Scripture &amp; Liturgy</span>
          </h2>
          <span className="text-xs text-[var(--text-secondary)]">
            {manifest ? `${manifest.books.length} digitized books` : 'Loading canon…'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            ['GEN', 1, 'Genesis · ዘፍጥረት'],
            ['PSA', 23, 'Psalms 23 · መዝ ፳፫'],
            ['PS2', 1, 'Psalm 151 · መዝ ፻፶፩'],
            ['1EN', 1, '1 Enoch · ሄኖክ'],
            ['JUB', 1, 'Jubilees · ኩፋሌ'],
            ['1MEQ', 1, '1 Meqabyan · ፩ መቃብያን'],
            ['SIR', 1, 'Sirach · ሲራክ'],
            ['JHN', 1, 'John · ዮሐንስ']
          ].map(([id, ch, label]) => (
            <button
              key={String(id)}
              type="button"
              className="toolbar-btn text-xs px-3"
              onClick={() => onOpenBible(String(id), Number(ch))}
            >
              {label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
