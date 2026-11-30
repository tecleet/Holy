import { useEffect, useRef, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import type { CanonMode, LangCode, ThemePreference } from '@biblevdawit/core';
import type { LocalPrefs } from '../lib/db';

interface SettingsPopoverProps {
  prefs: LocalPrefs;
  onUpdatePrefs: (patch: Partial<LocalPrefs>) => void;
  onOpenOfflineSync: () => void;
  onToggleStateChange: (open: boolean) => void;
}

const PARALLEL_PAIRS: Array<{ pair: [LangCode, LangCode]; label: string }> = [
  { pair: ['gez', 'am'], label: "Ge'ez + Amharic (ግዕዝ + አማ)" },
  { pair: ['gez', 'en'], label: "Ge'ez + English (ግዕዝ + EN)" },
  { pair: ['am', 'en'], label: 'Amharic + English (አማ + EN)' }
];

const CANON_OPTIONS: Array<{ value: CanonMode; label: string; desc: string }> = [
  { value: 'narrow-81', label: 'EOTC 81+ (Narrow)', desc: '66 + Ethiopic & LXX Deuterocanon (85 books)' },
  { value: 'broad-81', label: 'EOTC 81+ (Broader)', desc: 'Full 89-book corpus incl. Qalementos & Didascalia' },
  { value: 'protestant-66', label: '66 Books', desc: 'Standard 39 OT + 27 NT canon' }
];

export function SettingsPopover({
  prefs,
  onUpdatePrefs,
  onOpenOfflineSync,
  onToggleStateChange
}: SettingsPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [osDark, setOsDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setOsDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Viewport-aware fallback positioning ONLY when CSS Anchor Positioning (position-area) is absent
  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;

    const onToggle = (ev: Event) => {
      const toggleEv = ev as ToggleEvent;
      const isOpen = toggleEv.newState === 'open';
      onToggleStateChange(isOpen);
      if (!isOpen) return;
      if (typeof CSS !== 'undefined' && CSS.supports('position-area', 'block-end')) return;

      const trigger = document.querySelector<HTMLElement>('.settings-trigger');
      if (!trigger) return;
      const tr = trigger.getBoundingClientRect();
      const pop = el.getBoundingClientRect();
      const top = tr.bottom + pop.height + 12 <= window.innerHeight ? tr.bottom + 8 : Math.max(8, tr.top - pop.height - 8);
      const left = Math.max(8, Math.min(tr.right - pop.width, window.innerWidth - pop.width - 8));
      el.style.top = `${top}px`;
      el.style.left = `${left}px`;
    };

    el.addEventListener('toggle', onToggle);
    return () => el.removeEventListener('toggle', onToggle);
  }, [onToggleStateChange]);

  const setTheme = (theme: ThemePreference) => {
    try {
      if (theme === 'system') {
        localStorage.removeItem('bd-theme');
      } else {
        localStorage.setItem('bd-theme', theme);
      }
    } catch {
      // Ignore storage failures
    }
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) {
      meta.content = theme === 'system' ? 'light dark' : theme;
    }
    onUpdatePrefs({ theme });
  };

  const pairKey = prefs.parallelPair.join(',');

  return (
    <div
      ref={popoverRef}
      id="settings-popover"
      popover="auto"
      className="settings-popover"
      aria-label="Reader settings"
    >
      <div className="space-y-4 text-sm">
        <div>
          <p className="font-semibold mb-1.5">Appearance Theme</p>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              className={`toolbar-btn justify-center text-xs px-2 ${prefs.theme === 'system' ? 'is-active' : ''}`}
              aria-pressed={prefs.theme === 'system'}
              onClick={() => setTheme('system')}
            >
              <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              <span>System ({osDark ? 'dark' : 'light'})</span>
            </button>
            <button
              type="button"
              className={`toolbar-btn justify-center text-xs px-2 ${prefs.theme === 'light' ? 'is-active' : ''}`}
              aria-pressed={prefs.theme === 'light'}
              onClick={() => setTheme('light')}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Vellum</span>
            </button>
            <button
              type="button"
              className={`toolbar-btn justify-center text-xs px-2 ${prefs.theme === 'dark' ? 'is-active' : ''}`}
              aria-pressed={prefs.theme === 'dark'}
              onClick={() => setTheme('dark')}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="canon-mode-select" className="block font-semibold mb-1">
            Scripture Canon
          </label>
          <select
            id="canon-mode-select"
            className="w-full rounded-lg border px-2.5 py-1.5 bg-[var(--bg-page)] border-[var(--border-subtle)] text-[var(--text-primary)]"
            value={prefs.canonMode}
            onChange={(e) => onUpdatePrefs({ canonMode: e.target.value as CanonMode })}
          >
            {CANON_OPTIONS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label} — {c.desc}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="parallel-pair-select" className="block font-semibold mb-1">
            2-Column Pair
          </label>
          <select
            id="parallel-pair-select"
            className="w-full rounded-lg border px-2.5 py-1.5 bg-[var(--bg-page)] border-[var(--border-subtle)] text-[var(--text-primary)]"
            value={pairKey}
            onChange={(e) => {
              const [a, b] = e.target.value.split(',') as [LangCode, LangCode];
              onUpdatePrefs({ parallelPair: [a, b] });
            }}
          >
            {PARALLEL_PAIRS.map((p) => (
              <option key={p.pair.join(',')} value={p.pair.join(',')}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="reader-font-scale" className="font-semibold">
              Reading Scale
            </label>
            <span className="text-xs text-[var(--text-secondary)]">
              {Math.round(prefs.fontScale * 100)}%
            </span>
          </div>
          <input
            id="reader-font-scale"
            type="range"
            min="0.85"
            max="1.75"
            step="0.05"
            value={prefs.fontScale}
            onChange={(e) => onUpdatePrefs({ fontScale: Number.parseFloat(e.target.value) })}
            className="w-full"
          />
        </div>

        <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span>EOTC Rubric Red Text</span>
            <input
              type="checkbox"
              checked={prefs.rubricRed}
              onChange={(e) => onUpdatePrefs({ rubricRed: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span>Ge&apos;ez Numerals (፩..፻፶)</span>
            <input
              type="checkbox"
              checked={prefs.geezNumerals}
              onChange={(e) => onUpdatePrefs({ geezNumerals: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span>Psalm Ge&apos;ez/LXX Badges</span>
            <input
              type="checkbox"
              checked={prefs.psalmLxxBadges}
              onChange={(e) => onUpdatePrefs({ psalmLxxBadges: e.target.checked })}
            />
          </label>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-2.5 flex justify-end">
          <button
            type="button"
            className="toolbar-btn w-full justify-center"
            onClick={() => {
              popoverRef.current?.hidePopover?.();
              onOpenOfflineSync();
            }}
          >
            Offline Packs &amp; Cloud Sync
          </button>
        </div>
      </div>
    </div>
  );
}
