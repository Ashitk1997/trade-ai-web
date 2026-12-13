'use client';

import { useEffect, useState } from 'react';
import type { ThemeMode, ThemePreset } from '@/lib/app-theme';
import type { SessionUser } from '@/lib/session';
import { useAppTheme } from '@/components/theme-provider';
import { MySymbolsSettings } from '@/components/my-symbols-settings';

const SIDEBAR_KEY = 'tradeai-sidebar-open';
const CHART_MODE_KEY = 'tradeai-chart-params-mode';

const modes: { id: ThemeMode; label: string }[] = [
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
  { id: 'system', label: 'System' },
];

const presets: { id: ThemePreset; label: string; swatch: string }[] = [
  { id: 'evergreen', label: 'Evergreen', swatch: '#78d7ae' },
  { id: 'ocean', label: 'Ocean', swatch: '#70c8d8' },
  { id: 'graphite', label: 'Graphite', swatch: '#d3bd85' },
];

export function SettingsPanel({ user }: { user: SessionUser }) {
  const { mode, preset, appearance, customAccent, setMode, setPreset, setCustomAccent } = useAppTheme();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [denseCharts, setDenseCharts] = useState(false);
  const [saved, setSaved] = useState(false);
  const [accentDraft, setAccentDraft] = useState(customAccent ?? '');

  useEffect(() => {
    setAccentDraft(customAccent ?? '');
  }, [customAccent]);

  useEffect(() => {
    try {
      setSidebarOpen(window.localStorage.getItem(SIDEBAR_KEY) !== '0');
      setDenseCharts(window.localStorage.getItem(CHART_MODE_KEY) === 'expert');
    } catch {
      /* ignore */
    }
  }, []);

  function persist() {
    try {
      window.localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? '1' : '0');
      window.localStorage.setItem(CHART_MODE_KEY, denseCharts ? 'expert' : 'guided');
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="settings-layout">
      <section className="section-panel">
        <span className="eyebrow">PROFILE</span>
        <h2>Workspace identity</h2>
        <dl className="settings-dl">
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>
              {user.role === 'super_admin'
                ? 'Super administrator'
                : user.role === 'admin'
                  ? 'Administrator'
                  : 'Trader'}
            </dd>
          </div>
        </dl>
      </section>
      <MySymbolsSettings />
      <section className="section-panel">
        <span className="eyebrow">APPEARANCE</span>
        <h2>Theme</h2>
        <p className="settings-help">Active appearance: {appearance}. Same presets sync with the mobile app.</p>
        <div className="settings-theme-modes" role="radiogroup" aria-label="Color mode">
          {modes.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`settings-chip${mode === item.id ? ' settings-chip--active' : ''}`}
              onClick={() => setMode(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="settings-theme-presets">
          {presets.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`settings-preset-row${preset === item.id ? ' settings-preset-row--active' : ''}`}
              onClick={() => setPreset(item.id)}
            >
              <span className="settings-preset-swatch" style={{ background: item.swatch }} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
        <label className="settings-field">
          <span>Custom accent (#hex)</span>
          <input
            type="text"
            value={accentDraft}
            onChange={(e) => setAccentDraft(e.target.value)}
            placeholder="#78d7ae"
            spellCheck={false}
          />
        </label>
        <button
          type="button"
          className="submit-button compact-submit"
          onClick={() => setCustomAccent(/^#[0-9A-Fa-f]{6}$/.test(accentDraft.trim()) ? accentDraft.trim() : null)}
        >
          Apply accent
        </button>
      </section>
      <section className="section-panel">
        <span className="eyebrow">INTERFACE</span>
        <h2>Display preferences</h2>
        <label className="settings-toggle">
          <input type="checkbox" checked={sidebarOpen} onChange={(e) => setSidebarOpen(e.target.checked)} />
          Show sidebar on desktop by default
        </label>
        <label className="settings-toggle">
          <input type="checkbox" checked={denseCharts} onChange={(e) => setDenseCharts(e.target.checked)} />
          Expert chart parameter mode
        </label>
        <button type="button" className="submit-button compact-submit" onClick={persist}>
          Save preferences
        </button>
        {saved && <p className="settings-saved">Saved locally on this device.</p>}
      </section>
    </div>
  );
}