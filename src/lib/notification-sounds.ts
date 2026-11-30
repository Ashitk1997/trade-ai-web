/** Preview + docs — keep in sync with API `notification-sounds.ts` profiles. */
export type WebSoundProfile = 'default' | 'error' | 'warn' | 'success' | 'trade';

export const WEB_NOTIFICATION_SOUNDS: Record<WebSoundProfile, { file: string; label: string }> = {
  default: { file: 'notif_default.wav', label: 'General' },
  error: { file: 'notif_error.wav', label: 'Error' },
  warn: { file: 'notif_warn.wav', label: 'Warning' },
  success: { file: 'notif_success.wav', label: 'Success' },
  trade: { file: 'notif_trade.wav', label: 'TG / trade' },
};

export function playWebNotificationPreview(profile: WebSoundProfile): void {
  const file = WEB_NOTIFICATION_SOUNDS[profile]?.file ?? 'notif_default.wav';
  const audio = new Audio(`/sounds/${file}`);
  audio.volume = 0.9;
  void audio.play().catch(() => undefined);
}