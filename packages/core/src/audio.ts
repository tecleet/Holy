import type {
  AudioTier,
  AudioTrack,
  BookAudioPayload,
  BookMeta,
  LangCode,
  Manifest
} from './types.js';

export interface ResolvedAudioResult {
  chapter: number;
  selectedTrack: AudioTrack | null;
  availableTracks: AudioTrack[];
  fallbackPrompt: GeezAudioFallbackPrompt | null;
}

export interface GeezAudioFallbackPrompt {
  reason: 'no_geez_audio';
  message: string;
  fallbackLangs: Array<'am' | 'en'>;
}

export interface AmbientAudioMetadata {
  id: string;
  title: { en: string; am: string; gez: string };
  url: string;
  format: 'mp3';
  tier: 'human';
  loop: boolean;
}

export const BEGENA_AMBIENT_TRACK: AmbientAudioMetadata = {
  id: 'begena-ambient',
  title: {
    en: 'Traditional Begena Ambient',
    am: 'የበገና ድምፅ',
    gez: 'በገና'
  },
  url: '/audio/begena.mp3',
  format: 'mp3',
  tier: 'human',
  loop: true
};

const TIER_PRIORITY: Record<AudioTier, number> = {
  human: 0,
  tts: 1,
  none: 2
};

function isPlayableTrack(track: AudioTrack): boolean {
  return track.tier !== 'none' && Boolean(track.url) && !track.needsTranscode;
}

/**
 * Resolve the best audio track for a chapter given an ordered list of preferred languages.
 * Prefers playable human recordings over AI Read-Aloud TTS, and never returns `tier: 'none'` as playable.
 */
export function resolveChapterAudio(
  bookAudio: BookAudioPayload | null | undefined,
  chapter: number,
  preferredLangs: readonly LangCode[] = ['am', 'en', 'gez']
): ResolvedAudioResult {
  const entry = bookAudio?.chapters.find((c) => c.chapter === chapter);
  const tracks = entry?.tracks ?? [];
  const playable = tracks.filter(isPlayableTrack);

  let selectedTrack: AudioTrack | null = null;
  for (const lang of preferredLangs) {
    const langTracks = playable
      .filter((t) => t.lang === lang)
      .sort((a, b) => TIER_PRIORITY[a.tier] - TIER_PRIORITY[b.tier]);
    if (langTracks[0]) {
      selectedTrack = langTracks[0];
      break;
    }
  }

  const wantsGeezFirst = preferredLangs[0] === 'gez';
  const hasGeezPlayable = playable.some((t) => t.lang === 'gez');
  const fallbackPrompt =
    wantsGeezFirst && !hasGeezPlayable
      ? getGeezAudioFallbackPrompt(bookAudio, chapter)
      : null;

  return {
    chapter,
    selectedTrack,
    availableTracks: playable,
    fallbackPrompt
  };
}

/**
 * Honest Ge'ez audio fallback prompt: zero native Ge'ez Bible recordings or TTS voices exist online.
 * Never mislabel Amharic or English speech as Ge'ez.
 */
export function getGeezAudioFallbackPrompt(
  bookAudio: BookAudioPayload | null | undefined,
  chapter: number
): GeezAudioFallbackPrompt | null {
  const entry = bookAudio?.chapters.find((c) => c.chapter === chapter);
  const tracks = entry?.tracks ?? [];
  const hasGeez = tracks.some((t) => t.lang === 'gez' && isPlayableTrack(t));
  if (hasGeez) return null;

  const fallbackLangs: Array<'am' | 'en'> = [];
  if (tracks.some((t) => t.lang === 'am' && isPlayableTrack(t))) {
    fallbackLangs.push('am');
  }
  if (tracks.some((t) => t.lang === 'en' && isPlayableTrack(t))) {
    fallbackLangs.push('en');
  }

  return {
    reason: 'no_geez_audio',
    message:
      fallbackLangs.length > 0
        ? `Ge'ez audio unavailable — Listen in ${fallbackLangs.map((l) => (l === 'am' ? 'Amharic' : 'English')).join(' / ')}`
        : "Ge'ez audio unavailable for this chapter (text only)",
    fallbackLangs
  };
}

export interface NextAudioTarget {
  canonId: string;
  chapter: number;
}

export function resolveNextAudioTarget(
  manifest: Manifest | null | undefined,
  currentBookId: string,
  currentChapter: number,
  options: { canonBooks?: BookMeta[]; loopBook?: boolean } = {}
): NextAudioTarget | null {
  const books = options.canonBooks ?? manifest?.books ?? [];
  const idx = books.findIndex((b) => b.canonId === currentBookId);
  if (idx === -1) return null;

  const currentBook = books[idx]!;
  if (currentChapter < currentBook.chapters) {
    return { canonId: currentBook.canonId, chapter: currentChapter + 1 };
  }

  if (options.loopBook) {
    return { canonId: currentBook.canonId, chapter: 1 };
  }

  // Natural EOTC continuity: Psalms 150 -> Psalm 151 if adjacent/present.
  const nextBook = books[idx + 1];
  if (nextBook) {
    return { canonId: nextBook.canonId, chapter: 1 };
  }

  return null;
}
