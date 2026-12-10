import { PROFIT_PROTECT_PRESETS, type ProfitProtectPresetId } from '@/lib/profit-protect-presets';
import {
  formToPayload,
  settingsToForm,
  type ProfitProtectForm,
  type ProfitProtectSettings,
} from '@/lib/profit-protect-types';

export type BacktestProfitProtectionPayload = {
  mode: 'AUTO' | 'TELEGRAM';
  minRiskPct: number;
  minPeakPoints: number;
  retracePct: number;
  bookPct: number;
  fullCloseRetracePct: number;
  reEntryEnabled: boolean;
  reEntrySlPoints: number;
  reEntryUseLastBookVolume: boolean;
  maxCycles: number;
};

function telegramRetracePct(settings: ProfitProtectSettings): number {
  if (settings.bookRetracePct && settings.bookRetracePct > 0) return settings.bookRetracePct;
  const lock = settings.bookPct ?? 75;
  return Math.min(50, Math.max(1, 100 - lock));
}

export function profitProtectSettingsToBacktest(
  settings: ProfitProtectSettings,
  presetId: ProfitProtectPresetId,
): BacktestProfitProtectionPayload | undefined {
  if (!settings.enabled || presetId === 'off') return undefined;
  if (presetId === 'auto_classic') {
    return {
      mode: 'AUTO',
      minRiskPct: settings.minRiskPct ?? 50,
      minPeakPoints: settings.minPeakMode === 'POINTS' ? (settings.minPeakPoints ?? 10) : 0,
      retracePct: settings.bookRetracePct && settings.bookRetracePct > 0
        ? settings.bookRetracePct
        : 50,
      bookPct: settings.bookVolumePct ?? 50,
      fullCloseRetracePct: 0,
      reEntryEnabled: false,
      reEntrySlPoints: 5,
      reEntryUseLastBookVolume: true,
      maxCycles: 0,
    };
  }
  return {
    mode: 'TELEGRAM',
    minRiskPct: settings.minRiskPct ?? 50,
    minPeakPoints: settings.minPeakMode === 'POINTS' ? (settings.minPeakPoints ?? 10) : 0,
    retracePct: telegramRetracePct(settings),
    bookPct: settings.bookVolumePct ?? 50,
    fullCloseRetracePct: settings.fullCloseRetracePct ?? 40,
    reEntryEnabled: settings.reEntryEnabled !== false,
    reEntrySlPoints: settings.reEntrySlPoints ?? 10,
    reEntryUseLastBookVolume: settings.reEntryUseLastBookVolume !== false,
    maxCycles: settings.maxCycles ?? 2,
  };
}

export type AutoTradeProfitProtectSessionFields = {
  enableProfitProtect: boolean;
  enableTargetTrailing: boolean;
  profitProtectMinPoints: number;
  profitProtectMinRiskPct: number;
  profitProtectRetracePct: number;
  profitProtectBookPct: number;
  profitProtectFullCloseRetracePct: number;
  profitProtectReEntryEnabled: boolean;
  profitProtectReEntrySlPoints: number;
  profitProtectMaxCycles: number;
};

