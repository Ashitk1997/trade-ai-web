'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { LoaderCircle, Shield } from 'lucide-react';
import { InfoTip } from './info-tip';
import { PROFIT_PROTECT_PRESETS, type ProfitProtectPresetId } from '@/lib/profit-protect-presets';
import { LossGuardFields } from './loss-guard-fields';
import { ReentrySlBySymbol } from './reentry-sl-by-symbol';
import {
  EMPTY_LOSS_GUARD_FORM,
  EMPTY_PROFIT_PROTECT_FORM,
  formToPayload,
  reentrySlToForm,
  settingsToForm,
  type ProfitProtectForm,
  type ProfitProtectSettings,
} from '@/lib/profit-protect-types';

export type { ProfitProtectSettings } from '@/lib/profit-protect-types';

type SavedRow = { accountId: string; displayName?: string; accountLogin: string; profitProtect: ProfitProtectSettings | null };

export function ProfitProtectPicker({
  accountIds,
  busy,
  statusMessage,
  onApply,
}: {
  /** Accounts the settings are applied to; the form starts from what is saved on the first one. */
  accountIds: string[];
  busy?: boolean;
  statusMessage?: string;
  onApply: (payload: ReturnType<typeof formToPayload>) => void | Promise<void>;
}) {
  const [presetId, setPresetId] = useState<ProfitProtectPresetId>('off');
  const selectedAccountCount = accountIds.length;
  const [form, setFormState] = useState<ProfitProtectForm>({ ...EMPTY_PROFIT_PROTECT_FORM, lossGuard: { ...EMPTY_LOSS_GUARD_FORM } });
  const [loadNote, setLoadNote] = useState('');
  /** Once the user edits, a change of selected accounts no longer replaces the form. */
  const edited = useRef(false);
  const setForm: typeof setFormState = (next) => {
    edited.current = true;
    setFormState(next);
  };

  const accountKey = accountIds.join(',');
  useEffect(() => {
    if (!accountKey || edited.current) return;
    let active = true;
    fetch('/api/brokers/accounts/manual-profit-protect', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('load failed'))))
      .then((payload: { accounts?: SavedRow[] }) => {
        if (!active || edited.current) return;
        const ids = accountKey.split(',');
        const rows = ids.flatMap((id) => payload.accounts?.find((a) => a.accountId === id) ?? []);
        const first = rows[0];
        if (!first) return;
        const saved = first.profitProtect ?? {};
        setFormState({ ...settingsToForm(saved), reEntrySlBySymbol: reentrySlToForm(saved.reEntrySlBySymbol) });
        setPresetId(saved.enabled ? 'custom' : 'off');
        const same = rows.every((r) => JSON.stringify(r.profitProtect ?? {}) === JSON.stringify(saved));
        setLoadNote(
          same
            ? ''
            : `The selected accounts have different saved settings. Showing ${first.displayName || first.accountLogin}; Apply replaces all of them.`,
        );
      })
      .catch(() => {
        if (active) setLoadNote('Saved settings could not be loaded. Apply replaces what is saved.');
      });
    return () => {
      active = false;
    };
  }, [accountKey]);

  const activePreset = useMemo(
    () => PROFIT_PROTECT_PRESETS.find((p) => p.id === presetId) ?? PROFIT_PROTECT_PRESETS[0]!,
    [presetId],
  );

  function selectPreset(id: ProfitProtectPresetId) {
    setPresetId(id);
    const preset = PROFIT_PROTECT_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    // Presets cover the profit side only; keep the loss guard and the per-symbol SL as the user set it.
    setForm((prev) => ({ ...settingsToForm(preset.settings), lossGuard: prev.lossGuard ?? { ...EMPTY_LOSS_GUARD_FORM }, reEntrySlBySymbol: prev.reEntrySlBySymbol }));
  }

  const showCustom = presetId === 'custom' || presetId !== 'off';

  return (
    <div className="manual-trade-profit-protect">
      <div className="panel-heading broker-form-heading" style={{ marginBottom: 8 }}>
        <div>
          <span className="eyebrow">
            <Shield size={12} /> PROFIT PROTECTION <InfoTip k="ppMain" />
          </span>
          <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Choose profile · apply to selected accounts <InfoTip k="ppPreset" /></h3>
        </div>
      </div>
      <p className="manual-trade-target-hint" style={{ marginBottom: 10 }}>
        Same engines as Auto Trade and Telegram. Pick one profile, then apply to the {selectedAccountCount} account
        {selectedAccountCount === 1 ? '' : 's'} selected in the form above (manual / multi-trade legs only).
      </p>
      <div className="profit-protect-preset-grid" role="radiogroup" aria-label="Profit protection preset">
        {PROFIT_PROTECT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={presetId === preset.id}
            className={`profit-protect-preset-card${presetId === preset.id ? ' is-active' : ''}`}
            onClick={() => selectPreset(preset.id)}
          >
            <strong>{preset.title}</strong>
            <span>{preset.hint}</span>
          </button>
        ))}
      </div>
      {showCustom && presetId === 'custom' ? (
        <div className="profit-protect-custom-grid">
          <label>
            <span className="field-label-row">Peak lock % (book)<InfoTip k="ppPeakLock" /></span>
            <input value={form.bookPct} onChange={(e) => setForm((f) => ({ ...f, bookPct: e.target.value }))} inputMode="numeric" />
          </label>
          <label>
            <span className="field-label-row">Book retrace % (override)<InfoTip k="ppBookRetrace" /></span>
            <input
              value={form.bookRetracePct}
              onChange={(e) => setForm((f) => ({ ...f, bookRetracePct: e.target.value }))}
              placeholder="Auto"
              inputMode="numeric"
            />
          </label>
          <label>
            <span className="field-label-row">Partial close %<InfoTip k="ppBookVolume" /></span>
            <input
              value={form.bookVolumePct}
              onChange={(e) => setForm((f) => ({ ...f, bookVolumePct: e.target.value }))}
              inputMode="numeric"
            />
          </label>
          <label>
            <span className="field-label-row">Full exit retrace %<InfoTip k="ppFullRetrace" /></span>
            <input
              value={form.fullCloseRetracePct}
              onChange={(e) => setForm((f) => ({ ...f, fullCloseRetracePct: e.target.value }))}
              inputMode="numeric"
            />
          </label>
          <label>
            <span className="field-label-row">Min peak mode<InfoTip k="ppMinPeak" /></span>
            <select
              value={form.minPeakMode}
              onChange={(e) =>
                setForm((f) => ({ ...f, minPeakMode: e.target.value === 'RISK_PCT' ? 'RISK_PCT' : 'POINTS' }))
              }
            >
              <option value="POINTS">Fixed points</option>
              <option value="RISK_PCT">% of SL risk (1R)</option>
            </select>
          </label>
          <label>
            {form.minPeakMode === 'RISK_PCT' ? 'Min risk %' : 'Min peak points'}
            <input
              value={form.minPeakMode === 'RISK_PCT' ? form.minRiskPct : form.minPeakPoints}
              onChange={(e) =>
                setForm((f) =>
                  f.minPeakMode === 'RISK_PCT'
                    ? { ...f, minRiskPct: e.target.value }
                    : { ...f, minPeakPoints: e.target.value },
                )
              }
              inputMode="decimal"
            />
          </label>
          <label className="profit-protect-check">
            <input
              type="checkbox"
              checked={form.reEntryEnabled}
              onChange={(e) => setForm((f) => ({ ...f, reEntryEnabled: e.target.checked }))}
            />
            Re-entry after book <InfoTip k="ppReentry" />
          </label>
          <label className="profit-protect-check">
            <input
              type="checkbox"
              checked={form.untilTpOnly}
              onChange={(e) => setForm((f) => ({ ...f, untilTpOnly: e.target.checked }))}
            />
            Until TP only <InfoTip k="ppUntilTp" />
          </label>
          <label className="profit-protect-check">
            <input
              type="checkbox"
              checked={form.targetLadderEnabled}
              onChange={(e) => setForm((f) => ({ ...f, targetLadderEnabled: e.target.checked }))}
            />
            TP1 / TP2 ladder <InfoTip k="ppLadder" />
          </label>
        </div>
      ) : null}
      {showCustom && presetId !== 'custom' ? (
        <p className="manual-trade-target-hint">
          Active: <strong>{activePreset.title}</strong> — {activePreset.hint}
        </p>
      ) : null}
      <LossGuardFields
        value={form.lossGuard ?? EMPTY_LOSS_GUARD_FORM}
        onChange={(lossGuard) => setForm((f) => ({ ...f, lossGuard }))}
        disabled={busy}
      />
      {form.enabled || form.lossGuard?.enabled ? (
        <ReentrySlBySymbol
          rows={form.reEntrySlBySymbol ?? []}
          onChange={(reEntrySlBySymbol) => setForm((f) => ({ ...f, reEntrySlBySymbol }))}
          disabled={busy}
        />
      ) : null}
      {loadNote ? <p className="manual-trade-target-hint" role="status">{loadNote}</p> : null}
      {statusMessage ? <p className="trade-success">{statusMessage}</p> : null}
      <button
        type="button"
        className="connect-button active-connect"
        disabled={busy || selectedAccountCount === 0}
        onClick={() => void onApply(formToPayload(form))}
      >
        {busy ? <LoaderCircle size={14} className="spin" /> : null}
        Apply to {selectedAccountCount} selected account{selectedAccountCount === 1 ? '' : 's'}
      </button>
    </div>
  );
}