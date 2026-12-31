'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CandlestickChart, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { TelegramOnly } from '@/components/telegram-only';
import { parseGroupList, tgFetchJson } from '@/lib/telegram-group-signals-fetch';
import {
  fusionAgentApi,
  type FusionMt5DailyPnlAccount,
  type FusionSettings,
  type FusionVerifyResult,
} from '@/lib/fusion-agent-fetch';
import { FusionAgentHelpBox } from './fusion-agent-help-box';
import { LossGuardFields } from './loss-guard-fields';
import { ReentrySlBySymbol } from './reentry-sl-by-symbol';
import { InfoTip } from './info-tip';
import type { FieldHelpKey } from '@/lib/field-help';
import { EMPTY_LOSS_GUARD_FORM } from '@/lib/profit-protect-types';
import { useFusionLocale } from './fusion-agent-locale';

const TFS = ['5m', '15m', '30m', '1h', '4h'] as const;

type BrokerPick = {
  id?: string;
  _id?: string;
  alias?: string;
  displayName?: string;
  platform?: string;
  connectionStatus?: string;
};

function brokerAccountId(b: BrokerPick): string {
  return (b.id ?? b._id ?? '').trim();
}

function brokerLabel(b: BrokerPick): string {
  const id = brokerAccountId(b);
  const name = b.alias ?? b.displayName;
  const tail = id.length >= 6 ? id.slice(-6) : id || '—';
  return name ? `${name} (${tail})` : tail;
}

function normalizeRowAccountId(id: unknown): string {
  if (id == null) return '';
  return String(id).trim();
}

/** Next connected MT5 broker row not already listed (multi-account auto-trade). */
function nextUnusedMt5AccountId(
  accountRows: { accountId?: string }[],
  mt5Accounts: BrokerPick[],
): string {
  const used = new Set(
    accountRows.map((r) => normalizeRowAccountId(r.accountId)).filter(Boolean),
  );
  for (const b of mt5Accounts) {
    const id = brokerAccountId(b);
    if (id && !used.has(id)) return id;
  }
  return '';
}

