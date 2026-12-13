'use client';

import { InfoTip } from './info-tip';
import { PROFIT_PROTECT_PRESETS, type ProfitProtectPresetId } from '@/lib/profit-protect-presets';
import { settingsToForm, type ProfitProtectForm } from '@/lib/profit-protect-types';

export function ProfitProtectionConfigPanel({
  presetId,
  onSelectPreset,
  customForm,
  onCustomFormChange,
  headerNote,
  syncFromAutoTrade,
  footer,
  disabled,
}: {
  presetId: ProfitProtectPresetId;
  onSelectPreset: (id: ProfitProtectPresetId, form: ProfitProtectForm) => void;
  customForm: ProfitProtectForm;
  onCustomFormChange: (form: ProfitProtectForm) => void;
  headerNote?: string;
  syncFromAutoTrade?: () => void;
  footer?: React.ReactNode;
  disabled?: boolean;
}) {
  function selectPreset(id: ProfitProtectPresetId) {
    const preset = PROFIT_PROTECT_PRESETS.find((row) => row.id === id);
    const form = preset ? settingsToForm(preset.settings) : settingsToForm({ enabled: false });
    onSelectPreset(id, form);
  }

  return (
    <div>
      {headerNote ? <p className="bt-note" style={{ marginTop: 0 }}>{headerNote}</p> : null}
      {syncFromAutoTrade ? (
        <div className="bt-download" style={{ marginBottom: '0.75rem' }}>
          <button type="button" className="secondary" disabled={disabled} onClick={() => syncFromAutoTrade()}>
            Sync from Auto Trade
          </button>
        </div>
      ) : null}
      <div className="field-label-row pp-preset-label">
        Profile <InfoTip k="ppPreset" />
      </div>
      <div className="profit-protect-preset-grid" role="radiogroup" aria-label="Profit protection preset">
        {PROFIT_PROTECT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={presetId === preset.id}
            disabled={disabled}
            className={`profit-protect-preset-card${presetId === preset.id ? ' is-active' : ''}`}
            onClick={() => selectPreset(preset.id)}
          >
            <strong>{preset.title}</strong>
            <span>{preset.hint}</span>
          </button>
        ))}
      </div>
      {presetId === 'custom' ? (
        <div className="profit-protect-custom-grid" style={{ marginTop: '0.75rem' }}>
          <label>
            <span className="field-label-row">Peak lock % (book)<InfoTip k="ppPeakLock" /></span>
            <input
              value={customForm.bookPct}
              disabled={disabled}
              onChange={(e) => onCustomFormChange({ ...customForm, bookPct: e.target.value })}
              inputMode="numeric"
            />
          </label>
          <label>
            <span className="field-label-row">Book retrace % (override)<InfoTip k="ppBookRetrace" /></span>
            <input
              value={customForm.bookRetracePct}
              disabled={disabled}
              onChange={(e) => onCustomFormChange({ ...customForm, bookRetracePct: e.target.value })}
              placeholder="Auto from peak lock"
              inputMode="numeric"
            />
          </label>
          <label>
            <span className="field-label-row">Partial close %<InfoTip k="ppBookVolume" /></span>
            <input
              value={customForm.bookVolumePct}
              disabled={disabled}
              onChange={(e) => onCustomFormChange({ ...customForm, bookVolumePct: e.target.value })}
              inputMode="numeric"
            />
          </label>
          <label>
            <span className="field-label-row">Full exit retrace %<InfoTip k="ppFullRetrace" /></span>
            <input
              value={customForm.fullCloseRetracePct}
              disabled={disabled}
              onChange={(e) => onCustomFormChange({ ...customForm, fullCloseRetracePct: e.target.value })}
              inputMode="numeric"
            />
          </label>
          <label>
            <span className="field-label-row">Min peak mode<InfoTip k="ppMinPeak" /></span>
            <select
              value={customForm.minPeakMode}
              disabled={disabled}
              onChange={(e) => onCustomFormChange({
                ...customForm,
                minPeakMode: e.target.value === 'RISK_PCT' ? 'RISK_PCT' : 'POINTS',
              })}
            >
              <option value="POINTS">Fixed points</option>
              <option value="RISK_PCT">% of SL risk (1R)</option>
            </select>
          </label>
          <label>
            {customForm.minPeakMode === 'RISK_PCT' ? 'Min risk %' : 'Min peak points'}
            <input
              value={customForm.minPeakMode === 'RISK_PCT' ? customForm.minRiskPct : customForm.minPeakPoints}
              disabled={disabled}
              onChange={(e) => onCustomFormChange(
                customForm.minPeakMode === 'RISK_PCT'
                  ? { ...customForm, minRiskPct: e.target.value }
                  : { ...customForm, minPeakPoints: e.target.value },
              )}
              inputMode="decimal"
            />
          </label>
          <label className="profit-protect-check">
            <input
              type="checkbox"
              checked={customForm.reEntryEnabled}
              disabled={disabled}
              onChange={(e) => onCustomFormChange({ ...customForm, reEntryEnabled: e.target.checked })}
            />
            Re-entry after book <InfoTip k="ppReentry" />
          </label>
          {customForm.reEntryEnabled ? (
            <>
              <label>
                <span className="field-label-row">Re-entry SL (pts)<InfoTip k="ppReentrySl" /></span>
                <input
                  value={customForm.reEntrySlPoints}
                  disabled={disabled}
                  onChange={(e) => onCustomFormChange({ ...customForm, reEntrySlPoints: e.target.value })}
                  inputMode="decimal"
                />
              </label>
              <label>
                <span className="field-label-row">Max cycles (0 = unlimited)<InfoTip k="ppMaxCycles" /></span>
                <input
                  value={customForm.maxCycles}
                  disabled={disabled}
                  onChange={(e) => onCustomFormChange({ ...customForm, maxCycles: e.target.value })}
                  inputMode="numeric"
                />
              </label>
            </>
          ) : null}
        </div>
      ) : presetId !== 'off' ? (
        <p className="bt-note">
          Active: <strong>{PROFIT_PROTECT_PRESETS.find((p) => p.id === presetId)?.title}</strong>
        </p>
      ) : null}
      {footer}
    </div>
  );
}