import { formatBacktestTradeStatus, formatMaxFavorable, formatTradePipsFromPoints, formatTradePoints, formatTradePrice } from './backtest-trade-display';

const LOT_SIZE = '100';

const REALISTIC_HEADER = 'Realistic P&L ($)';
/** The realistic column stands after the P&L ones, when the trades have it. */
const REALISTIC_AT = 18;

const HEADERS = [
  'Date (IST)',
  'Indian time',
  'Gold time',
  'Script',
  'Strategy',
  'Entry',
  'Exit',
  'Contract size (oz/lot)',
  'Lots',
  'SL',
  'TP1',
  'TP2',
  'TP3',
  'TP4',
  'Points',
  'Pips',
  'P&L ($)',
  'P&L (₹)',
  'Max profit (before exit)',
  'Status',
];

type Summary = {
  signals: number;
  wins: number;
  losses: number;
  breakeven: number;
  winRate: number;
  profitFactor: number | null;
  grossPoints: number;
  netPoints: number;
  winPoints: number;
  lossPoints: number;
  pnlUsd: number;
  pnlInr: number;
  maxDrawdownUsd: number;
  targetLabels?: string[];
  targetHits?: number[];
  tp1Hits: number;
  tp2Hits: number;
  tp3Hits: number;
  tpHitsAny?: number;
  slHits?: number;
  /** The same trades followed on smaller candles, after the spread. */
  realistic?: { trades: number; wins: number; losses: number; winRate: number; profitFactor: number | null; netPoints: number; pnlUsd: number; maxDrawdownUsd: number };
};

type Trade = {
  time?: number;
  timeIst: string;
  timeGold?: string;
  timeframe: string;
  side: 'BUY' | 'SELL';
  entry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  tp4?: number;
  exit: string;
  exitPrice?: number;
  stopGap?: boolean;
  grossPoints: number;
  pnlUsd: number;
  pnlInr: number;
  tp1Hit?: boolean;
  tp2Hit?: boolean;
  tp3Hit?: boolean;
  maxFavorablePrice?: number;
  maxFavorablePoints?: number;
  targetsTouched?: number;
  realistic?: { exit: string; exitPrice: number; netPoints: number; pnlUsd: number; pnlInr: number };
};

export type BacktestDownload = {
  strategyName: string;
  symbol: string;
  rangeLabel: string;
  exitLabel: string;
  historyNote: string;
  /** What the realistic result is. */
  realisticNote?: string;
  /** The broker has no candles for part of the dates. */
  dataWarning?: string;
  usdInr: number;
  suppressInr?: boolean;
  lots: number;
  ema200: boolean;
  sections: Array<{ exitMode: string; summary: Summary; trades: Trade[] }>;
};

type Cell = {
  text: string;
  span?: number;
  sign?: number;
  fill?: 'day' | 'strategy' | 'grand';
};

function points(value: number) {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}`;
}

function formatUsdPnl(value: number) {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toFixed(2)}`;
}

function formatInrPnl(value: number) {
  const sign = value < 0 ? '-' : '';
  const formatted = Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sign}₹${formatted}`;
}

function signOf(value: number) {
  if (value > 0) return 1;
  if (value < 0) return -1;
  return 0;
}

function splitTimeIst(timeIst: string) {
  const match = timeIst.match(/^(\d{4}-\d{2}-\d{2})\s+(.+)$/);
  if (!match) return { dateKey: timeIst, clockIst: timeIst };
  return { dateKey: match[1], clockIst: match[2] };
}

function formatGoldClock(trade: Trade) {
  if (trade.timeGold) return trade.timeGold;
  if (typeof trade.time !== 'number') return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(trade.time * 1000));
}

function formatSheetDay(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const noon = new Date(Date.UTC(year, month - 1, day, 6, 30, 0));
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'long',
    weekday: 'long',
  }).formatToParts(noon);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('day')}-${pick('month')} ${pick('weekday')}`;
}

