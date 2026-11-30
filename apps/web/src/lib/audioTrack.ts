import {
  resolveChapterAudio,
  type AudioTrack,
  type BookAudioPayload,
  type LangCode,
  type ResolvedAudioResult
} from '@biblevdawit/core';

export interface ChapterAudioResolution {
  resolved: ResolvedAudioResult;
  activeTrack: AudioTrack | null;
  buttonLabel: string;
}

/**
 * Shared audio track resolver for BibleReader and StickyAudioPlayer so the Listen
 * button and sticky player badge always agree for the active audioLang.
 */
export function resolveUiChapterAudio(
  bookAudio: BookAudioPayload | null | undefined,
  chapter: number,
  audioLang: LangCode
): ChapterAudioResolution {
  const resolved = resolveChapterAudio(bookAudio, chapter, [audioLang]);
  if (resolved.selectedTrack) {
    const langTag = resolved.selectedTrack.lang.toUpperCase();
    const buttonLabel =
      resolved.selectedTrack.tier === 'human'
        ? `Human ${langTag}`
        : `AI Read-Aloud ${langTag}`;
    return { resolved, activeTrack: resolved.selectedTrack, buttonLabel };
  }

  if (audioLang === 'gez') {
    return { resolved, activeTrack: null, buttonLabel: "Ge'ez Text Only" };
  }

  const chEntry = bookAudio?.chapters.find((c) => c.chapter === chapter);
  const tier2 = chEntry?.tracks.find((t) => t.lang === audioLang && t.tier === 'tts') ?? null;
  if (tier2) {
    return {
      resolved,
      activeTrack: tier2,
      buttonLabel: `AI Read-Aloud ${audioLang.toUpperCase()}`
    };
  }

  return { resolved, activeTrack: null, buttonLabel: 'Audio Options' };
}
