'use client';

import { useEffect, useState } from 'react';
import type { SessionUser } from '@/lib/session';

const SIDEBAR_KEY = 'tradeai-sidebar-open';
const CHART_MODE_KEY = 'tradeai-chart-params-mode';

export function SettingsPanel({ user }: { user: SessionUser }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [denseCharts, setDenseCharts] = useState(false);
  const [saved, setSaved] = useState(false);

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