export function profitProtectPresetToAutoTradeSession(
  presetId: ProfitProtectPresetId,
  customForm: ProfitProtectForm,
): AutoTradeProfitProtectSessionFields {
  if (presetId === 'off') {
    return {
      enableProfitProtect: false,
      enableTargetTrailing: true,
      profitProtectMinPoints: 0,
      profitProtectMinRiskPct: 50,
      profitProtectRetracePct: 50,
      profitProtectBookPct: 50,
      profitProtectFullCloseRetracePct: 0,
      profitProtectReEntryEnabled: false,
      profitProtectReEntrySlPoints: 10,
      profitProtectMaxCycles: 0,
    };
  }
  const backtest = buildBacktestProfitProtection(presetId, customForm);
  const settings = presetId === 'custom'
    ? formToPayload({ ...customForm, enabled: true })
    : PROFIT_PROTECT_PRESETS.find((row) => row.id === presetId)?.settings;
  const telegramStyle = presetId !== 'auto_classic';
  const payload = backtest ?? {
    mode: 'AUTO' as const,
    minRiskPct: 50,
    minPeakPoints: 10,
    retracePct: 50,
    bookPct: 50,
    fullCloseRetracePct: 0,
    reEntryEnabled: false,
    reEntrySlPoints: 10,
    reEntryUseLastBookVolume: true,
    maxCycles: 0,
  };
  return {
    enableProfitProtect: true,
    enableTargetTrailing: false,
    profitProtectMinPoints: payload.minPeakPoints > 0
      ? payload.minPeakPoints
      : settings?.minPeakPoints ?? 10,
    profitProtectMinRiskPct: payload.minRiskPct,
    profitProtectRetracePct: payload.retracePct,
    profitProtectBookPct: payload.bookPct,
    profitProtectFullCloseRetracePct: telegramStyle ? payload.fullCloseRetracePct : 0,
    profitProtectReEntryEnabled: telegramStyle && payload.reEntryEnabled,
    profitProtectReEntrySlPoints: payload.reEntrySlPoints,
    profitProtectMaxCycles: telegramStyle ? payload.maxCycles : 0,
  };
}

type AutoTradeSessionProtectFields = AutoTradeSessionProfitHint & {
  profitProtectFullCloseRetracePct?: number;
  profitProtectReEntryEnabled?: boolean;
  profitProtectReEntrySlPoints?: number;
  profitProtectMaxCycles?: number;
};

function sessionProtectFieldsMatch(
  session: AutoTradeSessionProtectFields,
  mapped: AutoTradeProfitProtectSessionFields,
): boolean {
  const eq = (a: number | boolean | undefined, b: number | boolean) => Math.abs(Number(a ?? 0) - Number(b)) < 0.51
    || a === b;
  return eq(session.enableProfitProtect, mapped.enableProfitProtect)
    && eq(session.profitProtectMinPoints, mapped.profitProtectMinPoints)
    && eq(session.profitProtectMinRiskPct, mapped.profitProtectMinRiskPct)
    && eq(session.profitProtectRetracePct, mapped.profitProtectRetracePct)
    && eq(session.profitProtectBookPct, mapped.profitProtectBookPct)
    && eq(session.profitProtectFullCloseRetracePct, mapped.profitProtectFullCloseRetracePct)
    && eq(session.profitProtectReEntryEnabled, mapped.profitProtectReEntryEnabled)
    && eq(session.profitProtectReEntrySlPoints, mapped.profitProtectReEntrySlPoints)
    && eq(session.profitProtectMaxCycles, mapped.profitProtectMaxCycles);
}

export function detectProfitProtectPresetFromSession(
  session: AutoTradeSessionProtectFields | null | undefined,
): ProfitProtectPresetId {
  if (!session?.enableProfitProtect) return 'off';
  const presetIds: ProfitProtectPresetId[] = [
    'telegram_standard',
    'telegram_ladder',
    'auto_classic',
  ];
  for (const id of presetIds) {
    const preset = PROFIT_PROTECT_PRESETS.find((row) => row.id === id);
    if (!preset) continue;
    const mapped = profitProtectPresetToAutoTradeSession(id, settingsToForm(preset.settings));
    if (sessionProtectFieldsMatch(session, mapped)) return id;
  }
  return 'custom';
}

