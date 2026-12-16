'use client';

import { useCallback, useEffect, useState } from 'react';
import { FileText, LoaderCircle, Pencil, Plus, Save, ScanText, Trash2, X } from 'lucide-react';
import { tgFetchJson } from '@/lib/telegram-group-signals-fetch';
import { GroupMultiSelect } from './group-multi-select';
import { SymbolInput } from './symbol-input';

type LineRole = 'entry' | 'sl' | 'tp' | 'symbol' | 'side' | 'ignore';

type ParsedSignal = {
  symbol: string;
  direction: 'BUY' | 'SELL';
  entry: { type: 'FIXED' | 'ZONE' | 'MARKET'; price: number | null; low: number | null; high: number | null };
  stopLoss: number | null;
  targets: Array<{ target: number; price: number }>;
};
type ParseResult = { ok: true; signal: ParsedSignal } | { ok: false; reason: string };

type LineReport = { text: string; role: LineRole; label: string[]; foundInMessage: boolean; note?: string };

type Preview = {
  lines: LineReport[];
  warnings: string[];
  sampleResult: ParseResult;
  testResult?: ParseResult;
};

type Template = {
  id: string;
  name: string;
  enabled: boolean;
  groupIds: string[];
  defaultSymbol: string;
  sampleMessage: string;
  selectedText: string;
  lineRoles: Array<LineRole | null>;
};

type Draft = {
  id?: string;
  name: string;
  enabled: boolean;
  groupIds: string[];
  defaultSymbol: string;
  sampleMessage: string;
  selectedText: string;
  roles: Array<LineRole | null>;
  testMessage: string;
};

const EMPTY_DRAFT: Draft = {
  name: '',
  enabled: true,
  groupIds: [],
  defaultSymbol: '',
  sampleMessage: '',
  selectedText: '',
  roles: [],
  testMessage: '',
};

const ROLE_LABELS: Record<LineRole, string> = {
  entry: 'Entry (BUY/SELL + price)',
  sl: 'Stop loss',
  tp: 'Take profit',
  symbol: 'Symbol',
  side: 'BUY / SELL only',
  ignore: 'Ignore',
};

function apiMessage(payload: unknown, fallback: string): string {
  const m = (payload as { message?: string | string[] } | null)?.message;
  if (Array.isArray(m)) return m.join(' ');
  return typeof m === 'string' && m.trim() ? m : fallback;
}

