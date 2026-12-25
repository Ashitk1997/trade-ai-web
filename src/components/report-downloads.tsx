'use client';

import { useState } from 'react';
import { Download, FileImage, FileSpreadsheet, FileText } from 'lucide-react';
import type { ReportFile } from '@/lib/india-auto-trade';

export type ReportFormat = 'pdf' | 'png' | 'csv';

/** Saves a report the API sent as base64 JSON. */
export function saveReportFile(file: ReportFile) {
  const bytes = Uint8Array.from(atob(file.data), (char) => char.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = file.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

const FORMATS: Array<{ format: ReportFormat; label: string; icon: typeof FileText }> = [
  { format: 'pdf', label: 'PDF', icon: FileText },
  { format: 'png', label: 'Image', icon: FileImage },
  { format: 'csv', label: 'CSV', icon: FileSpreadsheet },
];

/** PDF (summary and every trade), a PNG of the summary, or a CSV of every trade for Excel. */
export function ReportDownloads({ load, formats = ['pdf', 'png', 'csv'], label: title = 'Download report', unit = ['trade', 'trades'], disabled = false }: {
  load: (format: ReportFormat) => Promise<ReportFile>; formats?: ReportFormat[]; label?: string;
  /** What one row is called: one, many. */
  unit?: [string, string]; disabled?: boolean;
}) {
  const [busy, setBusy] = useState<ReportFormat | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function download(format: ReportFormat) {
    setBusy(format);
    setMessage(null);
    try {
      const file = await load(format);
      saveReportFile(file);
      setMessage({ ok: true, text: `${format === 'png' ? 'Image' : format.toUpperCase()} downloaded · ${file.trades} ${unit[file.trades === 1 ? 0 : 1]}.` });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : 'Could not make the report.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="report-downloads">
      <span className="report-downloads-label"><Download size={14} /> {title}</span>
      {FORMATS.filter((one) => formats.includes(one.format)).map(({ format, label, icon: Icon }) => (
        <button key={format} type="button" className="ia-btn ia-btn-sm" disabled={disabled || busy !== null} onClick={() => void download(format)}>
          <Icon size={14} /> {busy === format ? 'Making…' : label}
        </button>
      ))}
      {message ? <span className={message.ok ? 'report-downloads-ok' : 'form-error'} role={message.ok ? 'status' : 'alert'}>{message.text}</span> : null}
    </div>
  );
}
