import { atom } from 'nanostores';

export type VoiceMode = 'female' | 'male' | 'both' | 'human';
export type SpeedMode = 'normal' | 'slow';

export const voiceModeStore = atom<VoiceMode>('female');
export const speedModeStore = atom<SpeedMode>('normal');
export const audioUnlockedStore = atom<boolean>(false);

const PREFS_KEY = 'hcc_audio_prefs_v1';

// Restore persisted audio preferences safely in browser
if (typeof window !== 'undefined') {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (['female', 'male', 'both', 'human'].includes(parsed.voiceMode)) {
        voiceModeStore.set(parsed.voiceMode);
      }
      if (['normal', 'slow'].includes(parsed.speedMode)) {
        speedModeStore.set(parsed.speedMode);
      }
    }
  } catch {
    // Ignore storage access errors
  }

  const persist = () => {
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ voiceMode: voiceModeStore.get(), speedMode: speedModeStore.get() })
      );
    } catch {
      // Ignore
    }
  };
  voiceModeStore.listen(persist);
  speedModeStore.listen(persist);
}

/**
 * Normalize English text into an offline MP3 filename slug.
 * Must stay 100% identical to scripts/generate_audio.py::to_audio_slug().
 */
export function toAudioSlug(text: string): string {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

let audioCtx: AudioContext | null = null;
let currentAudioEl: HTMLAudioElement | null = null;
let playbackToken = 0;
let lastAudioPlayAt = 0;
let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
const humanAudioCache: Record<string, string | null> = {};

function initWebAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function wakeSpeakerWithSilence(): void {
  const ctx = initWebAudio();
  if (!ctx) return;
  try {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.08), ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore
  }
}

export function unlockAudio(): void {
  if (typeof window === 'undefined') return;
  audioUnlockedStore.set(true);
  wakeSpeakerWithSilence();
  if ('speechSynthesis' in window) {
    try {
      const silent = new SpeechSynthesisUtterance('');
      window.speechSynthesis.speak(silent);
    } catch {
      // Ignore
    }
  }
}

export function stopAllSpeech(): void {
  playbackToken++;
  if (fallbackTimer) {
    clearTimeout(fallbackTimer);
    fallbackTimer = null;
  }
  if (currentAudioEl) {
    try {
      currentAudioEl.pause();
      currentAudioEl.currentTime = 0;
    } catch {
      // Ignore
    }
    currentAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

const FEMALE_HINTS = ['aria', 'jenny', 'samantha', 'victoria', 'zira', 'ava', 'sara', 'female', 'woman'];
const MALE_HINTS = ['andrew', 'guy', 'alex', 'david', 'mark', 'daniel', 'male', 'man'];

function pickSpeechVoice(langPrefix: string, gender?: 'female' | 'male'): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const pool = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix.toLowerCase()));
  if (!pool.length) return null;
  if (!gender) return pool[0];
  const hints = gender === 'male' ? MALE_HINTS : FEMALE_HINTS;
  const preferred = pool.find((v) => hints.some((h) => v.name.toLowerCase().includes(h)));
  return preferred || pool[0];
}

function speakSynthesisFallback(
  text: string,
  gender: 'female' | 'male',
  onEnd: (() => void) | null,
  token: number
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (onEnd && token === playbackToken) onEnd();
    return;
  }
  wakeSpeakerWithSilence();
  const isSlow = speedModeStore.get() === 'slow';
  fallbackTimer = setTimeout(() => {
    if (token !== playbackToken) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = isSlow ? 0.78 : 0.96;
    const voice = pickSpeechVoice('en-US', gender) || pickSpeechVoice('en', gender);
    if (voice) u.voice = voice;
    u.pitch = gender === 'male' ? 0.94 : 1.03;
    if (onEnd) {
      u.onend = () => {
        if (token === playbackToken) onEnd();
      };
    }
    window.speechSynthesis.speak(u);
  }, 150);
}