function ResultCard({ title, result }: { title: string; result?: ParseResult }) {
  if (!result) return null;
  if (!result.ok) {
    return (
      <div className="tg-pt-result bad">
        <span className="tg-pt-result-title">{title}</span>
        <span className="tg-pt-result-reason">Not read: {result.reason}</span>
      </div>
    );
  }
  const s = result.signal;
  const entry =
    s.entry.type === 'ZONE'
      ? `${s.entry.low} – ${s.entry.high}`
      : s.entry.price !== null
        ? String(s.entry.price)
        : 'Market';
  return (
    <div className="tg-pt-result ok">
      <span className="tg-pt-result-title">{title}</span>
      <div className="tg-pt-tiles">
        <span className="tg-pt-tile">
          <small>Symbol</small>
          <b>{s.symbol}</b>
        </span>
        <span className="tg-pt-tile">
          <small>Side</small>
          <b className={s.direction === 'BUY' ? 'tg-pt-buy' : 'tg-pt-sell'}>{s.direction}</b>
        </span>
        <span className="tg-pt-tile">
          <small>{s.entry.type === 'ZONE' ? 'Entry zone' : 'Entry'}</small>
          <b>{entry}</b>
        </span>
        <span className="tg-pt-tile">
          <small>Stop loss</small>
          <b>{s.stopLoss ?? '—'}</b>
        </span>
        {s.targets.map((t) => (
          <span key={t.target} className="tg-pt-tile">
            <small>TP{t.target}</small>
            <b>{t.price}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

export function TelegramParserTemplates({
  groups,
}: {
  groups: Array<{ chatId: string; title: string; enabled: boolean }>;
}) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = useCallback(async () => {
    const { ok, payload } = await tgFetchJson('parser-templates');
    if (ok && Array.isArray(payload)) setTemplates(payload as Template[]);
    else if (!ok) setError(apiMessage(payload, 'Could not load parser templates.'));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groupTitle = (id: string) => groups.find((g) => g.chatId === id)?.title ?? id;

  async function runPreview(next: Draft, opts?: { withTest?: boolean }) {
    if (!next.sampleMessage.trim() || !next.selectedText.trim()) {
      setError('Paste the full message (box 1) and the lines to take (box 2).');
      return;
    }
    setBusy('preview');
    setError('');
    const { ok, payload } = await tgFetchJson('parser-templates/preview', {
      method: 'POST',
      body: JSON.stringify({
        sampleMessage: next.sampleMessage,
        selectedText: next.selectedText,
        roles: next.roles,
        defaultSymbol: next.defaultSymbol.trim() || undefined,
        ...(opts?.withTest && next.testMessage.trim() ? { testMessage: next.testMessage } : {}),
      }),
    });
    setBusy('');
    if (!ok) {
      setError(apiMessage(payload, 'Could not read the message.'));
      return;
    }
    setPreview(payload as Preview);
  }

  function edit(patch: Partial<Draft>) {
    setDraft((d) => (d ? { ...d, ...patch } : d));
  }

  function startNew() {
    setDraft({ ...EMPTY_DRAFT });
    setPreview(null);
    setError('');
    setInfo('');
  }

  function startEdit(t: Template) {
    const d: Draft = {
      id: t.id,
      name: t.name,
      enabled: t.enabled,
      groupIds: t.groupIds,
      defaultSymbol: t.defaultSymbol,
      sampleMessage: t.sampleMessage,
      selectedText: t.selectedText,
      roles: t.lineRoles ?? [],
      testMessage: '',
    };
    setDraft(d);
    setPreview(null);
    setError('');
    setInfo('');
    void runPreview(d);
  }

  function setRole(index: number, role: LineRole) {
    if (!draft || !preview) return;
    const roles = preview.lines.map((_, i) => (i === index ? role : (draft.roles[i] ?? null)));
    const next = { ...draft, roles };
    setDraft(next);
    void runPreview(next, { withTest: true });
  }

  async function save() {
    if (!draft) return;
    if (!draft.name.trim()) {
      setError('Give the template a name.');
      return;
    }
    setBusy('save');
    setError('');
    const body = {
      name: draft.name.trim(),
      enabled: draft.enabled,
      groupIds: draft.groupIds,
      defaultSymbol: draft.defaultSymbol.trim(),
      sampleMessage: draft.sampleMessage,
      selectedText: draft.selectedText,
      roles: draft.roles,
    };
    const { ok, payload } = await tgFetchJson(draft.id ? `parser-templates/${draft.id}` : 'parser-templates', {
      method: draft.id ? 'PATCH' : 'POST',
      body: JSON.stringify(body),
    });
    setBusy('');
    if (!ok) {
      setError(apiMessage(payload, 'Could not save the template.'));
      return;
    }
    setInfo(`Template "${body.name}" saved.`);
    setDraft(null);
    setPreview(null);
    await load();
  }

  async function toggle(t: Template) {
    setBusy(`toggle:${t.id}`);
    const { ok, payload } = await tgFetchJson(`parser-templates/${t.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: !t.enabled }),
    });
    setBusy('');
    if (!ok) setError(apiMessage(payload, 'Could not update the template.'));
    await load();
  }

  async function remove(t: Template) {
    if (!window.confirm(`Delete template "${t.name}"?`)) return;
    setBusy(`delete:${t.id}`);
    const { ok, payload } = await tgFetchJson(`parser-templates/${t.id}`, { method: 'DELETE' });
    setBusy('');
    if (!ok) setError(apiMessage(payload, 'Could not delete the template.'));
    await load();
  }

  const editing = Boolean(draft);
  const canSave = Boolean(draft?.name.trim()) && Boolean(preview?.sampleResult.ok);

  return (
    <section className="section-panel tg-card tg-pt-card">
      <div className="tg-card-head tg-pt-head">
        <div className="tg-pt-head-text">
          <h3 className="tg-card-title">
            <FileText size={14} /> Message parser templates
          </h3>
          <p className="tg-pt-sub">
            Teach a group&apos;s message format once; its signals are then read automatically. OFF = no auto-trade for that
            format: in a group with an OFF template, only messages read by an ON template are traded. Open trades are not affected.
          </p>
        </div>
        {!editing ? (
          <button type="button" className="lab-primary-btn" disabled={!!busy} onClick={startNew}>
            <Plus size={14} /> New template
          </button>
        ) : null}
      </div>

      {error ? <p className="tg-pt-alert error" role="alert">{error}</p> : null}
      {info ? <p className="tg-pt-alert ok" role="status">{info}</p> : null}

      {!draft ? (
        templates.length === 0 ? (
          <div className="tg-pt-empty">
            <FileText size={22} />
            <strong>No templates yet</strong>
            <span>
              Paste one message from a group and pick the entry, SL and TP lines. Messages no template can read use
              the built-in parser.
            </span>
          </div>
        ) : (
          <ul className="tg-pt-list">
            {templates.map((t) => (
              <li key={t.id} className={t.enabled ? 'tg-pt-item' : 'tg-pt-item off'}>
                <div className="tg-pt-item-main">
                  <span className="tg-pt-item-name">{t.name}</span>
                  <span className="tg-pt-item-meta">
                    <span className="tg-pt-pill">
                      {t.groupIds.length === 0
                        ? 'All groups'
                        : t.groupIds.length === 1
                          ? groupTitle(t.groupIds[0]!)
                          : `${t.groupIds.length} groups`}
                    </span>
                    {t.defaultSymbol ? <span className="tg-pt-pill">Default {t.defaultSymbol}</span> : null}
                  </span>
                </div>
                <div className="tg-pt-item-actions">
                  <label className="tg-pt-switch" title={t.enabled ? 'Turn off: stops auto-trade for this format' : 'Turn on: allows auto-trade for this format'}>
                    <span className={t.enabled ? 'tg-pt-state on' : 'tg-pt-state'}>{t.enabled ? 'ON' : 'OFF'}</span>
                    <span className="switch">
                      <input
                        type="checkbox"
                        aria-label={`Template ${t.name} on/off`}
                        checked={t.enabled}
                        disabled={!!busy}
                        onChange={() => void toggle(t)}
                      />
                      <span className="switch-slider" />
                    </span>
                  </label>
                  <button
                    type="button"
                    className="tg-pt-icon-btn"
                    aria-label={`Edit ${t.name}`}
                    title="Edit"
                    disabled={!!busy}
                    onClick={() => startEdit(t)}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="tg-pt-icon-btn danger"
                    aria-label={`Delete ${t.name}`}
                    title="Delete"
                    disabled={!!busy}
                    onClick={() => void remove(t)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="tg-pt-editor">
          <div className="tg-pt-editor-bar">
            <strong>{draft.id ? `Edit template` : 'New template'}</strong>
            <button
              type="button"
              className="tg-pt-icon-btn"
              aria-label="Close editor"
              title="Cancel"
              disabled={!!busy}
              onClick={() => {
                setDraft(null);
                setPreview(null);
              }}
            >
              <X size={15} />
            </button>
          </div>

          <div className="tg-pt-step">
            <div className="tg-pt-step-title">
              <span className="tg-pt-step-no">1</span> Details
            </div>
            <div className="tg-pt-fields">
              <label className="tg-pt-field">
                <span>Template name</span>
                <input
                  value={draft.name}
                  maxLength={80}
                  placeholder="e.g. VIP gold format"
                  onChange={(e) => edit({ name: e.target.value })}
                />
              </label>
              <label className="tg-pt-field">
                <span>Symbol if the message has none</span>
                <SymbolInput
                  value={draft.defaultSymbol}
                  maxLength={20}
                  placeholder="e.g. XAUUSD"
                  onValueChange={(v) => edit({ defaultSymbol: v.toUpperCase() })}
                />
              </label>
              <label className="tg-pt-field tg-pt-field-switch">
                <span>Status</span>
                <span className="tg-pt-switch">
                  <span className="switch">
                    <input
                      type="checkbox"
                      aria-label="Template on/off"
                      checked={draft.enabled}
                      onChange={(e) => edit({ enabled: e.target.checked })}
                    />
                    <span className="switch-slider" />
                  </span>
                  <span className={draft.enabled ? 'tg-pt-state on' : 'tg-pt-state'}>{draft.enabled ? 'ON' : 'OFF'}</span>
                </span>
              </label>
            </div>
            <div className="tg-pt-field">
              <span>Groups · none selected = all groups</span>
              <GroupMultiSelect
                options={groups}
                value={draft.groupIds}
                onChange={(groupIds) => edit({ groupIds })}
                disabled={!!busy}
              />
            </div>
          </div>

          <div className="tg-pt-step">
            <div className="tg-pt-step-title">
              <span className="tg-pt-step-no">2</span> Teach the format
            </div>
            <div className="tg-pt-boxes">
              <label className="tg-pt-field">
                <span>Full message, as received</span>
                <textarea
                  className="tg-pt-textarea"
                  rows={12}
                  value={draft.sampleMessage}
                  maxLength={6000}
                  placeholder="Paste the whole Telegram message here"
                  onChange={(e) => edit({ sampleMessage: e.target.value })}
                />
              </label>
              <label className="tg-pt-field">
                <span>Only the lines to take</span>
                <textarea
                  className="tg-pt-textarea"
                  rows={12}
                  value={draft.selectedText}
                  maxLength={3000}
                  placeholder={'BUY  47787.00\nStop Loss  47685.00\nTP1  47889.00\nTP2  47991.00'}
                  onChange={(e) => edit({ selectedText: e.target.value, roles: [] })}
                />
              </label>
            </div>
            <div className="tg-pt-row-end">
              <button
                type="button"
                className="lab-primary-btn"
                disabled={!!busy || !draft.sampleMessage.trim() || !draft.selectedText.trim()}
                onClick={() => void runPreview(draft, { withTest: true })}
              >
                {busy === 'preview' ? <LoaderCircle size={14} className="spin" /> : <ScanText size={14} />} Detect
              </button>
            </div>
          </div>

          {preview ? (
            <div className="tg-pt-step">
              <div className="tg-pt-step-title">
                <span className="tg-pt-step-no">3</span> Check what was read
              </div>
              <div className="tg-pt-lines">
                {preview.lines.map((line, i) => (
                  <div key={`${i}-${line.text}`} className="tg-pt-line">
                    <div className="tg-pt-line-text">
                      <code>{line.text}</code>
                      {line.note ? <small className="tg-pt-note">{line.note}</small> : null}
                    </div>
                    <select
                      className={`tg-pt-role role-${line.role}`}
                      value={line.role}
                      disabled={!!busy}
                      aria-label={`Read "${line.text}" as`}
                      onChange={(e) => setRole(i, e.target.value as LineRole)}
                    >
                      {(Object.keys(ROLE_LABELS) as LineRole[]).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              {preview.warnings.length ? (
                <ul className="tg-pt-warnings">
                  {preview.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : null}
              <ResultCard title="Sample message reads as" result={preview.sampleResult} />
            </div>
          ) : null}

          <details className="tg-pt-step tg-pt-test">
            <summary className="tg-pt-step-title">
              <span className="tg-pt-step-no">{preview ? 4 : 3}</span> Test another message (optional)
            </summary>
            <textarea
              className="tg-pt-textarea"
              rows={7}
              value={draft.testMessage}
              maxLength={6000}
              placeholder="Paste another message from the same group"
              onChange={(e) => edit({ testMessage: e.target.value })}
            />
            <div className="tg-pt-row-end">
              <button
                type="button"
                className="lab-secondary-btn"
                disabled={!!busy || !draft.testMessage.trim() || !draft.sampleMessage.trim() || !draft.selectedText.trim()}
                onClick={() => void runPreview(draft, { withTest: true })}
              >
                Test
              </button>
            </div>
            <ResultCard title="Test message reads as" result={preview?.testResult} />
          </details>

          <div className="tg-pt-footer">
            <small className="fusion-muted">
              {!draft.name.trim()
                ? 'Give the template a name.'
                : !preview
                  ? 'Press Detect to check the sample.'
                  : !preview.sampleResult.ok
                    ? 'The sample must read correctly before saving.'
                    : 'Ready to save.'}
            </small>
            <span className="tg-pt-footer-btns">
              <button
                type="button"
                className="lab-secondary-btn"
                disabled={!!busy}
                onClick={() => {
                  setDraft(null);
                  setPreview(null);
                }}
              >
                Cancel
              </button>
              <button type="button" className="lab-primary-btn" disabled={!!busy || !canSave} onClick={() => void save()}>
                {busy === 'save' ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />} Save template
              </button>
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
