import { useEffect, useRef } from 'react';
import { BookOpen, Calendar, Menu, Search, Settings, Sparkles } from 'lucide-react';
import type { BookMeta } from '@biblevdawit/core';
import { toGeezNumeral } from '@biblevdawit/core';
import type { ReaderDisplayMode } from '../lib/db';
import { attachToolbarRovingFallback } from '../lib/polyfills';

export type ActiveTab = 'today' | 'bible' | 'liturgy' | 'library' | 'offline';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  drawerOpen: boolean;
  onOpenDrawer: () => void;
  onOpenJump: (initialTab?: 'jump' | 'dawit' | 'search') => void;
  currentBook?: BookMeta;
  currentChapter: number;
  displayMode: ReaderDisplayMode;
  onChangeDisplayMode: (mode: ReaderDisplayMode) => void;
  geezNumerals: boolean;
  settingsOpen: boolean;
  onToggleSettings: () => void;
}

const DISPLAY_MODES: Array<{ id: ReaderDisplayMode; label: string; title: string }> = [
  { id: 'en', label: 'EN', title: 'English only' },
  { id: 'am', label: 'አማ', title: 'Amharic only' },
  { id: 'gez', label: 'ግዕዝ', title: "Ge'ez only" },
  { id: '2col', label: '2-Col', title: 'Parallel 2-column' },
  { id: '3col', label: '3-Col', title: 'Trilingual 3-column / Interlinear' }
];

export function TopBar({
  activeTab,
  onSelectTab,
  drawerOpen,
  onOpenDrawer,
  onOpenJump,
  currentBook,
  currentChapter,
  displayMode,
  onChangeDisplayMode,
  geezNumerals,
  settingsOpen,
  onToggleSettings
}: TopBarProps) {
  const headerRef = useRef<HTMLElement>(null);
  const langToolbarRef = useRef<HTMLDivElement>(null);

  // Scroll-state fallback ONLY when CSS scroll-state container queries are unsupported
  useEffect(() => {
    const bar = headerRef.current;
    if (!bar) return;
    if (typeof CSS !== 'undefined' && CSS.supports('container-type', 'scroll-state')) {
      return;
    }
    let lastY = window.scrollY;
    const onScroll = () => {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.max(0, Math.min(window.scrollY, maxScroll));
      if (y === lastY) return;
      bar.classList.toggle('is-hidden', y > lastY && y > bar.offsetHeight);
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => attachToolbarRovingFallback(langToolbarRef.current), []);

  const locationLabel = (() => {
    if (activeTab === 'today') return 'Today · ዛሬ';
    if (activeTab === 'liturgy') return 'Liturgy · ጸሎት';
    if (activeTab === 'library') return 'Notes & Bookmarks';
    if (activeTab === 'offline') return 'Offline & Sync';
    if (!currentBook) return 'Mezmure Dawit';
    const chDisplay = geezNumerals ? toGeezNumeral(currentChapter) : String(currentChapter);
    return `${currentBook.titles.en.split(' (')[0]} ${currentChapter} · ${chDisplay}`;
  })();

  return (
    <header ref={headerRef} className="top-bar">
      <div className="top-bar-inner">
        <div className="top-bar-left">
          <button
            id="drawer-open"
            type="button"
            className="toolbar-btn px-2.5"
            aria-label="Open books and liturgy menu"
            aria-expanded={drawerOpen}
            aria-controls="nav-drawer"
            onClick={onOpenDrawer}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline font-semibold tracking-tight">BIBLEVDAWIT</span>
          </button>

          <nav aria-label="Primary sections" className="hidden md:flex items-center gap-1">
            <button
              type="button"
              className={`toolbar-btn ${activeTab === 'today' ? 'is-active' : ''}`}
              aria-current={activeTab === 'today' ? 'page' : undefined}
              onClick={() => onSelectTab('today')}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Today</span>
            </button>
            <button
              type="button"
              className={`toolbar-btn ${activeTab === 'bible' ? 'is-active' : ''}`}
              aria-current={activeTab === 'bible' ? 'page' : undefined}
              onClick={() => onSelectTab('bible')}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bible</span>
            </button>
            <button
              type="button"
              className={`toolbar-btn ${activeTab === 'liturgy' ? 'is-active' : ''}`}
              aria-current={activeTab === 'liturgy' ? 'page' : undefined}
              onClick={() => onSelectTab('liturgy')}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Liturgy</span>
            </button>
          </nav>

          <button
            type="button"
            className="toolbar-btn location-pill max-w-[14rem] sm:max-w-[18rem] truncate"
            title="Instant Jump (⌘K or /)"
            onClick={() => onOpenJump('jump')}
          >
            <span className="truncate font-medium">{locationLabel}</span>
            <kbd className="hidden lg:inline-block rounded px-1 text-[0.7rem] opacity-75 border border-current/25">
              ⌘K
            </kbd>
          </button>
        </div>

        <div className="top-bar-right">
          <button
            type="button"
            className="toolbar-btn lang-mode-cycle is-active px-2.5 text-xs"
            aria-label={`Switch reading mode (current: ${DISPLAY_MODES.find((m) => m.id === displayMode)?.title ?? displayMode})`}
            title="Tap to cycle reading mode (EN / አማ / ግዕዝ / 2-Col / 3-Col)"
            onClick={() => {
              const idx = DISPLAY_MODES.findIndex((m) => m.id === displayMode);
              const next = DISPLAY_MODES[(idx + 1) % DISPLAY_MODES.length] ?? DISPLAY_MODES[0]!;
              onChangeDisplayMode(next.id);
            }}
          >
            {DISPLAY_MODES.find((m) => m.id === displayMode)?.label ?? displayMode}
          </button>

          <div
            ref={langToolbarRef}
            role="toolbar"
            aria-label="Reading language mode"
            className="lang-toolbar-group"
            {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
          >
            {DISPLAY_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className="toolbar-btn px-2 sm:px-2.5 text-xs sm:text-sm"
                aria-pressed={displayMode === m.id}
                title={m.title}
                onClick={() => onChangeDisplayMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="toolbar-btn px-2.5"
            aria-label="Search full scripture"
            title="Search scripture (⌘K)"
            onClick={() => onOpenJump('search')}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            className="toolbar-btn settings-trigger px-2.5"
            aria-label="Reader settings and themes"
            aria-expanded={settingsOpen}
            aria-controls="settings-popover"
            popoverTarget="settings-popover"
            popoverTargetAction="toggle"
            onClick={onToggleSettings}
            title="Display, theme, and canon settings"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
