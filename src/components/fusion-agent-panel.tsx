'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  CandlestickChart,
  Loader2,
  Newspaper,
  Radar,
  Settings2,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  fusionAgentApi,
  enrichFusionSettingsFromApi,
  prepareFusionSettingsForSave,
  type FusionAlert,
  type FusionSettings,
  type FusionStatus,
  type FusionVerifyResult,
} from '@/lib/fusion-agent-fetch';
import { FusionAgentJournalTab } from './fusion-agent-journal-tab';
import { FusionAgentNewsTab } from './fusion-agent-news-tab';
import { FusionAgentAlertsTab } from './fusion-agent-alerts-tab';
import { FusionAgentSettingsTab } from './fusion-agent-settings-tab';
import { FusionAgentLocaleProvider, useFusionLocale } from './fusion-agent-locale';
import { FusionMarketBiasBanner } from './fusion-market-bias-banner';
import { FUSION_LOCALE_LABEL, type FusionI18nKey, type FusionLocale } from '@/lib/fusion-agent-i18n';

type Tab = 'journal' | 'alerts' | 'news' | 'settings';

const TAB_META: Record<Tab, { labelKey: FusionI18nKey; icon: typeof Sparkles }> = {
  journal: { labelKey: 'tabJournal', icon: Brain },
  alerts: { labelKey: 'tabAlerts', icon: Zap },
  news: { labelKey: 'tabNews', icon: Newspaper },
  settings: { labelKey: 'tabSettings', icon: Settings2 },
};

export function FusionAgentPanel() {
  return (
    <FusionAgentLocaleProvider>
      <FusionAgentPanelBody />
    </FusionAgentLocaleProvider>
  );
}

