import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Bookmark, Calendar, HardDriveDownload, Sparkles, X } from 'lucide-react';
import { groupBooksBySection, type CanonMode, type Manifest } from '@biblevdawit/core';
import type { ActiveTab } from './TopBar';

interface BooksDrawerProps {
  open: boolean;
  onClose: () => void;
  manifest: Manifest | null;
  canonMode: CanonMode;
  onChangeCanonMode: (mode: CanonMode) => void;
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  currentBookId: string;
  onSelectBook: (canonId: string, chapter?: number) => void;
  onSelectLiturgyModule: (modId: string) => void;
}

export function BooksDrawer({
  open,
  onClose,
  manifest,
  canonMode,
  onChangeCanonMode,
  activeTab,
  onSelectTab,
  currentBookId,
  onSelectBook,
  onSelectLiturgyModule
}: BooksDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const hasShownSheetRef = useRef(false);
  const [filter, setFilter] = useState('');

  // IntersectionObserver source-of-truth for swipe-to-dismiss open/close state
  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    const visibleThreshold = 1 / Math.max(1, window.innerWidth);
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        if (entry.intersectionRatio >= 0.35) {
          hasShownSheetRef.current = true;
        }
        if (hasShownSheetRef.current && entry.intersectionRatio < visibleThreshold && dialog.open) {
          hasShownSheetRef.current = false;
          dialog.close();
          onClose();
        }
      },
      { root: dialog, threshold: [visibleThreshold, 0.35, 1] }
    );
    observer.observe(sheet);

    // Backdrop fade fallback when scroll-driven animation-timeline is unavailable
    let removeScrollListener: (() => void) | undefined;
    if (typeof CSS === 'undefined' || !CSS.supports('animation-timeline: scroll()')) {
      const onScroll = () => {
        const w = Math.max(1, sheet.offsetWidth);
        const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / w));
        dialog.style.setProperty('--drawer-backdrop', String(ratio));
      };
      scroller.addEventListener('scroll', onScroll, { passive: true });
      removeScrollListener = () => scroller.removeEventListener('scroll', onScroll);
    }

    const onCancel = (ev: Event) => {
      if (ev.cancelable) {
        ev.preventDefault();
        if (hasShownSheetRef.current) {
          scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
        } else {
          dialog.close();
          onClose();
        }
      }
    };

    dialog.addEventListener('cancel', onCancel);
    return () => {
      observer.disconnect();
      removeScrollListener?.();
      dialog.removeEventListener('cancel', onCancel);
    };
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;

    if (open && !dialog.open) {
      let cancelled = false;
      hasShownSheetRef.current = false;
      void (async () => {
        dialog.showModal();
        if (typeof CSS === 'undefined' || !CSS.supports('scroll-initial-target', 'nearest')) {
          scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' as ScrollBehavior });
        }
        await new Promise<void>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r()))
        );
        if (!cancelled && dialog.open) {
          scroller.scrollTo({ left: 0, behavior: 'auto' });
        }
      })();
      return () => {
        cancelled = true;
      };
    } else if (!open && dialog.open) {
      if (hasShownSheetRef.current) {
        scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
      } else {
        dialog.close();
      }
    }
    return undefined;
  }, [open]);

  const requestClose = () => {
    const scroller = scrollerRef.current;
    if (scroller && hasShownSheetRef.current) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
    } else {
      hasShownSheetRef.current = false;
      dialogRef.current?.close();
      onClose();
    }
  };

  const sections = useMemo(() => {
    if (!manifest) return [];
    const grouped = groupBooksBySection(manifest.books, canonMode, manifest.canons);
    const q = filter.trim().toLowerCase();
    if (!q) return grouped;
    return grouped
      .map((sec) => ({
        ...sec,
        books: sec.books.filter(
          (b) =>
            b.titles.en.toLowerCase().includes(q) ||
            b.titles.am.toLowerCase().includes(q) ||
            b.titles.gez.toLowerCase().includes(q) ||
            b.canonId.toLowerCase().includes(q)
        )
      }))
      .filter((sec) => sec.books.length > 0);
  }, [manifest, canonMode, filter]);

  return (
    <dialog
      ref={dialogRef}
      id="nav-drawer"
      className="nav-drawer"
      aria-label="Books and Liturgy drawer"
      onClick={(e) => {
        if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
          requestClose();
        }
      }}
    >
      <div ref={scrollerRef} className="nav-drawer-scroller">
        <nav ref={sheetRef} className="nav-drawer-sheet p-4 space-y-4" aria-label="Full navigation">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <p className="font-bold text-base tracking-tight text-[var(--accent-crimson)]">
                BIBLEVDAWIT
              </p>
              <p className="text-xs text-[var(--text-secondary)]">መጽሐፍ ቅዱስ ወዳዊት</p>
            </div>
            <button
              id="drawer-close"
              type="button"
              autoFocus
              className="toolbar-btn px-2.5"
              aria-label="Close menu"
              onClick={requestClose}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-4 min-w-0">
            {/* Primary navigation */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                className={`toolbar-btn justify-start min-w-0 ${activeTab === 'today' ? 'is-active' : ''}`}
                aria-current={activeTab === 'today' ? 'page' : undefined}
                onClick={() => {
                  onSelectTab('today');
                  requestClose();
                }}
              >
                <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Today</span>
              </button>
              <button
                type="button"
                className={`toolbar-btn justify-start min-w-0 ${activeTab === 'bible' ? 'is-active' : ''}`}
                aria-current={activeTab === 'bible' ? 'page' : undefined}
                onClick={() => {
                  onSelectTab('bible');
                  requestClose();
                }}
              >
                <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">81+ Bible</span>
              </button>
              <button
                type="button"
                className={`toolbar-btn justify-start min-w-0 ${activeTab === 'liturgy' ? 'is-active' : ''}`}
                aria-current={activeTab === 'liturgy' ? 'page' : undefined}
                onClick={() => {
                  onSelectTab('liturgy');
                  requestClose();
                }}
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Liturgy</span>
              </button>
              <button
                type="button"
                className={`toolbar-btn justify-start min-w-0 ${activeTab === 'library' ? 'is-active' : ''}`}
                aria-current={activeTab === 'library' ? 'page' : undefined}
                onClick={() => {
                  onSelectTab('library');
                  requestClose();
                }}
              >
                <Bookmark className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Notes</span>
              </button>
              <button
                type="button"
                className={`toolbar-btn justify-start col-span-2 min-w-0 ${activeTab === 'offline' ? 'is-active' : ''}`}
                aria-current={activeTab === 'offline' ? 'page' : undefined}
                onClick={() => {
                  onSelectTab('offline');
                  requestClose();
                }}
              >
                <HardDriveDownload className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Offline Packs &amp; Cloud Sync</span>
              </button>
            </div>

            {/* Canon switcher */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)] mb-1.5">
                Canon Scope
              </p>
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['narrow-81', 'EOTC 81+'],
                    ['broad-81', 'Broader 89'],
                    ['protestant-66', '66']
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`toolbar-btn text-xs px-2.5 ${canonMode === mode ? 'is-active' : ''}`}
                    aria-pressed={canonMode === mode}
                    onClick={() => onChangeCanonMode(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Liturgy Links */}
            {manifest && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)] mb-1.5">
                  Liturgy &amp; Prayer Books
                </p>
                <ul className="space-y-1">
                  {manifest.liturgy.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-elevated)] flex items-center justify-between gap-2 text-sm"
                        onClick={() => {
                          onSelectLiturgyModule(item.id);
                          requestClose();
                        }}
                      >
                        <span className="truncate min-w-0">{item.title.en}</span>
                        <span className="text-xs text-[var(--text-secondary)] truncate max-w-[42%]">
                          {item.title.am}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Books filter & tree */}
            <div>
              <label htmlFor="drawer-book-filter" className="block text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)] mb-1.5">
                Bible Books ({sections.reduce((acc, s) => acc + s.books.length, 0)})
              </label>
              <input
                id="drawer-book-filter"
                type="search"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter books (EN / አማ / ግዕዝ)…"
                className="w-full rounded-lg border px-2.5 py-1.5 text-sm bg-[var(--bg-page)] border-[var(--border-subtle)] mb-2"
              />
              <div className="space-y-3">
                {sections.map((sec) => (
                  <div key={sec.section}>
                    <h2 className="text-xs font-semibold text-[var(--accent-crimson)] mb-1">
                      {sec.labels.en} · <span lang="am">{sec.labels.am}</span>
                    </h2>
                    <ul className="space-y-0.5">
                      {sec.books.map((book) => {
                        const isActive = activeTab === 'bible' && book.canonId === currentBookId;
                        return (
                          <li key={book.canonId}>
                            <button
                              type="button"
                              aria-current={isActive ? 'page' : undefined}
                              onClick={() => {
                                onSelectBook(book.canonId, 1);
                                requestClose();
                              }}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-sm ${
                                isActive
                                  ? 'bg-[var(--accent-crimson)] text-[var(--accent-crimson-text)] font-semibold'
                                  : 'hover:bg-[var(--bg-elevated)]'
                              }`}
                            >
                              <span className="truncate">
                                {book.titles.en}
                                <span className="block text-xs opacity-80" lang="am">
                                  {book.titles.am}
                                </span>
                              </span>
                              <span className="text-xs opacity-80 shrink-0">{book.chapters} ch</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </nav>
      </div>
    </dialog>
  );
}