function metricLine(summary: Summary) {
  const labels = summary.targetLabels ?? ['TP1', 'TP2', 'TP3'];
  const hits = labels.map((label, index) => {
    const count = summary.targetHits?.[index] ?? (index === 0 ? summary.tp1Hits : index === 1 ? summary.tp2Hits : summary.tp3Hits);
    return `${label} hits ${count}`;
  });
  return [
    `Points ${points(summary.grossPoints)}`,
    `Win pts / loss pts ${points(summary.winPoints)} / ${points(summary.lossPoints)}`,
    `Max drawdown ${summary.maxDrawdownUsd.toFixed(2)}`,
    `Signals ${summary.signals}`,
    `Wins / losses / BE ${summary.wins} / ${summary.losses} / ${summary.breakeven}`,
    `Win rate ${summary.winRate.toFixed(1)}%`,
    `Profit factor ${summary.profitFactor === null ? '—' : summary.profitFactor.toFixed(2)}`,
    ...hits,
    `All TP hits ${summary.tpHitsAny ?? summary.tp1Hits}`,
    `SL hits ${summary.slHits ?? '—'}`,
  ].join('   ·   ');
}

function realisticLine({ realistic, pnlUsd, winRate }: Summary) {
  if (!realistic) return '';
  return `Realistic result:   ${[
    `P/L ${formatUsdPnl(realistic.pnlUsd)} (original ${formatUsdPnl(pnlUsd)})`,
    `Win rate ${realistic.winRate.toFixed(1)}% (original ${winRate.toFixed(1)}%)`,
    `Points ${Math.abs(realistic.netPoints) >= 1 ? points(realistic.netPoints) : Number(realistic.netPoints.toFixed(5))}`,
    `Profit factor ${realistic.profitFactor === null ? '—' : realistic.profitFactor.toFixed(2)}`,
    `Wins / losses ${realistic.wins} / ${realistic.losses}`,
    `Max drawdown ${formatUsdPnl(realistic.maxDrawdownUsd)}`,
  ].join('   ·   ')}`;
}

const hasRealistic = (section: BacktestDownload['sections'][number]) => section.trades.some((trade) => trade.realistic);

function headersOf(section: BacktestDownload['sections'][number]) {
  return hasRealistic(section) ? [...HEADERS.slice(0, REALISTIC_AT), REALISTIC_HEADER, ...HEADERS.slice(REALISTIC_AT)] : HEADERS;
}

