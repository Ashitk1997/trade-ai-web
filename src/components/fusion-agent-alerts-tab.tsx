'use client';

import { Loader2, Radar, Trash2 } from 'lucide-react';
import type { FusionAlert, FusionStatus } from '@/lib/fusion-agent-fetch';
import { FusionAgentHelpBox } from './fusion-agent-help-box';
import { FusionAgentAlertCard } from './fusion-agent-alert-card';
import { FusionAlertMt5Positions } from './fusion-alert-mt5-positions';
import { useFusionLocale } from './fusion-agent-locale';

export function FusionAgentAlertsTab({
  alerts,
  status,
  busy,
  onScan,
  onCleanup,
  onDeleteAll,
  mt5AutoTradeEnabled,
}: {
  alerts: FusionAlert[];
  status: FusionStatus | null;
  mt5AutoTradeEnabled?: boolean;
  busy: string;
  onScan: () => void;
  onCleanup: () => void;
  onDeleteAll: () => void;
}) {
  const { tr } = useFusionLocale();
  const intervalMin = status?.auto_scan?.intervalMs
    ? Math.round(status.auto_scan.intervalMs / 60_000)
    : 3;

  return (
    <div className="fusion-alerts-suite">
      <FusionAgentHelpBox title={tr('whatHereAlerts')}>
        <p>{tr('flowAlerts')}</p>
        {status?.auto_scan && (
          <p className="fusion-auto-scan-line">
            {tr('autoScanLabel')}: {status.auto_scan.enabled ? tr('on') : tr('off')} · ~{intervalMin} min
            {status.alert_timeframes?.length ? (
              <>
                {' '}
                · {status.alert_timeframes.join(', ')}
              </>
            ) : null}
            {status.auto_scan.lastRunAt && (
              <>
                {' '}
                · {tr('lastAutoScan')}: {new Date(status.auto_scan.lastRunAt).toLocaleString('en-IN')}
              </>
            )}
          </p>
        )}
      </FusionAgentHelpBox>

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

      <FusionAlertMt5Positions alerts={alerts} mt5AutoTradeEnabled={mt5AutoTradeEnabled} />

      {alerts.length === 0 ? (
        <p className="fusion-muted">{tr('noAlerts')}</p>
      ) : (
        <ul className="fusion-alerts-list">
          {alerts.map((a, i) => (
            <li key={a._id ?? i}>
              <FusionAgentAlertCard alert={a} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}