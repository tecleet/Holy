import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  parseSmartReference,
  type EnochJubileesCrosswalk,
  type Manifest,
  type PsalmsCrosswalk
} from '@biblevdawit/core';
import {
  fetchEnochJubileesCrosswalk,
  fetchManifest,
  fetchPsalmsCrosswalk
} from './lib/dataClient';
import {
  DEFAULT_PREFS,
  loadLocalPrefs,
  saveLocalPrefs,
  type LocalPrefs
} from './lib/db';
import { pushUserPrefsToCloud, subscribeAuthState, type SyncUserSummary } from './lib/firebaseSync';
import { TopBar, type ActiveTab } from './components/TopBar';
import { SettingsPopover } from './components/SettingsPopover';
import { BooksDrawer } from './components/BooksDrawer';
import { CommandJumpDialog, type JumpDialogTab } from './components/CommandJumpDialog';
import { TodayDashboard } from './components/TodayDashboard';
import { BibleReader } from './components/BibleReader';
import { LiturgyHub, type LiturgyModuleId } from './components/LiturgyHub';
import { LibraryView } from './components/LibraryView';
import { OfflineSyncView } from './components/OfflineSyncView';
import { StickyAudioPlayer, type AudioPlayRequest } from './components/StickyAudioPlayer';

export function App() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [psalmsCrosswalk, setPsalmsCrosswalk] = useState<PsalmsCrosswalk | null>(null);
  const [enochCrosswalk, setEnochCrosswalk] = useState<EnochJubileesCrosswalk | null>(null);
  const [prefs, setPrefs] = useState<LocalPrefs>(DEFAULT_PREFS);
  const [syncUser, setSyncUser] = useState<SyncUserSummary | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [bibleTarget, setBibleTarget] = useState<{
    canonId: string;
    chapter: number;
    verse?: number;
    highlightQuery?: string;
  }>({ canonId: 'PSA', chapter: 1 });
  const [liturgyTarget, setLiturgyTarget] = useState<{
    module: LiturgyModuleId;
    wudaseKey?: string;
    month?: number;
    day?: number;
  }>({ module: 'wudase' });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [jumpState, setJumpState] = useState<{ open: boolean; tab: JumpDialogTab }>({
    open: false,
    tab: 'jump'
  });
  const [audioRequest, setAudioRequest] = useState<AudioPlayRequest | null>(null);
  const [liveStatus, setLiveStatus] = useState('');
  const liveTimerRef = useRef<number | null>(null);

  const announce = useCallback((msg: string) => {
    if (liveTimerRef.current) window.clearTimeout(liveTimerRef.current);
    setLiveStatus('');
    liveTimerRef.current = window.setTimeout(() => {
      setLiveStatus(msg);
    }, 60);
  }, []);

  // Load local preferences, corpus manifest, crosswalks, and optional Firebase auth state
  useEffect(() => {
    void loadLocalPrefs().then((loaded) => {
      setPrefs(loaded);
      setBibleTarget({
        canonId: loaded.lastRead.canonId,
        chapter: loaded.lastRead.chapter
      });
      const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      if (meta) {
        meta.content = loaded.theme === 'system' ? 'light dark' : loaded.theme;
      }
    });

    void fetchManifest().then(setManifest).catch(() => undefined);
    void fetchPsalmsCrosswalk().then(setPsalmsCrosswalk).catch(() => undefined);
    void fetchEnochJubileesCrosswalk().then(setEnochCrosswalk).catch(() => undefined);

    const unsubAuth = subscribeAuthState(setSyncUser);
    return () => unsubAuth();
  }, []);

  // Cross-tab theme storage synchronization (per dark-mode-toggle guidance)
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key !== 'bd-theme') return;
      const val = ev.newValue;
      const nextTheme = val === 'light' || val === 'dark' ? val : 'system';
      const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      if (meta) {
        meta.content = nextTheme === 'system' ? 'light dark' : nextTheme;
      }
      setPrefs((prev) => ({ ...prev, theme: nextTheme }));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+K or '/' opens Instant Command-Jump
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setJumpState({ open: true, tab: 'jump' });
      } else if (!isEditing && e.key === '/') {
        e.preventDefault();
        setJumpState({ open: true, tab: 'search' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updatePrefs = useCallback(
    (patch: Partial<LocalPrefs>) => {
      setPrefs((prev) => {
        const next: LocalPrefs = { ...prev, ...patch, updatedAt: Date.now() };
        void saveLocalPrefs(next);
        if (syncUser?.uid) {
          void pushUserPrefsToCloud(syncUser.uid, next);
        }
        return next;
      });
    },
    [syncUser?.uid]
  );

  const navigateScripture = useCallback(
    (canonId: string, chapter: number, verse?: number, highlightQuery?: string) => {
      setBibleTarget({ canonId, chapter, verse, highlightQuery });
      setActiveTab('bible');
      updatePrefs({
        lastRead: {
          canonId,
          chapter,
          verse: verse ?? 1
        }
      });
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [updatePrefs]
  );

  const navigateLiturgy = useCallback(
    (target: string, options?: { dayKey?: string; month?: number; day?: number }) => {
      const modMap: Record<string, LiturgyModuleId> = {
        wudase: 'wudase',
        daily_prayer: 'wudase',
        anqetse_birhan: 'wudase',
        yiwedsewa_melaekt: 'wudase',
        'misbak-366': 'misbak',
        misbak: 'misbak',
        gitsawe: 'gitsawe',
        senkessar: 'senkessar',
        seatat: 'seatat',
        melkaa: 'melkaa',
        qiddase: 'companions',
        companions: 'companions'
      };
      const resolvedMod = modMap[target] ?? 'wudase';
      const resolvedDayKey =
        options?.dayKey ??
        (target === 'daily_prayer'
          ? 'daily'
          : target === 'anqetse_birhan'
            ? 'anqetse_birhan'
            : target === 'yiwedsewa_melaekt'
              ? 'yiwedsewa_melaekt'
              : undefined);
      setLiturgyTarget({
        module: resolvedMod,
        wudaseKey: resolvedDayKey,
        month: options?.month,
        day: options?.day
      });
      setActiveTab('liturgy');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  const currentBook = useMemo(
    () => manifest?.books.find((b) => b.canonId === bibleTarget.canonId),
    [manifest, bibleTarget.canonId]
  );

  // Update document title dynamically per SPA route/chapter (WCAG 2.4.2)
  useEffect(() => {
    if (activeTab === 'today') {
      document.title = 'Today in the Church | BIBLEVDAWIT';
    } else if (activeTab === 'bible') {
      const title = currentBook?.titles.en ?? bibleTarget.canonId;
      document.title = `${title} ${bibleTarget.chapter} | BIBLEVDAWIT`;
    } else if (activeTab === 'liturgy') {
      document.title = `Liturgy Hub (${liturgyTarget.module}) | BIBLEVDAWIT`;
    } else if (activeTab === 'library') {
      document.title = 'Bookmarks & Notes | BIBLEVDAWIT';
    } else {
      document.title = 'Offline Packs & Sync | BIBLEVDAWIT';
    }
  }, [activeTab, currentBook, bibleTarget.canonId, bibleTarget.chapter, liturgyTarget.module]);

  const handleJumpPsalmRef = useCallback(
    (refText: string) => {
      const parsed = parseSmartReference(refText);
      if (parsed.kind === 'scripture') {
        navigateScripture(parsed.canonId, parsed.chapter, parsed.verseStart);
      } else {
        setJumpState({ open: true, tab: 'dawit' });
      }
    },
    [navigateScripture]
  );

  return (
    <div style={{ '--reader-scale': String(prefs.fontScale) } as CSSProperties}>
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to content
      </a>

      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        drawerOpen={drawerOpen}
        onOpenDrawer={() => setDrawerOpen(true)}
        onOpenJump={(tab = 'jump') => setJumpState({ open: true, tab })}
        currentBook={currentBook}
        currentChapter={bibleTarget.chapter}
        displayMode={prefs.displayMode}
        onChangeDisplayMode={(displayMode) => updatePrefs({ displayMode })}
        geezNumerals={prefs.geezNumerals}
        settingsOpen={settingsOpen}
        onToggleSettings={() => undefined}
      />

      <SettingsPopover
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        onOpenOfflineSync={() => setActiveTab('offline')}
        onToggleStateChange={setSettingsOpen}
      />

      <BooksDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        manifest={manifest}
        canonMode={prefs.canonMode}
        onChangeCanonMode={(canonMode) => updatePrefs({ canonMode })}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        currentBookId={bibleTarget.canonId}
        onSelectBook={(canonId, ch = 1) => navigateScripture(canonId, ch)}
        onSelectLiturgyModule={(modId) => navigateLiturgy(modId)}
      />

      <CommandJumpDialog
        open={jumpState.open}
        initialTab={jumpState.tab}
        onClose={() => setJumpState((s) => ({ ...s, open: false }))}
        manifest={manifest}
        geezNumerals={prefs.geezNumerals}
        onNavigateScripture={navigateScripture}
        onNavigateLiturgy={navigateLiturgy}
      />

      <main id="main-content" tabIndex={-1} className="reader-stage">
        {activeTab === 'today' && (
          <TodayDashboard
            manifest={manifest}
            prefs={prefs}
            onOpenBible={navigateScripture}
            onOpenLiturgy={(mod, dayKey) => navigateLiturgy(mod, { dayKey })}
            onOpenDawitGrid={() => setJumpState({ open: true, tab: 'dawit' })}
            onPlayAudio={(req) => setAudioRequest(req)}
          />
        )}

        {activeTab === 'bible' && (
          <BibleReader
            manifest={manifest}
            canonId={bibleTarget.canonId}
            chapter={bibleTarget.chapter}
            targetVerse={bibleTarget.verse}
            highlightQuery={bibleTarget.highlightQuery}
            prefs={prefs}
            syncUid={syncUser?.uid ?? null}
            psalmsCrosswalk={psalmsCrosswalk}
            enochJubileesCrosswalk={enochCrosswalk}
            onNavigate={navigateScripture}
            onChangeDisplayMode={(displayMode) => updatePrefs({ displayMode })}
            onPlayAudio={(req) => setAudioRequest(req)}
            onAnnounce={announce}
            onOpenDawitGrid={() => setJumpState({ open: true, tab: 'dawit' })}
          />
        )}

        {activeTab === 'liturgy' && (
          <LiturgyHub
            module={liturgyTarget.module}
            wudaseKey={liturgyTarget.wudaseKey}
            month={liturgyTarget.month}
            day={liturgyTarget.day}
            prefs={prefs}
            onChangeDisplayMode={(displayMode) => updatePrefs({ displayMode })}
            onChangeModule={(module) => setLiturgyTarget((s) => ({ ...s, module }))}
            onJumpPsalmRef={handleJumpPsalmRef}
            onPlayAudio={(req) => setAudioRequest(req)}
          />
        )}

        {activeTab === 'library' && (
          <LibraryView onOpenBible={navigateScripture} onAnnounce={announce} />
        )}

        {activeTab === 'offline' && (
          <OfflineSyncView
            manifest={manifest}
            syncUser={syncUser}
            onBack={() => setActiveTab('today')}
            onAnnounce={announce}
          />
        )}
      </main>

      <StickyAudioPlayer
        manifest={manifest}
        request={audioRequest}
        prefs={prefs}
        onUpdatePrefs={updatePrefs}
        onNavigateChapter={(cId, ch) => {
          navigateScripture(cId, ch);
          setAudioRequest({
            kind: 'chapter',
            canonId: cId,
            chapter: ch,
            title: `${manifest?.books.find((b) => b.canonId === cId)?.titles.en ?? cId} ${ch}`
          });
        }}
        onClose={() => setAudioRequest(null)}
        onAnnounce={announce}
      />

      {/* Centralized single aria-live="polite" region per accessibility guidance */}
      <p role="status" aria-live="polite" className="visually-hidden">
        {liveStatus}
      </p>
    </div>
  );
}
