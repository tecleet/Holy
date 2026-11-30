import { describe, expect, it } from 'vitest';
import {
  BEGENA_AMBIENT_TRACK,
  getGeezAudioFallbackPrompt,
  resolveChapterAudio,
  resolveNextAudioTarget
} from '../src/audio.js';
import type { BookAudioPayload, Manifest } from '../src/types.js';

const SAMPLE_AUDIO: BookAudioPayload = {
  canonId: 'PSA',
  chapters: [
    {
      chapter: 23,
      tracks: [
        {
          lang: 'en',
          tier: 'human',
          provider: 'ebible-eng-webbe',
          title: 'Psalm 23 (WEBBE)',
          url: 'https://ebible.org/eng-webbe/mp3/eng-webbe_020_PSA_023.mp3',
          format: 'mp3'
        },
        {
          lang: 'am',
          tier: 'human',
          provider: 'wordproject',
          title: 'መዝሙር 23',
          url: 'https://www.wordproaudio.net/bibles/app/audio/17/19/23.mp3',
          format: 'mp3'
        },
        {
          lang: 'gez',
          tier: 'none',
          provider: 'none',
          title: 'No Ge\'ez reading audio'
        }
      ]
    },
    {
      chapter: 24,
      tracks: [
        {
          lang: 'gez',
          tier: 'human',
          provider: 'eotc-zema',
          title: 'Unplayable legacy WMA',
          url: 'https://example.org/sample.wma',
          format: 'wma',
          needsTranscode: true
        },
        {
          lang: 'am',
          tier: 'tts',
          provider: 'azure-am-ET-MekdesNeural',
          title: 'AI Read-Aloud',
          url: '/audio/tts/am/PSA/24.mp3',
          format: 'mp3'
        }
      ]
    }
  ]
};

describe('3-tier AudioEngine resolver', () => {
  it('prefers playable human recordings and surfaces honest Ge\'ez fallback prompt', () => {
    const res = resolveChapterAudio(SAMPLE_AUDIO, 23, ['gez', 'am', 'en']);
    expect(res.selectedTrack?.lang).toBe('am');
    expect(res.selectedTrack?.tier).toBe('human');
    expect(res.fallbackPrompt).toEqual({
      reason: 'no_geez_audio',
      message: "Ge'ez audio unavailable — Listen in Amharic / English",
      fallbackLangs: ['am', 'en']
    });
  });

  it('skips needsTranscode WMA tracks and resolves playable TTS fallback', () => {
    const res = resolveChapterAudio(SAMPLE_AUDIO, 24, ['gez', 'am']);
    expect(res.selectedTrack?.tier).toBe('tts');
    expect(res.selectedTrack?.url).toBe('/audio/tts/am/PSA/24.mp3');
    expect(getGeezAudioFallbackPrompt(SAMPLE_AUDIO, 24)?.fallbackLangs).toEqual(['am']);
  });

  it('resolves continuous chapter/book progression and exposes Begena metadata', () => {
    const mockManifest = {
      version: '1',
      profile: 'full-nc',
      generatedAt: '2026-11-27T00:00:00Z',
      canons: { 'narrow-81': ['PSA', 'PS2'], 'broad-81': ['PSA', 'PS2'], 'protestant-66': ['PSA'] },
      books: [
        {
          canonId: 'PSA',
          order: 29,
          section: 'wisdom',
          titles: { en: 'Psalms', am: 'መዝሙረ ዳዊት', gez: 'መዝሙረ ዳዊት' },
          chapters: 150,
          languages: { en: true, am: true, gez: true },
          sourceIds: ['keflemariam']
        },
        {
          canonId: 'PS2',
          order: 30,
          section: 'deuterocanon_ot',
          titles: { en: 'Psalm 151', am: 'መዝሙር 151', gez: 'መዝሙር 151' },
          chapters: 1,
          languages: { en: true, am: true, gez: true },
          sourceIds: ['ebible-eng-webbe']
        }
      ],
      liturgy: []
    } satisfies Manifest;

    expect(resolveNextAudioTarget(mockManifest, 'PSA', 149)).toEqual({ canonId: 'PSA', chapter: 150 });
    expect(resolveNextAudioTarget(mockManifest, 'PSA', 150)).toEqual({ canonId: 'PS2', chapter: 1 });
    expect(BEGENA_AMBIENT_TRACK.url).toBe('/audio/begena.mp3');
  });
});