function sheetRows(report: BacktestDownload, section: BacktestDownload['sections'][number]): Cell[][] {
  const inrText = (value: number) => report.suppressInr ? '—' : formatInrPnl(value);
  const grouped = new Map<string, Trade[]>();
  const trades = [...section.trades].sort((a, b) => a.timeIst.localeCompare(b.timeIst));
  for (const trade of trades) {
    const { dateKey } = splitTimeIst(trade.timeIst);
    const bucket = grouped.get(dateKey) ?? [];
    bucket.push(trade);
    grouped.set(dateKey, bucket);
  }
  const rows: Cell[][] = [];
  const withRealistic = hasRealistic(section);
  const realisticCell = (value: number | undefined, fill?: Cell['fill'], text?: string): Cell[] => (withRealistic
    ? [{ text: text ?? (value === undefined ? '—' : formatUsdPnl(value)), sign: value === undefined ? 0 : signOf(value), fill }] : []);
  const pushTotal = (label: string, usd: number, inr: number, fill: Cell['fill']) => {
    rows.push([
      { text: label, span: 16, fill },
      { text: formatUsdPnl(usd), sign: signOf(usd), fill },
      { text: inrText(inr), sign: report.suppressInr ? 0 : signOf(inr), fill },
      ...realisticCell(section.summary.realistic?.pnlUsd, fill),
      { text: '', fill },
      { text: '', fill },
    ]);
  };
  for (const [dateKey, dayTrades] of [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    let dayUsd = 0;
    let dayInr = 0;
    let dayRealistic = 0;
    for (const trade of dayTrades) {
      const open = trade.exit === 'OPEN';
      if (!open) {
        dayUsd += trade.pnlUsd;
        dayInr += trade.pnlInr;
      }
      const realistic = trade.realistic && trade.realistic.exit !== 'OPEN' ? trade.realistic.pnlUsd : undefined;
      dayRealistic += realistic ?? 0;
      const exitPx = trade.exitPrice ?? trade.entry;
      rows.push([
        { text: formatSheetDay(dateKey) },
        { text: splitTimeIst(trade.timeIst).clockIst },
        { text: formatGoldClock(trade) },
        { text: `${report.symbol} ${trade.side} · ${trade.timeframe}` },
        { text: report.strategyName },
        { text: formatTradePrice(trade.entry) },
        { text: open ? `Running · now ${formatTradePrice(exitPx)}` : formatTradePrice(exitPx) },
        { text: LOT_SIZE },
        { text: String(report.lots) },
        { text: formatTradePrice(trade.stopLoss) },
        { text: formatTradePrice(trade.tp1) },
        { text: formatTradePrice(trade.tp2) },
        { text: formatTradePrice(trade.tp3) },
        { text: trade.tp4?.toFixed(2) ?? '—' },
        { text: formatTradePoints(trade.grossPoints, trade.entry), sign: signOf(trade.grossPoints) },
        { text: formatTradePipsFromPoints(trade.grossPoints, report.symbol), sign: signOf(trade.grossPoints) },
        { text: formatUsdPnl(trade.pnlUsd), sign: signOf(trade.pnlUsd) },
        { text: inrText(trade.pnlInr), sign: report.suppressInr ? 0 : signOf(trade.pnlInr) },
        ...realisticCell(realistic, undefined, trade.realistic?.exit === 'OPEN' ? 'Running' : undefined),
        { text: formatMaxFavorable(trade) },
        { text: formatBacktestTradeStatus(trade.exit, trade) },
      ]);
    }
    rows.push([
      { text: `${formatSheetDay(dateKey)} day total`, span: 16, fill: 'day' },
      { text: formatUsdPnl(dayUsd), sign: signOf(dayUsd), fill: 'day' },
      { text: inrText(dayInr), sign: report.suppressInr ? 0 : signOf(dayInr), fill: 'day' },
      ...realisticCell(dayRealistic, 'day'),
      { text: '', fill: 'day' },
      { text: '', fill: 'day' },
    ]);
  }
  pushTotal(`${report.strategyName} total`, section.summary.pnlUsd, section.summary.pnlInr, 'strategy');
  pushTotal('Grand total', section.summary.pnlUsd, section.summary.pnlInr, 'grand');
  return rows;
}

function fileBase(report: BacktestDownload) {
  return `${report.strategyName}-${report.symbol}-${report.rangeLabel}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function fillColor(fill: Cell['fill']): [number, number, number] | undefined {
  if (fill === 'day') return [243, 238, 232];
  if (fill === 'strategy') return [232, 226, 218];
  if (fill === 'grand') return [223, 214, 204];
  return undefined;
}

function textColor(sign: number | undefined): [number, number, number] {
  if (sign && sign > 0) return [15, 122, 58];
  if (sign && sign < 0) return [198, 40, 40];
  return [42, 34, 28];
}

/** The PDF's font has no rupee sign: it prints another character and spreads the text. */
const pdfText = (text: string) => text.replace('(₹)', '(Rs)').replace('₹', 'Rs ');

export async function downloadBacktestPdf(report: BacktestDownload) {
  const { jsPDF } = await import('jspdf');
  const { autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 12;
  doc.setFontSize(14);
  doc.text(`${report.strategyName} · ${report.symbol}`, 10, y);
  y += 6;
  doc.setFontSize(9);
  doc.setTextColor(80);
  doc.text(`${report.rangeLabel}    Exit ${report.exitLabel}`, 10, y);
  y += 5;
  const note = doc.splitTextToSize(report.historyNote, pageWidth - 20);
  doc.text(note, 10, y);
  y += note.length * 4 + 2;
  if (report.dataWarning) {
    doc.setTextColor(170, 90, 0);
    const warning = doc.splitTextToSize(`Note: ${report.dataWarning}`, pageWidth - 20);
    doc.text(warning, 10, y);
    y += warning.length * 4 + 2;
  }
  doc.setTextColor(80);
  if (report.realisticNote) {
    const about = doc.splitTextToSize(`Realistic result: ${report.realisticNote}`, pageWidth - 20);
    doc.text(about, 10, y);
    y += about.length * 4 + 2;
  }
  doc.setTextColor(20);

  report.sections.forEach((section, index) => {
    if (index > 0) {
      doc.addPage();
      y = 12;
    }
    doc.setFontSize(11);
    doc.text(report.sections.length > 1 ? `Exit ${section.exitMode}` : 'Backtest performance sheet', 10, y);
    y += 5;
    doc.setFontSize(8);
    const metrics = doc.splitTextToSize(metricLine(section.summary), pageWidth - 20);
    doc.text(metrics, 10, y);
    y += metrics.length * 4 + 2;
    const realistic = realisticLine(section.summary);
    if (realistic) {
      doc.setFont('helvetica', 'bold');
      const lines = doc.splitTextToSize(realistic, pageWidth - 20);
      doc.text(lines, 10, y);
      doc.setFont('helvetica', 'normal');
      y += lines.length * 4 + 2;
    }
    autoTable(doc, {
      startY: y,
      head: [headersOf(section).map(pdfText)],
      body: sheetRows(report, section).map((row) => row.map((cell) => ({
        content: pdfText(cell.text),
        colSpan: cell.span,
        styles: {
          textColor: textColor(cell.sign),
          fontStyle: cell.sign || cell.fill ? 'bold' : 'normal',
          fillColor: fillColor(cell.fill),
          halign: cell.span ? 'left' : 'center',
        },
      }))),
      styles: { fontSize: 7, cellPadding: 1.2, textColor: [42, 34, 28], lineColor: [214, 205, 195], lineWidth: 0.1 },
      headStyles: { fillColor: [247, 242, 235], textColor: [74, 63, 54], fontStyle: 'bold', halign: 'center' },
      margin: { left: 8, right: 8 },
      theme: 'grid',
    });
  });

  doc.save(`${fileBase(report)}.pdf`);
}

export async function downloadBacktestImage(report: BacktestDownload) {
  const sections = report.sections.map((section) => ({
    title: report.sections.length > 1 ? `Exit ${section.exitMode}` : report.strategyName,
    metrics: metricLine(section.summary),
    realistic: realisticLine(section.summary),
    headers: headersOf(section),
    rows: sheetRows(report, section),
  }));
  const margin = 20;
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) throw new Error('The report image could not be created.');
  // Wide enough for every column.
  const width = Math.max(1760, ...sections.map((section) => Math.ceil(columnWidths(measure, section.headers, section.rows, 0).reduce((sum, value) => sum + value, 0)) + margin * 2));
  const notes = [report.dataWarning ? `Note: ${report.dataWarning}` : '', report.realisticNote ? `Realistic result: ${report.realisticNote}` : ''].filter(Boolean);
  let rowH = 26;
  const estimate = () => {
    const rowCount = sections.reduce((sum, section) => sum + section.rows.length + 8, 0);
    return 160 + notes.length * 40 + sections.length * 32 + rowCount * rowH;
  };
  while (estimate() > 16000 && rowH > 16) rowH -= 1;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.ceil(estimate());
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The report image could not be created.');
  ctx.fillStyle = '#fdf8f2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'middle';

  let y = 0;
  ctx.fillStyle = '#e07a1c';
  ctx.fillRect(0, y, width, 42);
  ctx.fillStyle = '#fff8f0';
  ctx.font = '700 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Backtest performance sheet', width / 2, y + 21);
  y += 42;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1a130e';
  ctx.font = '700 16px sans-serif';
  ctx.fillText(`${report.strategyName}   ${report.symbol}`, margin, y + 18);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#5c5048';
  ctx.fillText(`${report.rangeLabel}    Exit ${report.exitLabel}`, margin, y + 38);
  y += 52;

  const tableWidth = width - margin * 2;
  for (const note of notes) {
    ctx.fillStyle = note.startsWith('Note') ? '#a85a00' : '#5c5048';
    for (const line of wrapText(ctx, note, tableWidth)) {
      ctx.fillText(line, margin, y + 6);
      y += 16;
    }
  }
  if (notes.length) y += 8;
  for (const section of sections) {
    ctx.fillStyle = '#ece6de';
    ctx.fillRect(margin, y, tableWidth, 28);
    ctx.fillStyle = '#3b3028';
    ctx.font = '700 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(section.title, margin + 8, y + 14);
    y += 28;
    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#5c5048';
    const metricLines = wrapText(ctx, section.metrics, tableWidth - 16);
    metricLines.forEach((line) => {
      ctx.fillText(line, margin + 8, y + 12);
      y += 16;
    });
    if (section.realistic) {
      ctx.font = '700 12px sans-serif';
      ctx.fillStyle = '#3b3028';
      for (const line of wrapText(ctx, section.realistic, tableWidth - 16)) {
        ctx.fillText(line, margin + 8, y + 12);
        y += 16;
      }
    }
    y += 8;

    ctx.font = '12px sans-serif';
    const widths = columnWidths(ctx, section.headers, section.rows, tableWidth);
    y = drawRow(ctx, section.headers.map((text) => ({ text })), widths, margin, y, rowH, true);
    for (const row of section.rows) y = drawRow(ctx, row, widths, margin, y, rowH, false);
    y += 16;
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The report image could not be created.');
  saveBlob(blob, `${fileBase(report)}.png`);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function columnWidths(ctx: CanvasRenderingContext2D, headers: string[], rows: Cell[][], tableWidth: number) {
  ctx.font = '700 11px sans-serif';
  const widths = headers.map((header) => ctx.measureText(header).width + 16);
  ctx.font = '12px sans-serif';
  for (const row of rows) {
    let index = 0;
    for (const cell of row) {
      if (!cell.span) widths[index] = Math.max(widths[index], ctx.measureText(cell.text).width + 16);
      index += cell.span ?? 1;
    }
  }
  const used = widths.reduce((sum, value) => sum + value, 0);
  const extra = Math.max(0, tableWidth - used) / widths.length;
  return widths.map((value) => value + extra);
}

function drawRow(
  ctx: CanvasRenderingContext2D,
  cells: Cell[],
  widths: number[],
  x0: number,
  y: number,
  rowH: number,
  header: boolean,
) {
  let x = x0;
  let index = 0;
  ctx.font = header || cells.some((cell) => cell.fill) ? '700 11px sans-serif' : '12px sans-serif';
  for (const cell of cells) {
    const span = cell.span ?? 1;
    const width = widths.slice(index, index + span).reduce((sum, value) => sum + value, 0);
    ctx.fillStyle = header ? '#f7f2eb' : fillColor(cell.fill) ? rgb(fillColor(cell.fill)!) : '#ffffff';
    ctx.fillRect(x, y, width, rowH);
    ctx.strokeStyle = '#e6ddd3';
    ctx.strokeRect(x, y, width, rowH);
    ctx.fillStyle = header ? '#4a3f36' : rgb(textColor(cell.sign));
    ctx.textAlign = cell.span ? 'left' : 'center';
    const textX = cell.span ? x + 8 : x + width / 2;
    ctx.fillText(cell.text, textX, y + rowH / 2);
    x += width;
    index += span;
  }
  return y + rowH;
}

function rgb(color: [number, number, number]) {
  return `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
}
