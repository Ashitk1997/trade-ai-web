'use client';

import { pickWebVoice, resolveIndianTtsLang, type IndianTtsLang } from '@/lib/notification-tts-locale';

let lastSpokenKey = '';
let lastSpokenAt = 0;
let webAudioUnlocked = false;

const VOICE_CLIP_RE = /\/notifications\/voice\/([a-f0-9-]+)/i;

/** Call right after notification permission (user gesture) so push MP3 can autoplay. */
export function unlockWebNotificationAudio(): void {
  if (typeof window === 'undefined' || webAudioUnlocked) return;
  const audio = new Audio('/sounds/notif_default.wav');
  audio.volume = 0.01;
  void audio
    .play()
    .then(() => {
      webAudioUnlocked = true;
      audio.pause();
      audio.currentTime = 0;
    })
    .catch(() => undefined);
}

function voiceClipId(voiceUrl: string): string | null {
  const m = voiceUrl.trim().match(VOICE_CLIP_RE);
  return m?.[1] ?? null;
}

function resolveVoiceFetchUrl(voiceUrl: string): string {
  const clipId = voiceClipId(voiceUrl);
  if (clipId && typeof window !== 'undefined') {
    return `/api/notifications/voice/${clipId}`;
  }
  return voiceUrl.trim();
}

async function playVoiceUrl(voiceUrl: string): Promise<boolean> {
  const url = resolveVoiceFetchUrl(voiceUrl);
  const headers: Record<string, string> = {};
  if (!url.startsWith('/')) {
    headers['ngrok-skip-browser-warning'] = '1';
  }
  try {
    const response = await fetch(url, { headers, credentials: 'same-origin' });
    if (!response.ok) return false;
    const blob = await response.blob();
    if (!blob.size) return false;
    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio(objectUrl);
    audio.volume = 1;
    await audio.play();
    audio.onended = () => URL.revokeObjectURL(objectUrl);
    return true;
  } catch {
    return false;
  }
}

function speakDevice(line: string, langOverride?: IndianTtsLang): void {
  const synth = window.speechSynthesis;
  if (!synth || !line.trim()) return;
  const lang = langOverride ?? resolveIndianTtsLang(line);
  synth.cancel();
  const u = new SpeechSynthesisUtterance(line);
  u.lang = lang;
  u.rate = lang === 'mr-IN' ? 0.82 : 0.88;
  const voices = synth.getVoices();
  const picked = pickWebVoice(lang, voices);
  if (picked) u.voice = picked;
  synth.speak(u);
}

export function speakNotificationAlert(
  title: string,
  body: string,
  data?: Record<string, unknown>,
): void {
  if (typeof window === 'undefined') return;

  const titleTrim = title.trim();
  const bodyTrim = body.trim() || (typeof data?.body === 'string' ? data.body.trim() : '');
  const ttsText = typeof data?.ttsText === 'string' ? data.ttsText.trim() : '';
  const voiceUrl = typeof data?.voiceUrl === 'string' ? data.voiceUrl.trim() : '';
  const ttsLang =
    data?.ttsLang === 'mr-IN' || data?.ttsLang === 'en-IN'
      ? data.ttsLang
      : resolveIndianTtsLang(ttsText || bodyTrim || titleTrim);
  const fallback = (ttsText || [titleTrim, bodyTrim].filter(Boolean).join('. ')).slice(0, 500);

  if (!fallback && !voiceUrl) return;

  const key = `${voiceUrl}:${fallback.slice(0, 180)}`;
  const now = Date.now();
  if (key === lastSpokenKey && now - lastSpokenAt < 2500) return;
  lastSpokenKey = key;
  lastSpokenAt = now;

  if (voiceUrl) {
    void playVoiceUrl(voiceUrl).then((ok) => {
      if (!ok && fallback) speakDevice(fallback, ttsLang);
    });
    return;
  }
  speakDevice(fallback, ttsLang);
}

export function warmupWebSpeech(): void {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  window.speechSynthesis.getVoices();
  unlockWebNotificationAudio();
}

export function installWebPushTtsBridge(): void {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data as {
      type?: string;
      title?: string;
      body?: string;
      ttsText?: string;
      voiceUrl?: string;
      ttsLang?: string;
    } | undefined;
    if (data?.type !== 'FCM_SPEAK') return;
    speakNotificationAlert(data.title ?? '', data.body ?? '', {
      body: data.body,
      ttsText: data.ttsText,
      voiceUrl: data.voiceUrl,
      ttsLang: data.ttsLang,
    });
  });
}