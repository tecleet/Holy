import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileText, Play } from 'lucide-react';
import {
  ETHIOPIAN_MONTHS,
  getTodayWorshipSummary,
  type GitsaweMonth,
  type LiturgyCompanion,
  type MelkaaEntry,
  type MelkaaIndex,
  type MisbakDay,
  type SeatatData,
  type SenkessarMonth,
  type WudaseData
} from '@biblevdawit/core';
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

function formatLiturgicalLine(line: string, rubricRed: boolean): { text: string; isRubric: boolean } {
  const isRubric =
    rubricRed &&
    (line.includes('[Rubric]') ||
      line.includes('ሰአሊ ለነ ቅድስት') ||
      line.includes('ለምኝልን') ||
      line.startsWith('ሥርዓት') ||
      line.startsWith('ምዕራፍ'));
  return { text: line, isRubric };
}

export function LiturgyHub({
  module,
  wudaseKey,
  month,
  day,
  prefs,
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

  useEffect(() => {
    if (wudaseKey) setSelectedWudaseKey(wudaseKey);
  }, [wudaseKey]);

  useEffect(() => {
    if (month) setSelectedMonth(month);
    if (day) setSelectedDay(day);
  }, [month, day]);

  useEffect(() => {
    let active = true;
    if (module === 'wudase' && !wudase) {
      void fetchWudase().then((d) => active && setWudase(d));
    } else if (module === 'misbak' && misbakDays.length === 0) {
      void fetchMisbak366().then((d) => active && setMisbakDays(d.days));
    } else if (module === 'gitsawe') {
      void fetchGitsaweMonth(selectedMonth).then((d) => active && setGitsawe(d));
    } else if (module === 'senkessar') {
      void fetchSenkessarMonth(selectedMonth).then((d) => active && setSenkessar(d));
    } else if (module === 'seatat' && !seatat) {
      void fetchSeatat().then((d) => {
        if (!active) return;
        setSeatat(d);
        if (d.hours[0]) setSelectedSeatatId(d.hours[0].id);
      });
    } else if (module === 'melkaa' && !melkaaIndex) {
      void fetchMelkaaIndex().then((idx) => {
        if (!active) return;
        setMelkaaIndex(idx);
        const maryam = idx.entries.find((e) => e.id === 'malke_maryam') ?? idx.entries[0];
        if (maryam) setSelectedMelkaaPath(maryam.path);
      });
    } else if (module === 'companions' && companions.length === 0) {
      void fetchLiturgyCompanions().then((c) => active && setCompanions(c.companions));
    }
    return () => {
      active = false;
    };
  }, [module, selectedMonth, wudase, misbakDays.length, seatat, melkaaIndex, companions.length]);

  useEffect(() => {
    if (!selectedMelkaaPath) return;
    let active = true;
    void fetchMelkaaEntry(selectedMelkaaPath).then((entry) => {
      if (active) setMelkaaEntry(entry);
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
  const activeSeatatHour = seatat?.hours.find((h) => h.id === selectedSeatatId);

  const monthMaxDays = selectedMonth === 13 ? 6 : 30;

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
      {module === 'wudase' && wudase && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {Object.values(wudase.sections).map((sec) => (
              <button
                key={sec.id}
                type="button"
                className={`toolbar-btn text-xs px-2.5 ${
                  selectedWudaseKey === sec.id ? 'is-active' : ''
                }`}
                onClick={() => setSelectedWudaseKey(sec.id)}
              >
                {sec.id.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          {activeWudase && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <h2 className="text-lg font-bold">{activeWudase.title.en ?? activeWudase.id}</h2>
                  <p className="text-sm script-am text-[var(--text-secondary)]" lang="am">
                    {activeWudase.title.am}
                  </p>
                  {activeWudase.title.gez && (
                    <p className="text-xs script-gez text-[var(--text-secondary)]" lang="gez">
                      {activeWudase.title.gez}
                    </p>
                  )}
                </div>

                {activeWudase.audioUrl && (
                  <button
                    type="button"
                    className="toolbar-btn is-active px-3.5"
                    onClick={() =>
                      onPlayAudio({
                        kind: 'direct',
                        url: activeWudase.audioUrl!,
                        title: activeWudase.title.en ?? activeWudase.id,
                        lang: 'gez',
                        tier: activeWudase.audioTier ?? 'human',
                        provider: 'tecleet/wudasemariam'
                      })
                    }
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    <span>Play Audio</span>
                  </button>
                )}
              </div>

              {!activeWudase.content.en && (
                <p className="text-xs px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                  English translation unavailable for this section — displaying Ge&apos;ez &amp; Amharic.
                </p>
              )}

              <div className="reading-surface verse-columns" data-cols={activeWudase.content.en ? '3' : '2'}>
                {(['gez', 'am', 'en'] as const).map((lang) => {
                  const raw = activeWudase.content[lang];
                  if (!raw) return null;
                  const scriptClass =
                    lang === 'en' ? 'script-en' : lang === 'am' ? 'script-am' : 'script-gez';
                  return (
                    <div key={lang} lang={lang} className={`space-y-2 ${scriptClass}`}>
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        {lang === 'gez' ? "Ge'ez" : lang === 'am' ? 'Amharic' : 'English'}
                      </h3>
                      {raw.split('\n').map((line, idx) => {
                        const fmt = formatLiturgicalLine(line, prefs.rubricRed);
                        return (
                          <p key={idx} className={fmt.isRubric ? 'eotc-rubric' : undefined}>
                            {fmt.text}
                          </p>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {activeWudase.zemaLinks && activeWudase.zemaLinks.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-1.5">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    Traditional Zema Chants (Legacy .wma format — external EOTC archive)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeWudase.zemaLinks.map((z) => (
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
                    ))}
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
                    Ge&apos;ez text only · {activeMisbak.type ?? 'daily'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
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
                      className="toolbar-btn is-active px-3.5"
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
              <blockquote
                lang="gez"
                className="reading-surface script-gez rounded-xl bg-[var(--bg-surface)] p-4 border-s-4 border-[var(--accent-crimson)] space-y-1.5"
              >
                {activeMisbak.lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </blockquote>
            </>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">Loading Misbak entry…</p>
          )}
        </section>
      )}

      {/* 3. Gitsawe */}
      {module === 'gitsawe' && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">
              Gitsawe — {ETHIOPIAN_MONTHS[selectedMonth - 1]?.en} {selectedDay}
            </h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
              Ge&apos;ez &amp; Amharic only
            </span>
          </div>
          {activeGitsawe ? (
            <div className="space-y-3 reading-surface">
              {activeGitsawe.commemoration && (
                <p className="script-am font-semibold text-[var(--rubric-red)]" lang="am">
                  {activeGitsawe.commemoration}
                </p>
              )}
              {activeGitsawe.readings && (
                <dl className="space-y-2">
                  {Object.entries(activeGitsawe.readings).map(([k, v]) => (
                    <div
                      key={k}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
                    >
                      <dt className="font-bold text-sm text-[var(--accent-crimson)]" lang="gez">
                        {k}
                      </dt>
                      <dd className="text-sm script-gez mt-1" lang="gez">
                        {v}
                      </dd>
                    </div>
                  ))}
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
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">
              Senkessar — {ETHIOPIAN_MONTHS[selectedMonth - 1]?.en} {selectedDay}
            </h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
              Ge&apos;ez &amp; Amharic
            </span>
          </div>
          {activeSenkessar ? (
            <div className="reading-surface verse-columns" data-cols={activeSenkessar.gez && activeSenkessar.am ? '2' : '1'}>
              {activeSenkessar.gez && (
                <div lang="gez" className="script-gez space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    Ge&apos;ez (ግዕዝ)
                  </h3>
                  {activeSenkessar.gez.split('\n\n').map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              )}
              {activeSenkessar.am && (
                <div lang="am" className="script-am space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    Amharic (አማርኛ)
                  </h3>
                  {activeSenkessar.am.split('\n\n').map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-[var(--text-secondary)]">Loading Senkessar…</p>
          )}
        </section>
      )}

      {/* 5. Seatat */}
      {module === 'seatat' && seatat && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {seatat.hours.map((h) => (
              <button
                key={h.id}
                type="button"
                className={`toolbar-btn text-xs px-2.5 ${
                  selectedSeatatId === h.id ? 'is-active' : ''
                }`}
                onClick={() => setSelectedSeatatId(h.id)}
              >
                {h.title.am ?? h.title.en ?? h.id}
              </button>
            ))}
          </div>
          {activeSeatatHour && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">
                  {activeSeatatHour.title.en ?? activeSeatatHour.id} ·{' '}
                  <span lang="am">{activeSeatatHour.title.am}</span>
                </h2>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                  Amharic / Ge&apos;ez
                </span>
              </div>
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
              <div className="reading-surface script-am space-y-2" lang="am">
                {(activeSeatatHour.am || activeSeatatHour.gez || '').split('\n\n').map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* 6. 32 Melka'a */}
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
                <span className="block truncate">{entry.title.en ?? entry.id}</span>
                <span className="block text-xs opacity-80" lang="gez">
                  {entry.title.gez ?? entry.title.am}
                </span>
              </button>
            ))}
          </aside>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3">
            {melkaaEntry ? (
              <>
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                  <div>
                    <h2 className="text-lg font-bold">{melkaaEntry.title.en ?? melkaaEntry.id}</h2>
                    <p className="text-sm script-gez text-[var(--text-secondary)]" lang="gez">
                      {melkaaEntry.title.gez ?? melkaaEntry.title.am}
                    </p>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    Ge&apos;ez text only
                  </span>
                </div>
                <div className="reading-surface script-gez space-y-3" lang="gez">
                  {(melkaaEntry.stanzas && melkaaEntry.stanzas.length > 0
                    ? melkaaEntry.stanzas.map((s) => s.gez ?? s.am ?? '')
                    : (melkaaEntry.gez ?? melkaaEntry.am ?? '').split('\n\n')
                  ).map((stanza, i) => (
                    <p key={i} className="leading-relaxed">
                      <span className={prefs.rubricRed ? 'eotc-rubric mr-1.5' : 'mr-1.5'}>
                        {i + 1}.
                      </span>
                      {stanza}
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
      {module === 'companions' && (
        <div className="grid gap-4 md:grid-cols-2">
          {companions.map((comp) => (
            <article
              key={comp.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 space-y-3"
            >
              <div>
                <h2 className="text-lg font-bold">{comp.title.en}</h2>
                <p className="text-sm script-am text-[var(--text-secondary)]" lang="am">
                  {comp.title.am}
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">{comp.description}</p>
              </div>

              {comp.pdfs.length > 0 && (
                <div className="space-y-1">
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
                        className="toolbar-btn text-xs px-2.5"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{pdf.label}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {comp.audio.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                    Recordings ({comp.audio.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
                    {comp.audio.map((track) =>
                      !track.needsTranscode ? (
                        <button
                          key={track.url}
                          type="button"
                          className="toolbar-btn text-xs px-2.5"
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
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>{track.label}</span>
                        </button>
                      ) : (
                        <a
                          key={track.url}
                          href={track.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="toolbar-btn text-xs px-2.5 opacity-80"
                          title="Legacy WMA requires desktop/transcode"
                        >
                          <span>{track.label} (WMA)</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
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