export function FusionAgentSettingsTab({
  settings,
  onChange,
  onToggleTf,
  onSave,
  onMt5Persist,
  onVerify,
  verify,
  busy,
}: {
  settings: FusionSettings;
  onChange: (next: FusionSettings) => void;
  onToggleTf: (tf: string) => void;
  onSave: () => void;
  onMt5Persist?: (next: FusionSettings) => void;
  onVerify: () => void;
  verify: FusionVerifyResult | null;
  busy: string;
}) {
  const { tr } = useFusionLocale();
  const [brokers, setBrokers] = useState<BrokerPick[]>([]);
  const [telegramGroups, setTelegramGroups] = useState<{ chatId: string; title: string }[]>([]);
  const [groupsHint, setGroupsHint] = useState('');
  const [dailyPnl, setDailyPnl] = useState<FusionMt5DailyPnlAccount[]>([]);
  const mt5Accounts = brokers.filter((b) => b.platform === 'MT5' && brokerAccountId(b));
  const loadBrokers = useCallback(async () => {
    try {
      const res = await fetch('/api/brokers/accounts', { cache: 'no-store', credentials: 'same-origin' });
      const payload = await res.json();
      if (Array.isArray(payload)) setBrokers(payload as BrokerPick[]);
    } catch {
      /* optional */
    }
  }, []);
  const loadTelegramGroups = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('groups');
    if (!ok) {
      setGroupsHint('Connect Telegram under Group signals to load your groups.');
      return;
    }
    const rows = parseGroupList(payload).map((row) => ({
      chatId: row.chatId,
      title: row.title,
    }));
    setTelegramGroups(rows);
    setGroupsHint(
      rows.length === 0 ? 'No groups yet — open Telegram auto trade and tap Sync groups.' : '',
    );
  }, []);

  useEffect(() => {
    void loadBrokers();
    void loadTelegramGroups();
  }, [loadBrokers, loadTelegramGroups]);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void fusionAgentApi
        .mt5DailyPnl()
        .then((snap) => {
          if (!cancelled) setDailyPnl(snap.accounts ?? []);
        })
        .catch(() => {});
    };
    load();
    const id = setInterval(load, 12_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const fusionTelegramGroupOptions = useMemo(() => {
    const rows = [...telegramGroups];
    const saved = settings.telegramChatId?.trim();
    if (saved && !rows.some((row) => row.chatId === saved)) {
      rows.unshift({ chatId: saved, title: `Saved (${saved})` });
    }
    return rows;
  }, [settings.telegramChatId, telegramGroups]);

  const newsTelegramGroupOptions = useMemo(() => {
    const rows = [...telegramGroups];
    const saved = settings.newsTelegramChatId?.trim();
    if (saved && !rows.some((row) => row.chatId === saved)) {
      rows.unshift({ chatId: saved, title: `Saved (${saved})` });
    }
    return rows;
  }, [settings.newsTelegramChatId, telegramGroups]);

  const newsGroupDisabled =
    settings.newsAlertsEnabled === false &&
    settings.calendarAlertsEnabled === false &&
    settings.intelCautionTelegramEnabled === false;

  const accountRows = settings.mt5AutoTradeAccounts ?? [];
  const usedMt5AccountIds = useMemo(
    () => new Set(accountRows.map((r) => normalizeRowAccountId(r.accountId)).filter(Boolean)),
    [accountRows],
  );
  const canAddMoreMt5Accounts = mt5Accounts.some((b) => {
    const id = brokerAccountId(b);
    return id && !usedMt5AccountIds.has(id);
  });
  const setAccountRows = (rows: typeof accountRows, persist = false) => {
    const next = { ...settings, mt5AutoTradeAccounts: rows };
    onChange(next);
    if (persist && settings.mt5AutoTradeEnabled) onMt5Persist?.(next);
  };

  const profitProtectOn = settings.mt5ProfitProtect?.enabled !== false;
  const patchMt5ProfitProtect = (
    patch: Partial<NonNullable<typeof settings.mt5ProfitProtect>>,
    persist = false,
  ) => {
    const next = {
      ...settings,
      mt5ProfitProtect: { ...settings.mt5ProfitProtect, ...patch },
    };
    onChange(next);
    if (persist && settings.mt5AutoTradeEnabled) onMt5Persist?.(next);
  };

  const weightSum =
    (settings.weightTechnical ?? 0.5) + (settings.weightNews ?? 0.3) + (settings.weightSocial ?? 0.2);

  return (
    <div className="fusion-settings-suite">
      <FusionAgentHelpBox title={tr('tabSettings')}>
        <p>{tr('settingsIntro')}</p>
      </FusionAgentHelpBox>

      <section className="fusion-settings-card section-panel">
        <header className="fusion-settings-card-head">
          <span className="fusion-settings-icon">⏱</span>
          <div>
            <h2 className="fusion-settings-card-title">{tr('alertTfTitle')} <InfoTip k="fuTimeframes" /></h2>
            <p className="fusion-settings-card-desc">{tr('settingsTfHint')}</p>
          </div>
        </header>
        <div className="fusion-tf-grid" role="group">
          {TFS.map((tf) => {
            const on = settings.defaultAlertTimeframes?.includes(tf);
            return (
              <button key={tf} type="button" className={on ? 'tf-chip on' : 'tf-chip'} onClick={() => onToggleTf(tf)}>
                {tf}
              </button>
            );
          })}
        </div>
      </section>

      <section className="fusion-settings-card section-panel">
        <header className="fusion-settings-card-head">
          <span className="fusion-settings-icon">📲</span>
          <div>
            <h2 className="fusion-settings-card-title">{tr('settingsNotifyTitle')}</h2>
            <p className="fusion-settings-card-desc">{tr('settingsNotifyHint')}</p>
          </div>
        </header>
        <ul className="fusion-settings-toggle-list">
          <ToggleRow
            label={tr('pushOn')}
            hint={tr('pushHint')}
            checked={settings.pushEnabled !== false}
            onChange={(v) => onChange({ ...settings, pushEnabled: v })}
          />
          <TelegramOnly>
            <ToggleRow
              label={tr('telegramOn')}
              hint={tr('settingsTelegramHint')}
              checked={settings.telegramEnabled !== false}
              onChange={(v) => onChange({ ...settings, telegramEnabled: v })}
            />
            <TelegramGroupPick
              label={tr('settingsFusionTelegramGroup')}
              hint={tr('settingsFusionTelegramGroupHint')}
              groupsHint={groupsHint}
              placeholder={tr('settingsTelegramGroupPlaceholder')}
              value={settings.telegramChatId ?? ''}
              disabled={settings.telegramEnabled === false}
              options={fusionTelegramGroupOptions}
              onChange={(v) => onChange({ ...settings, telegramChatId: v })}
            />
          </TelegramOnly>
          <ToggleRow
            label={tr('newsAlertsOn')}
            checked={settings.newsAlertsEnabled !== false}
            onChange={(v) => onChange({ ...settings, newsAlertsEnabled: v })}
          />
          <ToggleRow
            label={tr('calendarAlertsOn')}
            checked={settings.calendarAlertsEnabled !== false}
            onChange={(v) => onChange({ ...settings, calendarAlertsEnabled: v })}
          />
          <TelegramOnly>
            <ToggleRow
              label={tr('intelCautionTelegramOn')}
              hint={tr('intelCautionTelegramHint')}
              checked={settings.intelCautionTelegramEnabled !== false}
              onChange={(v) => onChange({ ...settings, intelCautionTelegramEnabled: v })}
            />
            <div className="fusion-intel-tg-timing">
              <label className="fusion-min-occ-row">
                <span className="field-label-row">{tr('intelCautionIntervalMin')}<InfoTip k="fuIntelInterval" /></span>
                <input
                  type="number"
                  min={2}
                  max={60}
                  value={settings.intelCautionTelegramIntervalMin ?? 5}
                  disabled={settings.intelCautionTelegramEnabled === false}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      intelCautionTelegramIntervalMin: Number(e.target.value) || 5,
                    })
                  }
                />
              </label>
              <label className="fusion-min-occ-row">
                <span className="field-label-row">{tr('intelCautionCooldownMin')}<InfoTip k="fuIntelCooldown" /></span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={settings.intelCautionTelegramCooldownMin ?? 15}
                  disabled={settings.intelCautionTelegramEnabled === false}
                  onChange={(e) =>
                    onChange({
                      ...settings,
                      intelCautionTelegramCooldownMin: Number(e.target.value) || 15,
                    })
                  }
                />
              </label>
            </div>
            <TelegramGroupPick
              label={tr('settingsNewsTelegramGroup')}
              hint={tr('settingsNewsTelegramGroupHint')}
              placeholder={tr('settingsTelegramGroupPlaceholder')}
              value={settings.newsTelegramChatId ?? ''}
              disabled={settings.telegramEnabled === false || newsGroupDisabled}
              options={newsTelegramGroupOptions}
              onChange={(v) => onChange({ ...settings, newsTelegramChatId: v })}
            />
          </TelegramOnly>
        </ul>
      </section>

      <section className="fusion-settings-card section-panel">
        <header className="fusion-settings-card-head">
          <span className="fusion-settings-icon">🧠</span>
          <div>
            <h2 className="fusion-settings-card-title">{tr('settingsJournalAlertTitle')}</h2>
            <p className="fusion-settings-card-desc">{tr('settingsJournalAlertHint')}</p>
          </div>
        </header>
        <ul className="fusion-settings-toggle-list">
          <ToggleRow
            label={tr('learnedAlertOn')}
            checked={settings.learnedStrategyAlertsEnabled !== false}
            onChange={(v) => onChange({ ...settings, learnedStrategyAlertsEnabled: v })}
          />
        </ul>
        <label className="fusion-min-occ-row">
          <span className="field-label-row">{tr('learnedMinOcc')}<InfoTip k="fuMinStudy" /></span>
          <input
            type="number"
            min={1}
            max={99}
            value={settings.learnedStrategyMinOccurrence ?? 1}
            onChange={(e) =>
              onChange({
                ...settings,
                learnedStrategyMinOccurrence: Math.max(1, Math.min(99, Number(e.target.value) || 1)),
              })
            }
          />
        </label>
      </section>

      <section className="fusion-settings-card section-panel">
        <header className="fusion-settings-card-head">
          <span className="fusion-settings-icon">🔒</span>
          <div>
            <h2 className="fusion-settings-card-title">{tr('slTrailTitle')}</h2>
            <p className="fusion-settings-card-desc">{tr('slTrailHint')}</p>
          </div>
        </header>
        <ul className="fusion-settings-toggle-list">
          <ToggleRow
            label={tr('slTrailTitle')}
            hint={tr('slTrailNew')}
            checked={settings.slTrail === true}
            onChange={(v) => onChange({ ...settings, slTrail: v })}
          />
        </ul>
      </section>

      <section className="fusion-settings-card section-panel">
        <header className="fusion-settings-card-head">
          <span className="fusion-settings-icon">🤖</span>
          <div>
            <h2 className="fusion-settings-card-title">{tr('settingsMt5Title')}</h2>
            <p className="fusion-settings-card-desc">{tr('settingsMt5Hint')}</p>
          </div>
        </header>
        <ul className="fusion-settings-toggle-list">
          <ToggleRow
            label={tr('mt5AutoTradeOn')}
            tip="fuMt5"
            checked={settings.mt5AutoTradeEnabled === true}
            onChange={(v) => {
              const next: typeof settings = { ...settings, mt5AutoTradeEnabled: v };
              if (v && accountRows.length === 0 && mt5Accounts.length > 0) {
                const id = brokerAccountId(mt5Accounts[0]);
                if (id) {
                  next.mt5AutoTradeAccounts = [{ accountId: id, volume: 0.01, profitProtect: { enabled: true } }];
                }
              }
              onChange(next);
              onMt5Persist?.(next);
            }}
          />
          {settings.mt5AutoTradeEnabled ? (
            <ToggleRow
              label={tr('mt5EveryAlert')}
              hint={tr('mt5EveryAlertHint')}
              checked={settings.mt5AutoTradeEveryAlert === true}
              onChange={(v) => {
                const next: typeof settings = { ...settings, mt5AutoTradeEveryAlert: v };
                onChange(next);
                onMt5Persist?.(next);
              }}
            />
          ) : null}
        </ul>
        {settings.mt5AutoTradeEnabled ? (
          <>
          <div className="fusion-mt5-daily-limits">
            <h3 className="fusion-mt5-pp-title">{tr('mt5DailyLimitsTitle')}</h3>
            <p className="fusion-muted fusion-mt5-pp-hint">{tr('mt5DailyLimitsBrokerHint')}</p>
            {dailyPnl.length > 0 ? (
              <div className="fusion-mt5-pnl-table-wrap">
                <h4 className="fusion-mt5-pp-title">{tr('mt5DailyPnlTitle')}</h4>
                <table className="fusion-mt5-pnl-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Realized</th>
                      <th>Float</th>
                      <th>Total</th>
                      <th>{tr('mt5DailyMinMet')}</th>
                      <th>{tr('mt5DailyFloorGuard')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailyPnl.map((row) => {
                      const label = brokerLabel(mt5Accounts.find((b) => brokerAccountId(b) === row.accountId) ?? { id: row.accountId });
                      return (
                        <tr key={row.accountId} className={row.floorGuardActive ? 'fusion-mt5-pnl-stopped' : ''}>
                          <td>{label}</td>
                          <td>${row.realizedUsd.toFixed(2)}</td>
                          <td>${row.floatingUsd.toFixed(2)}</td>
                          <td>
                            <strong>${row.totalPnlUsd.toFixed(2)}</strong>
                          </td>
                          <td>{row.minProfitMet ? '✓' : '—'}</td>
                          <td title={row.stopReason}>{row.floorGuardActive ? '✓' : '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
          <div className="fusion-mt5-accounts">
            {mt5Accounts.length === 0 ? (
              <p className="fusion-muted">{tr('mt5NoBrokers')}</p>
            ) : (
              <>
                {accountRows.map((row, i) => (
                  <div key={i} className="fusion-mt5-row">
                    <select
                      value={normalizeRowAccountId(row.accountId)}
                      onChange={(e) => {
                        const picked = e.target.value;
                        const taken = accountRows.some(
                          (r, j) => j !== i && normalizeRowAccountId(r.accountId) === picked,
                        );
                        if (picked && taken) return;
                        const next = [...accountRows];
                        next[i] = { ...next[i], accountId: picked };
                        setAccountRows(next, true);
                      }}
                    >
                      <option value="">{tr('mt5PickAccount')}</option>
                      {mt5Accounts.map((b) => {
                        const id = brokerAccountId(b);
                        const takenElsewhere = accountRows.some(
                          (r, j) => j !== i && normalizeRowAccountId(r.accountId) === id,
                        );
                        return (
                          <option key={id} value={id} disabled={takenElsewhere && normalizeRowAccountId(row.accountId) !== id}>
                            {brokerLabel(b)} ({b.connectionStatus ?? '—'})
                          </option>
                        );
                      })}
                    </select>
                    <label>
                      {tr('mt5Lots')}
                      <input
                        type="number"
                        min={0.01}
                        max={100}
                        step={0.01}
                        value={row.volume ?? 0.01}
                        onChange={(e) => {
                          const next = [...accountRows];
                          next[i] = { ...next[i], volume: Math.max(0.01, Number(e.target.value) || 0.01) };
                          setAccountRows(next);
                        }}
                        onBlur={(e) => {
                          const next = [...accountRows];
                          next[i] = {
                            ...next[i],
                            volume: Math.max(0.01, Number(e.target.value) || 0.01),
                          };
                          setAccountRows(next, true);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="connect-button tone-danger"
                      aria-label="Remove"
                      onClick={() => setAccountRows(accountRows.filter((_, j) => j !== i), true)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="connect-button"
                  disabled={!canAddMoreMt5Accounts}
                  title={!canAddMoreMt5Accounts ? tr('mt5AllAccountsUsedHint') : undefined}
                  onClick={() => {
                    const accountId = nextUnusedMt5AccountId(accountRows, mt5Accounts);
                    if (!accountId) return;
                    setAccountRows(
                      [
                        ...accountRows,
                        {
                          accountId,
                          volume: 0.01,
                          profitProtect: { enabled: true },
                        },
                      ],
                      true,
                    );
                  }}
                >
                  <Plus size={14} /> {tr('mt5AddAccount')}
                </button>
                {!canAddMoreMt5Accounts && mt5Accounts.length > 0 ? (
                  <p className="fusion-muted fusion-mt5-add-hint">{tr('mt5AllAccountsUsedHint')}</p>
                ) : null}
              </>
            )}
            <div className="fusion-mt5-pp-block">
              <h3 className="fusion-mt5-pp-title">{tr('mt5PpTitle')} <InfoTip k="ppMain" /></h3>
              <p className="fusion-muted fusion-mt5-pp-hint">{tr(settings.slTrail ? 'slTrailPpOff' : 'mt5PpHint')}</p>
              <ul className="fusion-settings-toggle-list">
                <ToggleRow
                  label={tr('mt5PpSwitch')}
                  hint={tr('mt5PpSwitchHint')}
                  checked={profitProtectOn}
                  onChange={(v) => patchMt5ProfitProtect({ enabled: v }, true)}
                />
              </ul>
              {profitProtectOn ? (
              <>
              <div className="fusion-mt5-pp-fields">
                <label className="fusion-min-occ-row">
                  <span className="field-label-row">{tr('mt5PeakBookLotsPct')}<InfoTip k="ppBookVolume" /></span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={settings.mt5ProfitProtect?.bookVolumePct ?? 50}
                    onChange={(e) =>
                      patchMt5ProfitProtect({
                        bookVolumePct: Math.min(100, Math.max(1, Number(e.target.value) || 50)),
                      })
                    }
                    onBlur={(e) =>
                      patchMt5ProfitProtect(
                        {
                          bookVolumePct: Math.min(100, Math.max(1, Number(e.target.value) || 50)),
                        },
                        true,
                      )
                    }
                  />
                </label>
                <label className="fusion-min-occ-row">
                  <span className="field-label-row">{tr('mt5PeakLockPct')}<InfoTip k="ppPeakLock" /></span>
                  <input
                    type="number"
                    min={50}
                    max={99}
                    value={settings.mt5ProfitProtect?.bookPct ?? 75}
                    onChange={(e) =>
                      patchMt5ProfitProtect({
                        bookPct: Math.min(99, Math.max(50, Number(e.target.value) || 75)),
                      })
                    }
                    onBlur={(e) =>
                      patchMt5ProfitProtect(
                        { bookPct: Math.min(99, Math.max(50, Number(e.target.value) || 75)) },
                        true,
                      )
                    }
                  />
                </label>
                <label className="fusion-min-occ-row">
                  <span className="field-label-row">{tr('mt5FirstBookRetracePct')}<InfoTip k="ppBookRetrace" /></span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    placeholder={String(100 - (settings.mt5ProfitProtect?.bookPct ?? 75))}
                    value={settings.mt5ProfitProtect?.bookRetracePct ?? ''}
                    onChange={(e) => {
                      const v = e.target.value.trim();
                      patchMt5ProfitProtect({
                        bookRetracePct: v === '' ? undefined : Math.min(99, Math.max(1, Number(v) || 0)),
                      });
                    }}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      patchMt5ProfitProtect(
                        {
                          bookRetracePct:
                            v === '' ? undefined : Math.min(99, Math.max(1, Number(v) || 0)),
                        },
                        true,
                      );
                    }}
                  />
                </label>
              </div>
              <ul className="fusion-settings-toggle-list">
                <ToggleRow
                  label={tr('mt5ReEntryOn')}
                  tip="ppReentry"
                  checked={settings.mt5ProfitProtect?.reEntryEnabled === true}
                  onChange={(v) =>
                    onChange({
                      ...settings,
                      mt5ProfitProtect: {
                        ...settings.mt5ProfitProtect,
                        reEntryEnabled: v,
                        maxCycles: v ? Math.max(1, settings.mt5ProfitProtect?.maxCycles ?? 1) : 0,
                      },
                    })
                  }
                />
              </ul>
              <div className="fusion-mt5-pp-fields">
                <label className="fusion-min-occ-row">
                  <span className="field-label-row">{tr('mt5MaxCycles')}<InfoTip k="ppMaxCycles" /></span>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    disabled={!settings.mt5ProfitProtect?.reEntryEnabled}
                    value={settings.mt5ProfitProtect?.maxCycles ?? 1}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        mt5ProfitProtect: {
                          ...settings.mt5ProfitProtect,
                          maxCycles: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                        },
                      })
                    }
                  />
                </label>
                <label className="fusion-min-occ-row">
                  <span className="field-label-row">{tr('mt5ReEntrySl')}<InfoTip k="ppReentrySl" /></span>
                  <input
                    type="number"
                    min={0.01}
                    max={500}
                    step={0.1}
                    disabled={!settings.mt5ProfitProtect?.reEntryEnabled}
                    value={settings.mt5ProfitProtect?.reEntrySlPoints ?? 10}
                    onChange={(e) =>
                      onChange({
                        ...settings,
                        mt5ProfitProtect: {
                          ...settings.mt5ProfitProtect,
                          reEntrySlPoints: Math.min(500, Math.max(0.01, Number(e.target.value) || 10)),
                        },
                      })
                    }
                  />
                </label>
              </div>
              </>
              ) : null}
              <LossGuardFields
                value={settings.mt5ProfitProtect?.lossGuardForm ?? EMPTY_LOSS_GUARD_FORM}
                onChange={(lossGuardForm) =>
                  onChange({
                    ...settings,
                    mt5ProfitProtect: { ...settings.mt5ProfitProtect, lossGuardForm },
                  })
                }
              />
              <ReentrySlBySymbol
                rows={settings.mt5ProfitProtect?.reEntrySlRows ?? []}
                onChange={(reEntrySlRows) =>
                  onChange({
                    ...settings,
                    mt5ProfitProtect: { ...settings.mt5ProfitProtect, reEntrySlRows },
                  })
                }
              />
            </div>
          </div>
          </>
        ) : null}
      </section>

      <section className="fusion-settings-card section-panel">
        <header className="fusion-settings-card-head">
          <span className="fusion-settings-icon">⚖️</span>
          <div>
            <h2 className="fusion-settings-card-title">{tr('weightsTitle')} <InfoTip k="fuWeights" /></h2>
            <p className="fusion-settings-card-desc">{tr('weightsHint')}</p>
          </div>
        </header>
        <div className="fusion-weight-bars">
          <WeightSlider
            label="Technical"
            short="T"
            color="tech"
            value={settings.weightTechnical ?? 0.5}
            onChange={(v) => onChange({ ...settings, weightTechnical: v })}
          />
          <WeightSlider
            label="News"
            short="N"
            color="news"
            value={settings.weightNews ?? 0.3}
            onChange={(v) => onChange({ ...settings, weightNews: v })}
          />
          <WeightSlider
            label="Social"
            short="S"
            color="social"
            value={settings.weightSocial ?? 0.2}
            onChange={(v) => onChange({ ...settings, weightSocial: v })}
          />
        </div>
        <p className="fusion-weight-sum">
          {tr('weightSum')}: <strong>{weightSum.toFixed(2)}</strong>{' '}
          <span className="fusion-muted">{tr('weightBalanced')}</span>
        </p>
      </section>

      <section className="fusion-settings-card section-panel">
        <header className="fusion-settings-card-head">
          <span className="fusion-settings-icon">💾</span>
          <div>
            <h2 className="fusion-settings-card-title">{tr('settingsActionsTitle')}</h2>
            <p className="fusion-settings-card-desc">{tr('settingsActionsHint')}</p>
          </div>
        </header>
        <div className="fusion-settings-actions">
          <button type="button" className="submit-button compact-submit" disabled={!!busy} onClick={onSave}>
            {busy === 'save' ? <Loader2 className="spin" size={16} /> : <Save size={16} />}
            {tr('save')}
          </button>
          <button type="button" className="connect-button" disabled={!!busy} onClick={onVerify}>
            <CandlestickChart size={15} />
            {busy === 'mrpc' ? tr('checkingMrpc') : tr('checkMrpc')}
          </button>
        </div>
        {verify && <VerifyBox verify={verify} tr={tr} />}
      </section>
    </div>
  );
}

function TelegramGroupPick({
  label,
  hint,
  groupsHint,
  placeholder,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  groupsHint?: string;
  placeholder: string;
  value: string;
  options: { chatId: string; title: string }[];
  disabled?: boolean;
  onChange: (chatId: string) => void;
}) {
  return (
    <li className={disabled ? 'fusion-group-pick is-disabled' : 'fusion-group-pick'}>
      <span className="fusion-group-pick-label">{label}</span>
      <select
        className="fusion-group-pick-select"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((row) => (
          <option key={row.chatId} value={row.chatId}>
            {row.title}
          </option>
        ))}
      </select>
      <span className="fusion-group-pick-hint">
        {groupsHint ? (
          <>
            {groupsHint}{' '}
            <Link href="/forex/telegram-auto-trade">Open Telegram auto trade</Link>
          </>
        ) : (
          hint
        )}
      </span>
    </li>
  );
}

function ToggleRow({
  label,
  hint,
  tip,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  tip?: FieldHelpKey;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <li className="fusion-toggle-item">
      <div className="fusion-toggle-copy">
        <span className="toggle-label">{label}{tip ? <InfoTip k={tip} /> : null}</span>
        {hint && <span className="toggle-hint">{hint}</span>}
      </div>
      <label className="switch">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="switch-slider" />
      </label>
    </li>
  );
}

function WeightSlider({
  label,
  short,
  color,
  value,
  onChange,
}: {
  label: string;
  short: string;
  color: 'tech' | 'news' | 'social';
  value: number;
  onChange: (v: number) => void;
}) {
  const pct = Math.round(value * 100);
  return (
    <div className={`fusion-weight-row color-${color}`}>
      <div className="fusion-weight-row-head">
        <span className="fusion-weight-short">{short}</span>
        <span className="fusion-weight-name">{label}</span>
        <span className="fusion-weight-val">{value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={value}
        style={{ ['--pct' as string]: `${pct}%` }}
        onChange={(e) => onChange(+e.target.value)}
      />
    </div>
  );
}

function VerifyBox({
  verify,
  tr,
}: {
  verify: FusionVerifyResult;
  tr: (key: import('@/lib/fusion-agent-i18n').FusionI18nKey) => string;
}) {
  const ok = verify.passed === verify.total;
  const failed = verify.results.filter((r) => !r.ok);
  return (
    <div className={`fusion-verify-box${ok ? ' ok' : ' warn'}`}>
      <p className="fusion-verify-summary">
        {ok ? '✓' : '⚠'} {verify.passed}/{verify.total} {tr('pairsOk')}
      </p>
      {!ok && failed.length > 0 && (
        <ul className="fusion-verify-fail-list">
          {failed.slice(0, 8).map((r) => (
            <li key={`${r.symbol}-${r.timeframe}`}>
              {r.symbol} · {r.timeframe}
            </li>
          ))}
          {failed.length > 8 && <li>+{failed.length - 8} more</li>}
        </ul>
      )}
    </div>
  );
}