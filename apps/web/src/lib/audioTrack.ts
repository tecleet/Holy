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
  fallbackNotice?: string;
}

/**
 * Checks whether the current browser/OS exposes a SpeechSynthesis voice for the requested language.
 * English voices are assumed available on modern desktop/mobile browsers when voices load lazily;
 * Amharic voices are reported only when an `am*` voice is actually registered by the OS.
 */
export function hasDeviceSpeechVoice(lang: 'en' | 'am'): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) return lang === 'en';
    const prefix = lang === 'am' ? 'am' : 'en';
    return voices.some((v) => v.lang.toLowerCase().startsWith(prefix)) || (lang === 'en' && voices.length > 0);
  } catch {
    return lang === 'en';
  }
}

/**
 * Shared audio track resolver for BibleReader and StickyAudioPlayer so the Listen
 * button and sticky player always resolve a playable track when one exists across languages.
 */
export function resolveUiChapterAudio(
  bookAudio: BookAudioPayload | null | undefined,
  chapter: number,
  audioLang: LangCode
): ChapterAudioResolution {
  const chEntry = bookAudio?.chapters.find((c) => c.chapter === chapter);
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

  const amTts = chEntry?.tracks.find((t) => t.lang === 'am' && t.tier === 'tts') ?? null;
  const enTts = chEntry?.tracks.find((t) => t.lang === 'en' && t.tier === 'tts') ?? null;

  if (audioLang === 'am') {
    if (amTts && hasDeviceSpeechVoice('am')) {
      return {
        resolved,
        activeTrack: amTts,
        buttonLabel: 'AI Read-Aloud AM'
      };
    }

    // Device lacks an Amharic speech voice (common on macOS/iOS/Linux) or AM audio is unavailable:
    // fall back to playable Human English recording first, then working English Read-Aloud.
    const enHuman = resolveChapterAudio(bookAudio, chapter, ['en']).selectedTrack;
    if (enHuman) {
      return {
        resolved,
        activeTrack: enHuman,
        buttonLabel: 'Human EN Audio',
        fallbackNotice: 'Amharic audio unavailable for this book — playing Human English recording.'
      };
    }

    if (enTts) {
      return {
        resolved,
        activeTrack: enTts,
        buttonLabel: 'Read-Aloud EN',
        fallbackNotice: amTts
          ? 'No Amharic voice installed on this browser — reading English text aloud.'
          : 'Amharic audio unavailable — reading English text aloud.'
      };
    }

    if (amTts) {
      return {
        resolved,
        activeTrack: amTts,
        buttonLabel: 'AI Read-Aloud AM'
      };
    }
  }

  if (audioLang === 'en') {
    if (enTts) {
      return {
        resolved,
        activeTrack: enTts,
        buttonLabel: 'AI Read-Aloud EN'
      };
    }
    const amHuman = resolveChapterAudio(bookAudio, chapter, ['am']).selectedTrack;
    if (amHuman) {
      return {
        resolved,
        activeTrack: amHuman,
        buttonLabel: 'Human AM Audio',
        fallbackNotice: 'English audio unavailable for this chapter — playing Human Amharic recording.'
      };
    }
    if (amTts && hasDeviceSpeechVoice('am')) {
      return {
        resolved,
        activeTrack: amTts,
        buttonLabel: 'AI Read-Aloud AM'
      };
    }
  }

  return { resolved, activeTrack: null, buttonLabel: 'Text Only' };
}