function playOfflineAudio(
  text: string,
  gender: 'female' | 'male' = 'female',
  onEnd: (() => void) | null = null,
  token: number = playbackToken,
  trimLeadingSilence: boolean | null = null
): void {
  if (typeof window === 'undefined') return;
  const slug = toAudioSlug(text);
  if (!slug) {
    speakSynthesisFallback(text, gender, onEnd, token);
    return;
  }

  const url = `/audio/${gender}/${slug}.mp3`;
  const audio = new Audio(url);
  audio.preload = 'auto';
  currentAudioEl = audio;
  audio.playbackRate = speedModeStore.get() === 'slow' ? 0.78 : 1.0;

  // MP3s include 1000ms leading silence for sleeping Bluetooth speakers.
  // Skip redundant leading silence when speaker is already warm (< 15s).
  const speakerIsWarm = Date.now() - lastAudioPlayAt < 15000;
  const shouldTrim = trimLeadingSilence !== null ? trimLeadingSilence : speakerIsWarm;

  const seekTrimmed = () => {
    if (!shouldTrim || token !== playbackToken) return;
    if (Number.isFinite(audio.duration) && audio.duration > 1.35 && audio.currentTime < 0.8) {
      try {
        audio.currentTime = 0.85;
      } catch {
        // Ignore seek restrictions
      }
    }
  };

  if (audio.readyState >= 1) seekTrimmed();
  else audio.addEventListener('loadedmetadata', seekTrimmed, { once: true });

  let settled = false;
  const fallback = () => {
    if (settled || token !== playbackToken) return;
    settled = true;
    if (currentAudioEl === audio) currentAudioEl = null;
    speakSynthesisFallback(text, gender, onEnd, token);
  };

  audio.onended = () => {
    if (settled || token !== playbackToken) return;
    settled = true;
    lastAudioPlayAt = Date.now();
    if (currentAudioEl === audio) currentAudioEl = null;
    if (onEnd) onEnd();
  };
  audio.onerror = fallback;

  try {
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (token === playbackToken) {
          audioUnlockedStore.set(true);
          lastAudioPlayAt = Date.now();
        }
      }).catch((err: unknown) => {
        const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
        if (name === 'NotAllowedError') {
          if (settled || token !== playbackToken) return;
          settled = true;
          if (currentAudioEl === audio) currentAudioEl = null;
          audioUnlockedStore.set(false);
          return;
        }
        fallback();
      });
    } else {
      lastAudioPlayAt = Date.now();
    }
  } catch {
    fallback();
  }
}

async function speakHumanWord(
  word: string,
  fullPhrase: string,
  fallbackGender: 'female' | 'male',
  token: number
): Promise<void> {
  const key = String(word || fullPhrase || '').toLowerCase().trim();
  try {
    if (key && !(key in humanAudioCache)) {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`);
      if (!res.ok) throw new Error('Not found');
      const data = await res.json();
      let audioUrl = '';
      if (Array.isArray(data)) {
        for (const entry of data) {
          const phonetics = entry.phonetics || [];
          const us = phonetics.find((p: { audio?: string }) => p.audio && p.audio.includes('-us.mp3'));
          const any = phonetics.find((p: { audio?: string }) => p.audio && p.audio.startsWith('http'));
          if (us) {
            audioUrl = us.audio;
            break;
          }
          if (any && !audioUrl) audioUrl = any.audio;
        }
      }
      humanAudioCache[key] = audioUrl || null;
    }
    const url = key ? humanAudioCache[key] : null;
    if (url && token === playbackToken) {
      const audio = new Audio(url);
      currentAudioEl = audio;
      audio.playbackRate = speedModeStore.get() === 'slow' ? 0.78 : 1.0;
      await audio.play();
      lastAudioPlayAt = Date.now();
      return;
    }
  } catch {
    // Offline or not found -> fallback to offline MP3
  }
  if (token === playbackToken) {
    playOfflineAudio(fullPhrase || word, fallbackGender, null, token);
  }
}

export function speakEnglish(
  text: string,
  overrideMode?: VoiceMode,
  options?: { humanWord?: string; onEnd?: () => void }
): void {
  stopAllSpeech();
  const mode = overrideMode ?? voiceModeStore.get();
  const token = playbackToken;
  const onEnd = options?.onEnd ?? null;

  if (mode === 'both') {
    playOfflineAudio(
      text,
      'female',
      () => {
        if (token === playbackToken) {
          playOfflineAudio(text, 'male', onEnd, token, true);
        }
      },
      token
    );
  } else if (mode === 'human') {
    const wordKey =
      options?.humanWord ||
      String(text || '')
        .trim()
        .split(/\s+/)[0]
        .replace(/[^a-zA-Z-]/g, '');
    void speakHumanWord(wordKey, text, 'female', token);
  } else {
    playOfflineAudio(text, mode === 'male' ? 'male' : 'female', onEnd, token);
  }
}

export function speakVietnamese(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  stopAllSpeech();
  const token = playbackToken;
  wakeSpeakerWithSilence();
  fallbackTimer = setTimeout(() => {
    if (token !== playbackToken) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'vi-VN';
    const voice = pickSpeechVoice('vi');
    if (voice) u.voice = voice;
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  }, 150);
}

export function playSfx(kind: 'success' | 'error' | 'click'): void {
  const ctx = initWebAudio();
  if (!ctx) return;
  const now = ctx.currentTime;

  const tone = (freq: number, startOffset: number, dur: number, type: OscillatorType = 'sine', vol = 0.14) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + dur + 0.02);
  };

  if (kind === 'success') {
    tone(523.25, 0, 0.16, 'triangle', 0.16);
    tone(659.25, 0.1, 0.16, 'triangle', 0.16);
    tone(783.99, 0.2, 0.28, 'triangle', 0.18);
  } else if (kind === 'error') {
    tone(260, 0, 0.18, 'sawtooth', 0.09);
    tone(210, 0.12, 0.22, 'sawtooth', 0.09);
  } else {
    tone(580, 0, 0.06, 'sine', 0.08);
  }
}
