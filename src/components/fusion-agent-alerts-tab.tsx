'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Radar, Trash2 } from 'lucide-react';
import {
  fusionAgentApi,
  type FusionAlert,
  type FusionAlertFilter,
  type FusionMt5Trade,
  type FusionPerformance,
  type FusionStatus,
} from '@/lib/fusion-agent-fetch';
import { FusionAgentHelpBox } from './fusion-agent-help-box';
import { FusionAgentAlertCard } from './fusion-agent-alert-card';
import { FusionAlertMt5Positions } from './fusion-alert-mt5-positions';
import { FusionAlertPerformance } from './fusion-alert-performance';
import { useFusionLocale } from './fusion-agent-locale';

const PAGE = 50;
const DAYS = [
  { days: 1, label: 'perfToday' },
  { days: 7, label: 'perf7' },
  { days: 30, label: 'perf30' },
  { days: 0, label: 'perfAll' },
] as const;

export function FusionAgentAlertsTab({
  status,
  busy,
  version,
  onScan,
  onCleanup,
  onDeleteAll,
  mt5AutoTradeEnabled,
}: {
  status: FusionStatus | null;
  mt5AutoTradeEnabled?: boolean;
  busy: string;
  /** Goes up when the panel changed the alerts, so the list loads again. */
  version: number;
  onScan: () => void;
  onCleanup: () => void;
  onDeleteAll: () => void;
}) {
  const { tr } = useFusionLocale();
  const [filter, setFilter] = useState<FusionAlertFilter>({ days: 7 });
  const [limit, setLimit] = useState(PAGE);
  const [alerts, setAlerts] = useState<FusionAlert[]>();
  const [performance, setPerformance] = useState<FusionPerformance>();
  const [stale, setStale] = useState(true);
  const [error, setError] = useState('');
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    const show = <T,>(set: (value: T) => void) => (value: T) => { if (mine === latest.current) set(value); };
    const parts = await Promise.allSettled([
      fusionAgentApi.alerts(filter, limit).then(show(setAlerts)),
      fusionAgentApi.alertPerformance(filter).then(show(setPerformance)),
    ]);
    if (mine !== latest.current) return;
    const failed = parts.find((part) => part.status === 'rejected');
    setError(failed ? String(failed.reason instanceof Error ? failed.reason.message : failed.reason) : '');
    setStale(false);
  }, [filter, limit]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load, version]);

  const change = (next: Partial<FusionAlertFilter>) => {
    setStale(true);
    setLimit(PAGE);
    setFilter((now) => ({ ...now, ...next }));
  };

  const tradesByAlert = useMemo(() => {
    const map = new Map<string, FusionMt5Trade[]>();
    for (const trade of performance?.trades ?? []) map.set(trade.alertId, [...(map.get(trade.alertId) ?? []), trade]);
    return map;
  }, [performance]);

  const timeframes = status?.alert_timeframes?.length ? status.alert_timeframes : ['5m', '15m'];
  const intervalMin = status?.auto_scan?.intervalMs ? Math.round(status.auto_scan.intervalMs / 60_000) : 3;

  return (
    <div className="fusion-alerts-suite">
      <div className="fap-filters">
        <Segments
          label={tr('perfPeriod')} value={filter.days ?? 0} onPick={(days) => change({ days })}
          options={DAYS.map((d) => ({ value: d.days as number, label: tr(d.label) }))}
        />
        <Segments
          label={tr('perfTimeframe')} value={filter.timeframe ?? ''} onPick={(timeframe) => change({ timeframe })}
          options={[{ value: '', label: tr('perfBoth') }, ...timeframes.map((tf) => ({ value: tf, label: tf }))]}
        />
        <Segments
          label={tr('perfSide')} value={filter.side ?? ''} onPick={(side) => change({ side })}
          options={[{ value: '', label: tr('perfBoth') }, { value: 'BUY', label: 'BUY' }, { value: 'SELL', label: 'SELL' }]}
        />
      </div>

      {error && <p className="fusion-status-msg">{error}</p>}
      {performance
        ? <FusionAlertPerformance data={performance} stale={stale} />
        : !error && <p className="fusion-muted"><Loader2 className="spin" size={14} /> {tr('perfLoading')}</p>}

      <FusionAlertMt5Positions alerts={alerts ?? []} mt5AutoTradeEnabled={mt5AutoTradeEnabled} />

      <div className="fusion-toolbar">
        <button type="button" className="submit-button compact-submit" disabled={!!busy} onClick={onScan}>
          {busy === 'scan' ? <Loader2 className="spin" size={16} /> : <Radar size={16} />}
          {busy === 'scan' ? tr('scanning') : tr('scanNow')}
        </button>
        <button type="button" className="connect-button" disabled={!!busy} onClick={onCleanup}>
          {tr('cleanupDup')}
        </button>
        <button type="button" className="connect-button tone-danger" disabled={!!busy} onClick={onDeleteAll}>
          <Trash2 size={14} />
          {tr('deleteAllAlerts')}
        </button>
      </div>

      {alerts?.length === 0 ? (
        <p className="fusion-muted">{filter.days || filter.timeframe || filter.side ? tr('perfNoneInFilter') : tr('noAlerts')}</p>
      ) : (
        <ul className={`fac-list${stale ? ' is-stale' : ''}`}>
          {alerts?.map((a, i) => (
            <li key={a._id ?? i}>
              <FusionAgentAlertCard alert={a} trades={tradesByAlert.get(a._id ?? '')} />
            </li>
          ))}
        </ul>
      )}
      {alerts && alerts.length >= limit && limit < 500 && (
        <button type="button" className="connect-button fac-more" onClick={() => setLimit((now) => Math.min(500, now + PAGE))}>
          {tr('perfMore')}
        </button>
      )}

      <FusionAgentHelpBox title={tr('whatHereAlerts')}>
        <p>{tr('flowAlerts')}</p>
        {status?.auto_scan && (
          <p className="fusion-auto-scan-line">
            {tr('autoScanLabel')}: {status.auto_scan.enabled ? tr('on') : tr('off')} · ~{intervalMin} min
            {status.alert_timeframes?.length ? <> · {status.alert_timeframes.join(', ')}</> : null}
            {status.auto_scan.lastRunAt && (
              <> · {tr('lastAutoScan')}: {new Date(status.auto_scan.lastRunAt).toLocaleString('en-IN')}</>
            )}
          </p>
        )}
      </FusionAgentHelpBox>
    </div>
  );
}

function Segments<T extends string | number>({ label, value, options, onPick }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onPick: (value: T) => void;
}) {
  return (
    <div className="fusion-segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value} type="button" aria-pressed={option.value === value}
          className={`fusion-segmented-btn${option.value === value ? ' active' : ''}`} onClick={() => onPick(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
