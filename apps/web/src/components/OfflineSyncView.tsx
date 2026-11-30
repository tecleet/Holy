import { useEffect, useRef, useState } from 'react';
import { Cloud, CloudOff, Download, HardDrive, LogOut, Trash2 } from 'lucide-react';
import type { Manifest } from '@biblevdawit/core';
import { getOfflinePacks, type OfflinePackRecord } from '../lib/db';
import {
  clearAllOfflinePacks,
  downloadOfflinePack,
  getStorageUsageSummary,
  type PackId,
  type PackProgress
} from '../lib/offlinePacks';
import {
  isFirebaseConfigured,
  signInGuestSync,
  signInWithGoogleSync,
  signOutSync,
  type SyncUserSummary
} from '../lib/firebaseSync';

interface OfflineSyncViewProps {
  manifest: Manifest | null;
  syncUser: SyncUserSummary | null;
  onBack?: () => void;
  onAnnounce: (msg: string) => void;
}

const PACK_CARDS: Array<{ id: PackId; title: string; subtitle: string; estSize: string }> = [
  {
    id: 'dawit',
    title: 'Mezmure Dawit (Psalms 1–151)',
    subtitle: 'All 150 canonical Psalms + Psalm 151 + Ge’ez/LXX crosswalk for instant offline prayer.',
    estSize: '~1.4 MB'
  },
  {
    id: 'liturgy',
    title: 'Daily Prayers & Liturgy Pack',
    subtitle: 'Weddase Maryam, 366 Misbak, Seatat, 32 Melka’a, current-month Gitsawe & Senkessar + Begena MP3.',
    estSize: '~2.9 MB'
  },
  {
    id: 'full-81',
    title: 'Full 81+ Bible Corpus & Search Index',
    subtitle: 'All 89 digitized books (1,707 chapters) + Ethiopic/English search shards for 100% airplane-mode use.',
    estSize: '~88 MB'
  }
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function OfflineSyncView({ manifest, syncUser, onBack, onAnnounce }: OfflineSyncViewProps) {
  const [packs, setPacks] = useState<OfflinePackRecord[]>([]);
  const [progress, setProgress] = useState<PackProgress | null>(null);
  const [storage, setStorage] = useState<{ usageBytes: number; quotaBytes: number } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshState = async () => {
    const [p, est] = await Promise.all([getOfflinePacks(), getStorageUsageSummary()]);
    setPacks(p);
    setStorage(est);
  };

  useEffect(() => {
    void refreshState();
  }, []);

  const startDownload = async (packId: PackId) => {
    if (!manifest) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setProgress({ packId, completed: 0, total: 1, bytes: 0 });
    try {
      const rec = await downloadOfflinePack(packId, manifest, setProgress, ctrl.signal);
      setProgress(null);
      await refreshState();
      onAnnounce(`Downloaded ${rec.label} (${formatBytes(rec.byteCount)})`);
    } catch (err) {
      setProgress(null);
      if ((err as Error).name !== 'AbortError') {
        onAnnounce('Offline pack download failed');
      }
    }
  };

  const handleClear = async () => {
    await clearAllOfflinePacks();
    await refreshState();
    onAnnounce('Cleared downloaded offline packs');
  };

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="heading-fluid flex items-center gap-2">
            <HardDrive className="h-5 w-5 text-[var(--accent-crimson)]" aria-hidden="true" />
            <span>Offline Packs &amp; Cloud Sync</span>
          </h1>
          {onBack && (
            <button type="button" className="toolbar-btn text-xs px-3" onClick={onBack}>
              Back to Reading
            </button>
          )}
        </div>
        <p className="text-sm text-[var(--text-secondary)]">
          Keep Mezmure Dawit, Liturgy, and the full 81+ Scripture canon stored locally on your device for offline prayer and study.
        </p>
        {storage && (
          <p className="text-xs text-[var(--text-secondary)] pt-0.5">
            Device browser storage used: <strong>{formatBytes(storage.usageBytes)}</strong> of{' '}
            {formatBytes(storage.quotaBytes)}
          </p>
        )}
      </header>

      {/* Offline Packs */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold">Downloadable Offline Packs</h2>
          {packs.length > 0 && (
            <button
              type="button"
              className="toolbar-btn text-xs px-3 text-[var(--rubric-red)]"
              onClick={() => void handleClear()}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Offline Data</span>
            </button>
          )}
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {PACK_CARDS.map((card) => {
            const installed = packs.find((p) => p.packId === card.id);
            const isDownloading = progress?.packId === card.id;
            return (
              <article
                key={card.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm">{card.title}</h3>
                    <span className="text-xs text-[var(--text-secondary)]">{card.estSize}</span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{card.subtitle}</p>
                  {installed && (
                    <p className="text-xs font-medium text-[var(--accent-crimson)]">
                      Installed · {installed.itemCount} files ({formatBytes(installed.byteCount)})
                    </p>
                  )}
                </div>

                {isDownloading && progress && (
                  <div className="space-y-1">
                    <progress
                      value={progress.completed}
                      max={Math.max(1, progress.total)}
                      className="w-full h-2"
                    />
                    <div className="flex justify-between text-[0.7rem] text-[var(--text-secondary)]">
                      <span>
                        {progress.completed} / {progress.total} files
                      </span>
                      <button
                        type="button"
                        className="underline"
                        onClick={() => abortRef.current?.abort()}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  className="toolbar-btn is-active justify-center text-xs"
                  aria-disabled={!manifest || Boolean(progress)}
                  onClick={() => void startDownload(card.id)}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{installed ? 'Refresh Pack' : 'Download Offline'}</span>
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Optional Guest-First Cloud Sync */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 space-y-3">
        <div className="flex items-center gap-2">
          {isFirebaseConfigured ? (
            <Cloud className="h-5 w-5 text-[var(--accent-crimson)]" aria-hidden="true" />
          ) : (
            <CloudOff className="h-5 w-5 text-[var(--text-secondary)]" aria-hidden="true" />
          )}
          <h2 className="text-base font-bold">Optional Cloud Sync (Firebase)</h2>
        </div>

        {!isFirebaseConfigured ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Running in <strong>zero-barrier local guest mode</strong>. Bookmarks, highlights, notes, and reading progress stay privately on your device until cloud sync is enabled.
          </p>
        ) : syncUser ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <p className="font-semibold">
                Signed in as {syncUser.displayName ?? syncUser.email ?? (syncUser.isAnonymous ? 'Anonymous Guest Sync' : syncUser.uid)}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Firestore offline persistence &amp; real-time sync active.
              </p>
            </div>
            <button
              type="button"
              className="toolbar-btn px-3 text-xs"
              onClick={() => void signOutSync()}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              Sign in optionally to sync bookmarks, highlights, and notes across Web &amp; Mobile.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="toolbar-btn is-active px-3.5"
                onClick={() => {
                  setAuthError(null);
                  void signInWithGoogleSync().catch((e) => setAuthError((e as Error).message));
                }}
              >
                Sign in with Google
              </button>
              <button
                type="button"
                className="toolbar-btn px-3.5"
                onClick={() => {
                  setAuthError(null);
                  void signInGuestSync().catch((e) => setAuthError((e as Error).message));
                }}
              >
                Enable Anonymous Sync
              </button>
            </div>
            {authError && (
              <p role="alert" className="text-xs text-[var(--rubric-red)]">
                {authError}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