export function autoTradeSessionToProfitProtectUi(
  session: AutoTradeSessionProtectFields | null | undefined,
): { presetId: ProfitProtectPresetId; customForm: ProfitProtectForm } {
  if (!session?.enableProfitProtect) {
    return { presetId: 'off', customForm: settingsToForm({ enabled: false }) };
  }
  const presetId = detectProfitProtectPresetFromSession(session);
  if (presetId !== 'custom') {
    const preset = PROFIT_PROTECT_PRESETS.find((row) => row.id === presetId)!;
    return { presetId, customForm: settingsToForm(preset.settings) };
  }
  const retrace = session.profitProtectRetracePct ?? 25;
  return {
    presetId: 'custom',
    customForm: settingsToForm({
      enabled: true,
      bookPct: peakLockPctFromRetrace(retrace),
      bookRetracePct: retrace,
      bookVolumePct: session.profitProtectBookPct ?? 50,
      fullCloseRetracePct: session.profitProtectFullCloseRetracePct ?? 0,
      minPeakPoints: session.profitProtectMinPoints ?? 10,
      minPeakMode: (session.profitProtectMinPoints ?? 0) > 0 ? 'POINTS' : 'RISK_PCT',
      minRiskPct: session.profitProtectMinRiskPct ?? 50,
      reEntryEnabled: session.profitProtectReEntryEnabled ?? false,
      reEntrySlPoints: session.profitProtectReEntrySlPoints ?? 10,
      maxCycles: session.profitProtectMaxCycles ?? 0,
      reEntryUseLastBookVolume: true,
      untilTpOnly: true,
      oppositeFilter: true,
      targetLadderEnabled: false,
    }),
  };
}

export function buildBacktestProfitProtection(
  presetId: ProfitProtectPresetId,
  customForm: ProfitProtectForm,
): BacktestProfitProtectionPayload | undefined {
  if (presetId === 'off') return undefined;
  const preset = PROFIT_PROTECT_PRESETS.find((row) => row.id === presetId);
  const settings = presetId === 'custom'
    ? formToPayload({ ...customForm, enabled: true })
    : preset?.settings;
  if (!settings?.enabled) return undefined;
  return profitProtectSettingsToBacktest(settings, presetId);
}

export function retracePctFromPeakLock(peakLockPct: number): number {
  return Math.min(50, Math.max(1, 100 - peakLockPct));
}

export function peakLockPctFromRetrace(retracePct: number): number {
  return Math.min(99, Math.max(50, 100 - retracePct));
}

/** Values for Auto Trade session fields (Telegram standard → live retrace partial close). */
export function telegramStandardAutoTradeProfitProtect(): {
  enableProfitProtect: true;
  enableTargetTrailing: false;
  profitProtectMinPoints: number;
  profitProtectMinRiskPct: number;
  profitProtectRetracePct: number;
  profitProtectBookPct: number;
} {
  const preset = PROFIT_PROTECT_PRESETS.find((row) => row.id === 'telegram_standard')!.settings;
  const lock = preset.bookPct ?? 75;
  const retrace = preset.bookRetracePct && preset.bookRetracePct > 0
    ? preset.bookRetracePct
    : retracePctFromPeakLock(lock);
  return {
    enableProfitProtect: true,
    enableTargetTrailing: false,
    profitProtectMinPoints: preset.minPeakPoints ?? 10,
    profitProtectMinRiskPct: preset.minRiskPct ?? 50,
    profitProtectRetracePct: retrace,
    profitProtectBookPct: preset.bookVolumePct ?? 50,
  };
}

export type AutoTradeSessionProfitHint = {
  enableProfitProtect?: boolean;
  profitProtectMinPoints?: number;
  profitProtectMinRiskPct?: number;
  profitProtectRetracePct?: number;
  profitProtectBookPct?: number;
  profitProtectFullCloseRetracePct?: number;
  profitProtectReEntryEnabled?: boolean;
  profitProtectReEntrySlPoints?: number;
  profitProtectMaxCycles?: number;
  telegramAlertsEnabled?: boolean;
};

/** Pick preset + custom form from live Auto Trade session (MT5 retrace vs Telegram-style). */
export function profitProtectFromAutoTradeSession(
  session: AutoTradeSessionProfitHint | null | undefined,
): { presetId: ProfitProtectPresetId; customForm: ProfitProtectForm } {
  return autoTradeSessionToProfitProtectUi(session);
}