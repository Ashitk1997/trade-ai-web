'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, FileSpreadsheet, GraduationCap, Loader2, Sparkles, Trash2 } from 'lucide-react';
import {
  fusionAgentApi,
  type FusionJournalEntry,
  type FusionJournalStudy,
  type FusionLearnedStrategy,
} from '@/lib/fusion-agent-fetch';
import { formatFusionPrice, fusionSymbolEmoji } from '@/lib/fusion-agent-format';
import { FusionAgentStudyPanel } from './fusion-agent-study-panel';
import { useFusionLocale } from './fusion-agent-locale';

export function FusionAgentJournalTab({ onMessage }: { onMessage: (m: string) => void }) {
  const { tr } = useFusionLocale();
  const [journal, setJournal] = useState<FusionJournalEntry[]>([]);
  const [learned, setLearned] = useState<FusionLearnedStrategy[]>([]);
  const [csv, setCsv] = useState('');
  const [showCsv, setShowCsv] = useState(false);
  const [study, setStudy] = useState<FusionJournalStudy | null>(null);
  const [studyBusy, setStudyBusy] = useState(false);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    const [j, l] = await Promise.all([fusionAgentApi.journal(), fusionAgentApi.learned()]);
    setJournal(j);
    setLearned(l);
  }, []);

  useEffect(() => {
    void load().catch((e) => onMessage(String(e)));
  }, [load, onMessage]);

  const wrap = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
      await load();
    } catch (e) {
      onMessage(String(e));
    } finally {
      setBusy('');
    }
  };

  const runStudy = async (j: FusionJournalEntry, force = false) => {
    const key = force ? `reStudy-${j._id}` : `study-${j._id}`;
    setBusy(key);
    setStudyBusy(true);
    try {
      if (!force) setStudy(null);
      const r = await fusionAgentApi.analyzeJournal(j._id, force);
      setStudy(r);
      onMessage(r.meta?.cached ? 'Saved study (no Gemini wait)' : r.meta?.message_en || 'Study complete');
      const l = await fusionAgentApi.learned();
      setLearned(l);
      await load();
    } catch (e) {
      onMessage(String(e));
    } finally {
      setBusy('');
      setStudyBusy(false);
    }
  };

  return (
    <div className="fusion-journal-suite">
      <p className="fusion-impact-legend-oneline section-panel">
        <span className="fusion-impact-legend-label">{tr('tabJournal')}</span>
        {tr('journalHintOneline')}
      </p>

      <div className="fusion-journal-import-bar section-panel">
        <label className="fusion-file-label compact">
          {busy === 'excel' ? <Loader2 className="spin" size={16} /> : <FileSpreadsheet size={16} />}
          {busy === 'excel' ? tr('uploading') : tr('uploadExcel')}
          <input
            type="file"
            accept=".xlsx,.xls"
            disabled={!!busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              void wrap('excel', async () => {
                const r = await fusionAgentApi.importExcel(file);
                onMessage(`Imported ${r.imported} row(s)`);
              });
              e.target.value = '';
            }}
          />
        </label>
        <button
          type="button"
          className="fusion-cal-chip"
          onClick={() => setShowCsv((v) => !v)}
        >
          {tr('orCsv')}
        </button>
        <button
          type="button"
          className="submit-button compact-submit"
          disabled={!!busy || !csv.trim()}
          onClick={() =>
            void wrap('csv', async () => {
              const r = await fusionAgentApi.importCsv(csv);
              onMessage(`Imported ${r.imported}, skipped ${r.skipped ?? 0}`);
              setCsv('');
              setShowCsv(false);
            })
          }
        >
          {tr('csvImport')}
        </button>
        <button
          type="button"
          className="fusion-cal-chip"
          disabled={!!busy}
          onClick={() =>
            void wrap('dup', async () => {
              const r = await fusionAgentApi.cleanupJournal();
              onMessage(`Removed ${r.removed} duplicate(s)`);
            })
          }
        >
          <Trash2 size={12} />
          {tr('cleanupJournalDup')}
        </button>
      </div>
      {showCsv && (
        <textarea
          className="fusion-csv-input fusion-csv-input-compact"
          rows={3}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          placeholder="call_id, symbol, side, entry, sl, …"
        />
      )}

      <div className="fusion-news-two-col">
        <section className="fusion-news-col" aria-label={tr('yourCalls')}>
          <div className="fusion-cal-dock">
            <header className="fusion-cal-dock-head">
              <div className="fusion-cal-dock-title">
                <span className="fusion-cal-dock-icon" aria-hidden>
                  <BookOpen size={16} />
                </span>
                <div>
                  <strong>
                    {tr('yourCalls')} <span className="count-badge">{journal.length}</span>
                  </strong>
                </div>
              </div>
            </header>
            {journal.length === 0 ? (
              <p className="fusion-cal-empty">{tr('noCalls')}</p>
            ) : (
              <ul className="fusion-journal-call-list fusion-journal-calls-panel">
                {journal.map((j) => (
                  <JournalCallRow
                    key={j._id}
                    entry={j}
                    active={study?.entry._id === j._id}
                    studyBusy={busy === `study-${j._id}` || busy === `reStudy-${j._id}`}
                    onStudy={() => void runStudy(j, false)}
                    tr={tr}
                  />
                ))}
              </ul>
            )}
          </div>
        </section>

        <aside className="fusion-news-col" aria-label={study ? tr('studyResult') : tr('learnedTitle')}>
          <div className="fusion-cal-dock">
            <header className="fusion-cal-dock-head">
              <div className="fusion-cal-dock-title">
                <span className="fusion-cal-dock-icon" aria-hidden>
                  {study ? <GraduationCap size={16} /> : <Sparkles size={16} />}
                </span>
                <div>
                  <strong>{study ? tr('studyResult') : tr('learnedTitle')}</strong>
                </div>
              </div>
              {!study && (
                <div className="fusion-cal-dock-actions">
                  <button
                    type="button"
                    className="fusion-cal-chip sync"
                    disabled={!!busy}
                    onClick={() =>
                      void wrap('rebuild', async () => {
                        const r = await fusionAgentApi.rebuildLearned();
                        onMessage(`Rebuilt ${r.strategies} strategies from ${r.calls} studies`);
                      })
                    }
                  >
                    {tr('rebuildLearned')}
                  </button>
                </div>
              )}
            </header>
            <div className="fusion-journal-side-panel">
              {study ? (
                <div className="fusion-journal-study-inset">
                  <FusionAgentStudyPanel
                    result={study}
                    busy={studyBusy || busy === `reStudy-${study.entry._id}`}
                    onClose={() => setStudy(null)}
                    onReStudy={() => void runStudy(study.entry, true)}
                  />
                </div>
              ) : learned.length === 0 ? (
                <p className="fusion-cal-empty">{tr('noLearned')}</p>
              ) : (
                <ul className="fusion-learned-cards fusion-learned-cards-compact">
                  {learned.map((s) => {
                    const on = s.enabled !== false;
                    const key = `learn-${s.name}`;
                    return (
                      <li key={s.name} className={`fusion-learned-card${on ? '' : ' off'}`}>
                        <div className="fusion-learned-head-row">
                          <div className="fusion-learned-head">
                            <strong>{s.name}</strong>
                            <span className="fusion-learned-count">{s.occurrenceCount}×</span>
                          </div>
                          <div className="fusion-learned-toggle">
                            <span className="fusion-learned-state">{on ? tr('strategyOn') : tr('strategyOff')}</span>
                            <label className="switch">
                              <input
                                type="checkbox"
                                checked={on}
                                disabled={busy === key}
                                onChange={(e) =>
                                  void wrap(key, async () => {
                                    await fusionAgentApi.toggleLearned(s.name, e.target.checked);
                                  })
                                }
                              />
                              <span className="switch-slider" />
                            </label>
                          </div>
                        </div>
                        {s.tags?.length ? (
                          <div className="fusion-study-tags">
                            {s.tags.map((t) => (
                              <span key={t} className="fusion-study-tag">
                                {t}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {s.description && <p className="fusion-learned-desc">{s.description}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function JournalCallRow({
  entry,
  active,
  studyBusy,
  onStudy,
  tr,
}: {
  entry: FusionJournalEntry;
  active?: boolean;
  studyBusy: boolean;
  onStudy: () => void;
  tr: (key: import('@/lib/fusion-agent-i18n').FusionI18nKey) => string;
}) {
  const side = entry.side.toUpperCase();
  const sideClass = side === 'BUY' ? 'buy' : side === 'SELL' ? 'sell' : 'wait';

  return (
    <li>
      <article className={`fusion-journal-row compact ${sideClass}${active ? ' active' : ''}`}>
        <div className="fusion-journal-row-left">
          <span className="fusion-journal-row-icon">{fusionSymbolEmoji(entry.symbol)}</span>
          <div className="fusion-journal-row-body">
            <div className="fusion-journal-row-top">
              <strong className="fusion-journal-symbol">{entry.symbol}</strong>
              <span className={`fusion-side-pill small ${sideClass}`}>{side}</span>
              {entry.hasStudy && <span className="fusion-study-badge">Study ✓</span>}
              <time className="fusion-journal-time">
                {new Date(entry.callAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true,
                })}
              </time>
            </div>
            <div className="fusion-journal-row-levels">
              <span>E {formatFusionPrice(entry.symbol, entry.entry)}</span>
              <span>SL {formatFusionPrice(entry.symbol, entry.sl)}</span>
              {entry.tp1 != null && <span>TP① {formatFusionPrice(entry.symbol, entry.tp1)}</span>}
            </div>
          </div>
        </div>
        <button type="button" className="connect-button active-connect" disabled={studyBusy} onClick={onStudy}>
          {studyBusy ? <Loader2 className="spin" size={14} /> : <GraduationCap size={14} />}
          {studyBusy ? tr('studying') : entry.hasStudy ? tr('viewStudy') : tr('study')}
        </button>
      </article>
    </li>
  );
}