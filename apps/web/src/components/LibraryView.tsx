import { useEffect, useState } from 'react';
import { Bookmark, NotebookPen, Trash2 } from 'lucide-react';
import {
  deleteBookmark,
  deleteNote,
  getAllBookmarks,
  getAllNotes,
  type LocalBookmark,
  type LocalNote
} from '../lib/db';

interface LibraryViewProps {
  onOpenBible: (canonId: string, chapter: number, verse?: number) => void;
  onAnnounce: (msg: string) => void;
}

export function LibraryView({ onOpenBible, onAnnounce }: LibraryViewProps) {
  const [bookmarks, setBookmarks] = useState<LocalBookmark[]>([]);
  const [notes, setNotes] = useState<LocalNote[]>([]);

  const reload = async () => {
    const [bms, nts] = await Promise.all([getAllBookmarks(), getAllNotes()]);
    setBookmarks(bms.sort((a, b) => b.updatedAt - a.updatedAt));
    setNotes(nts.sort((a, b) => b.updatedAt - a.updatedAt));
  };

  useEffect(() => {
    void reload();
  }, []);

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <h1 className="heading-fluid">Bookmarks &amp; Study Notes</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Saved verses and reflections stored offline-first on this device.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-3">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-[var(--accent-crimson)]" aria-hidden="true" />
            <span>Bookmarks ({bookmarks.length})</span>
          </h2>
          {bookmarks.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No bookmarks yet. Tap the bookmark icon on any verse while reading.
            </p>
          ) : (
            <ul className="space-y-2">
              {bookmarks.map((bm) => (
                <li
                  key={bm.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    className="text-left font-medium text-sm hover:underline"
                    onClick={() => onOpenBible(bm.canonId, bm.chapter, bm.verseStart)}
                  >
                    {bm.label ?? `${bm.canonId} ${bm.chapter}:${bm.verseStart}`}
                  </button>
                  <button
                    type="button"
                    className="toolbar-btn px-2 text-xs text-[var(--rubric-red)]"
                    aria-label={`Delete bookmark ${bm.label ?? bm.id}`}
                    onClick={() => {
                      void deleteBookmark(bm.id).then(() => {
                        onAnnounce('Bookmark removed');
                        return reload();
                      });
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-bold flex items-center gap-2">
            <NotebookPen className="h-4 w-4 text-[var(--accent-gold)]" aria-hidden="true" />
            <span>Study Notes ({notes.length})</span>
          </h2>
          {notes.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">
              No study notes yet. Open any verse in the reader to write a reflection.
            </p>
          ) : (
            <ul className="space-y-2">
              {notes.map((nt) => (
                <li
                  key={nt.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      className="text-left font-semibold text-sm text-[var(--accent-crimson)] hover:underline"
                      onClick={() => onOpenBible(nt.canonId, nt.chapter, nt.verseStart)}
                    >
                      {nt.title ?? `${nt.canonId} ${nt.chapter}:${nt.verseStart}`}
                    </button>
                    <button
                      type="button"
                      className="toolbar-btn px-2 text-xs text-[var(--rubric-red)]"
                      aria-label={`Delete note ${nt.title ?? nt.id}`}
                      onClick={() => {
                        void deleteNote(nt.id).then(() => {
                          onAnnounce('Study note deleted');
                          return reload();
                        });
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="text-sm">{nt.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