function FusionAgentPanelBody() {
  const { locale, setLocale, tr } = useFusionLocale();
  const [tab, setTab] = useState<Tab>('journal');
  const [status, setStatus] = useState<FusionStatus | null>(null);
  const [alerts, setAlerts] = useState<FusionAlert[]>([]);
  const [settings, setSettings] = useState<FusionSettings | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [verify, setVerify] = useState<FusionVerifyResult | null>(null);

  const [settingsFailed, setSettingsFailed] = useState(false);

  const loadSettings = useCallback(async () => {
    setSettingsFailed(false);
    try {
      setSettings(enrichFusionSettingsFromApi(await fusionAgentApi.settings()));
    } catch (e) {
      setSettingsFailed(true);
      throw e;
    }
  }, []);

  const loadStatus = useCallback(async () => {
    const st = await fusionAgentApi.status();
    if (!st.market_bias) {
      try {
        const pulse = await fusionAgentApi.marketPulse();
        if (pulse.bias) st.market_bias = pulse.bias;
      } catch {
        /* ignore — scan may not have run yet */
      }
    }
    setStatus(st);
  }, []);

  /** Each part shows as soon as it is there: a slow or failed one does not hold back the others. */
  const refresh = useCallback(async () => {
    const parts = await Promise.allSettled([loadStatus(), fusionAgentApi.alerts().then(setAlerts), loadSettings()]);
    const failed = parts.find((part) => part.status === 'rejected');
    if (failed) throw failed.reason;
  }, [loadStatus, loadSettings]);

  useEffect(() => {
    void refresh().catch((e) => setMsg(String(e)));
    const t = setInterval(() => {
      void fusionAgentApi.alerts().then(setAlerts).catch(() => {});
    }, 30_000);
    return () => clearInterval(t);
  }, [refresh]);

  const runScan = async () => {
    setBusy('scan');
    try {
      const r = await fusionAgentApi.runScan();
      const bias = r.marketBias?.bias ?? 'NEUTRAL';
      setMsg(
        tr('scanCompleteBias')
          .replace('{created}', String(r.created))
          .replace('{bias}', bias),
      );
      setStatus((prev) =>
        prev ? { ...prev, market_bias: r.marketBias ?? prev.market_bias } : prev,
      );
      await refresh();
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy('');
    }
  };

  const verifyMrpc = async () => {
    setBusy('mrpc');
    try {
      const r = await fusionAgentApi.verifyMrpc();
      setVerify(r);
      setMsg(`MRPC: ${r.passed}/${r.total} pairs OK`);
      await refresh();
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy('');
    }
  };

  const cleanupAlerts = async () => {
    setBusy('cleanup');
    try {
      const r = await fusionAgentApi.cleanupAlertDuplicates();
      setMsg(`Removed ${r.removed} duplicate alert(s)`);
      await refresh();
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy('');
    }
  };

  const deleteAllAlerts = async () => {
    if (!window.confirm(tr('deleteAllConfirm'))) return;
    setBusy('delete');
    try {
      const r = await fusionAgentApi.deleteAllAlerts();
      setMsg(`Deleted ${r.deleted} alert(s)`);
      setAlerts([]);
      await refresh();
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy('');
    }
  };

  const persistSettings = async (draft: FusionSettings, opts?: { requireMt5Account?: boolean }) => {
    if (
      opts?.requireMt5Account &&
      draft.mt5AutoTradeEnabled &&
      !(draft.mt5AutoTradeAccounts ?? []).some((a) => String(a.accountId ?? '').trim())
    ) {
      setMsg(tr('mt5SaveNeedAccount'));
      return;
    }
    setBusy('save');
    try {
      const saved = await fusionAgentApi.saveSettings(prepareFusionSettingsForSave(draft));
      setSettings(enrichFusionSettingsFromApi(saved));
      setMsg(tr('settingsSaved'));
    } catch (e) {
      setMsg(String(e));
    } finally {
      setBusy('');
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    await persistSettings(settings, { requireMt5Account: true });
  };

  const toggleTf = (tf: string) => {
    if (!settings) return;
    const set = new Set(settings.defaultAlertTimeframes ?? ['5m']);
    if (set.has(tf)) set.delete(tf);
    else set.add(tf);
    if (!set.size) return;
    setSettings({ ...settings, defaultAlertTimeframes: [...set] });
  };

  return (
    <div className="fusion-suite">
      <section className="fusion-hero section-panel">
        <div className="fusion-hero-head">
          <div>
            <span className="eyebrow">FUSION INTELLIGENCE</span>
            <h2 className="fusion-hero-title">Technical · News · Social</h2>
            <p className="fusion-hero-sub">{tr('heroSub')}</p>
          </div>
          <div className="fusion-lang-select" role="group" aria-label={tr('langLabel')}>
            <span className="fusion-lang-label">{tr('langLabel')}:</span>
            {(['en', 'mr', 'hi'] as FusionLocale[]).map((l) => (
              <button
                key={l}
                type="button"
                className={locale === l ? 'fusion-lang-btn active' : 'fusion-lang-btn'}
                onClick={() => setLocale(l)}
              >
                {FUSION_LOCALE_LABEL[l]}
              </button>
            ))}
          </div>
          <div className="fusion-hero-actions">
            <button
              type="button"
              className="submit-button compact-submit"
              disabled={!!busy}
              onClick={() => void runScan()}
            >
              {busy === 'scan' ? <Loader2 className="spin" size={16} /> : <Radar size={16} />}
              {busy === 'scan' ? tr('scanning') : tr('runFusionScan')}
            </button>
            <button type="button" className="connect-button" disabled={!!busy} onClick={() => void verifyMrpc()}>
              <CandlestickChart size={15} />
              {busy === 'mrpc' ? tr('verifying') : tr('verifyMrpc')}
            </button>
          </div>
        </div>

        {(locale === 'mr' || locale === 'hi') && status?.hint_mr && (
          <p className="fusion-hint-mr">{status.hint_mr}</p>
        )}
        <FusionMarketBiasBanner bias={status?.market_bias} />
        {msg && <p className="fusion-status-msg">{msg}</p>}

        {status && (
          <div className="fusion-stat-row">
            <div className={`suite-stat-chip ${status.checks.mrpc ? 'tone-pos' : 'tone-neg'}`}>
              <Activity size={18} />
              <div>
                <span>{tr('chipMrpc')}</span>
                <strong>{status.checks.mrpc ? tr('ready') : tr('configure')}</strong>
              </div>
            </div>
            <div className={`suite-stat-chip ${status.checks.gemini ? 'tone-gold' : ''}`}>
              <Sparkles size={18} />
              <div>
                <span>{tr('chipGemini')}</span>
                <strong>{status.checks.gemini ? tr('on') : tr('off')}</strong>
              </div>
            </div>
            <div className={`suite-stat-chip ${status.checks.telegram ? 'tone-pos' : ''}`}>
              <Zap size={18} />
              <div>
                <span>{tr('chipTelegram')}</span>
                <strong>{status.checks.telegram ? tr('on') : tr('off')}</strong>
              </div>
            </div>
            <div className="suite-stat-chip tone-shield">
              <CandlestickChart size={18} />
              <div>
                <span>{tr('chipCandles')}</span>
                <strong>{status.checks.candles_in_db}</strong>
              </div>
            </div>
            <div className="suite-stat-chip">
              <Zap size={18} />
              <div>
                <span>{tr('chipAlerts')}</span>
                <strong>{status.checks.alerts_saved}</strong>
              </div>
            </div>
            <div className="suite-stat-chip">
              <Brain size={18} />
              <div>
                <span>{tr('chipCalls')}</span>
                <strong>{status.checks.journal_calls}</strong>
              </div>
            </div>
          </div>
        )}
      </section>

      <nav className="fusion-tab-bar" aria-label="Fusion agent sections">
        {(Object.keys(TAB_META) as Tab[]).map((key) => {
          const Icon = TAB_META[key].icon;
          return (
            <button
              key={key}
              type="button"
              className={tab === key ? 'fusion-tab active' : 'fusion-tab'}
              onClick={() => setTab(key)}
            >
              <Icon size={15} />
              {tr(TAB_META[key].labelKey)}
            </button>
          );
        })}
      </nav>

      {tab === 'alerts' && (
        <FusionAgentAlertsTab
          alerts={alerts}
          status={status}
          mt5AutoTradeEnabled={settings?.mt5AutoTradeEnabled}
          busy={busy}
          onScan={() => void runScan()}
          onCleanup={() => void cleanupAlerts()}
          onDeleteAll={() => void deleteAllAlerts()}
        />
      )}

      {tab === 'journal' && <FusionAgentJournalTab onMessage={setMsg} />}
      {tab === 'news' && <FusionAgentNewsTab onMessage={setMsg} />}

      {tab === 'settings' && !settings && (
        <section className="fusion-settings-card section-panel">
          {settingsFailed ? (
            <>
              <p className="fusion-muted">{tr('settingsLoadFailed')}</p>
              <button type="button" className="connect-button" onClick={() => void loadSettings().then(() => setMsg('')).catch((e) => setMsg(String(e)))}>
                {tr('tryAgain')}
              </button>
            </>
          ) : (
            <p className="fusion-muted"><Loader2 className="spin" size={14} /> {tr('settingsLoading')}</p>
          )}
        </section>
      )}

      {tab === 'settings' && settings && (
        <FusionAgentSettingsTab
          settings={settings}
          onChange={setSettings}
          onToggleTf={toggleTf}
          onSave={() => void saveSettings()}
          onMt5Persist={(next) => void persistSettings(next, { requireMt5Account: next.mt5AutoTradeEnabled })}
          onVerify={() => void verifyMrpc()}
          verify={verify}
          busy={busy}
        />
      )}
    </div>
  );
}