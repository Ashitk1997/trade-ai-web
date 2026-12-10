const HEADERS = [
  'Date (IST)',
  'Time',
  'Symbol',
  'Side',
  'Entry',
  'Exit',
  'SL',
  'TP',
  'Points',
  'Status',
];

export type CandlestickBacktestDownload = {
  strategyName: string;
  symbol: string;
  rangeLabel: string;
  marketLabel: string;
  dataSource: string;
  barsUsed?: number;
  exitLabel: string;
  historyNote: string;
  report: {
    totalTrades: number;
    wins: number;
    losses: number;
    winRate: number;
    netProfit: number;
    profitFactor: number | null;
    tpHitRate: number;
    slHitRate: number;
    averageSlPips: number;
    maxDrawdown?: number;
  };
  trades: Array<{
    side: 'BUY' | 'SELL';
    entryPrice: number;
    exitPrice?: number;
    entryTime: number;
    outcome?: string;
    grossPoints: number;
    stopLoss: number;
    takeProfit: number;
  }>;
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

function signOf(value: number) {
  if (value > 0) return 1;
  if (value < 0) return -1;
  return 0;
}

function istParts(unixSec: number) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(unixSec * 1000));
  const pick = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return {
    dateKey: `${pick('year')}-${pick('month')}-${pick('day')}`,
    clock: `${pick('hour')}:${pick('minute')}`,
  };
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

function metricLine(report: CandlestickBacktestDownload) {
  const r = report.report;
  return [
    `Net ${points(r.netProfit)}`,
    `Trades ${r.totalTrades}`,
    `Wins / losses ${r.wins} / ${r.losses}`,
    `Win rate ${(r.winRate * 100).toFixed(1)}%`,
    `Profit factor ${r.profitFactor === null ? '—' : r.profitFactor.toFixed(2)}`,
    `TP / SL ${(r.tpHitRate * 100).toFixed(0)}% / ${(r.slHitRate * 100).toFixed(0)}%`,
    `Avg SL buffer ${r.averageSlPips.toFixed(0)} pips`,
    r.maxDrawdown !== undefined ? `Max DD ${r.maxDrawdown.toFixed(2)}` : '',
    report.barsUsed ? `${report.barsUsed} bars` : '',
    `${report.dataSource} · ${report.marketLabel}`,
  ]
    .filter(Boolean)
    .join('   ·   ');
}

function sheetRows(model: CandlestickBacktestDownload): Cell[][] {
  const grouped = new Map<string, CandlestickBacktestDownload['trades']>();
  const trades = [...model.trades].sort((a, b) => a.entryTime - b.entryTime);
  for (const trade of trades) {
    const { dateKey } = istParts(trade.entryTime);
    const bucket = grouped.get(dateKey) ?? [];
    bucket.push(trade);
    grouped.set(dateKey, bucket);
  }
  const rows: Cell[][] = [];
  let grandPts = 0;
  for (const [dateKey, dayTrades] of [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    let dayPts = 0;
    for (const trade of dayTrades) {
      const { clock } = istParts(trade.entryTime);
      const exitPx = trade.exitPrice ?? trade.entryPrice;
      const pts = trade.grossPoints;
      dayPts += pts;
      grandPts += pts;
      rows.push([
        { text: formatSheetDay(dateKey) },
        { text: clock },
        { text: `${model.symbol} ${trade.side}` },
        { text: trade.side },
        { text: trade.entryPrice.toFixed(2) },
        { text: exitPx.toFixed(2) },
        { text: trade.stopLoss.toFixed(2) },
        { text: trade.takeProfit.toFixed(2) },
        { text: points(pts), sign: signOf(pts) },
        { text: trade.outcome ?? 'OPEN' },
      ]);
    }
    rows.push([
      { text: `${formatSheetDay(dateKey)} day total`, span: 8, fill: 'day' },
      { text: points(dayPts), sign: signOf(dayPts), fill: 'day' },
      { text: '', fill: 'day' },
    ]);
  }
  rows.push([
    { text: `${model.strategyName} total`, span: 8, fill: 'grand' },
    { text: points(grandPts), sign: signOf(grandPts), fill: 'grand' },
    { text: '', fill: 'grand' },
  ]);
  return rows;
}

function fileBase(model: CandlestickBacktestDownload) {
  return `${model.strategyName}-${model.symbol}-${model.rangeLabel}`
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

export async function downloadCandlestickBacktestPdf(model: CandlestickBacktestDownload) {
  const { jsPDF } = await import('jspdf');
  const { autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 12;
  doc.setFontSize(14);
  doc.text(`${model.strategyName} · ${model.symbol}`, 10, y);
  y += 6;
  doc.setFontSize(9);
  doc.setTextColor(80);
  doc.text(`${model.rangeLabel}    ${model.exitLabel}`, 10, y);
  y += 5;
  const note = doc.splitTextToSize(model.historyNote, pageWidth - 20);
  doc.text(note, 10, y);
  y += note.length * 4 + 2;
  doc.setTextColor(20);
  doc.setFontSize(11);
  doc.text('Candlestick backtest performance sheet', 10, y);
  y += 5;
  doc.setFontSize(8);
  const metrics = doc.splitTextToSize(metricLine(model), pageWidth - 20);
  doc.text(metrics, 10, y);
  y += metrics.length * 4 + 2;
  autoTable(doc, {
    startY: y,
    head: [HEADERS],
    body: sheetRows(model).map((row) =>
      row.map((cell) => ({
        content: cell.text,
        colSpan: cell.span,
        styles: {
          textColor: textColor(cell.sign),
          fontStyle: cell.sign || cell.fill ? 'bold' : 'normal',
          fillColor: fillColor(cell.fill),
          halign: cell.span ? 'left' : 'center',
        },
      })),
    ),
    styles: { fontSize: 7, cellPadding: 1.2, textColor: [42, 34, 28], lineColor: [214, 205, 195], lineWidth: 0.1 },
    headStyles: { fillColor: [247, 242, 235], textColor: [74, 63, 54], fontStyle: 'bold', halign: 'center' },
    margin: { left: 8, right: 8 },
    theme: 'grid',
  });
  doc.save(`${fileBase(model)}.pdf`);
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

function columnWidths(ctx: CanvasRenderingContext2D, rows: Cell[][], tableWidth: number) {
  ctx.font = '700 11px sans-serif';
  const widths = HEADERS.map((header) => ctx.measureText(header).width + 16);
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

function rgb(color: [number, number, number]) {
  return `rgb(${color[0]}, ${color[1]}, ${color[2]})`;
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

export async function downloadCandlestickBacktestImage(model: CandlestickBacktestDownload) {
  const rows = sheetRows(model);
  const width = 1600;
  const margin = 20;
  let rowH = 26;
  const estimate = () => 200 + rows.length * rowH + 80;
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
  ctx.fillStyle = '#0d6b4f';
  ctx.fillRect(0, y, width, 42);
  ctx.fillStyle = '#f0fff8';
  ctx.font = '700 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    model.marketLabel === 'INDIA' ? 'India candlestick backtest sheet' : 'Candlestick backtest sheet',
    width / 2,
    y + 21,
  );
  y += 42;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1a130e';
  ctx.font = '700 16px sans-serif';
  ctx.fillText(`${model.strategyName}   ${model.symbol}`, margin, y + 18);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#5c5048';
  ctx.fillText(`${model.rangeLabel}    ${model.exitLabel}`, margin, y + 38);
  y += 52;

  const tableWidth = width - margin * 2;
  ctx.font = '11px sans-serif';
  ctx.fillStyle = '#5c5048';
  for (const line of wrapText(ctx, model.historyNote, tableWidth - 16)) {
    ctx.fillText(line, margin + 8, y + 12);
    y += 16;
  }
  y += 8;
  for (const line of wrapText(ctx, metricLine(model), tableWidth - 16)) {
    ctx.fillText(line, margin + 8, y + 12);
    y += 16;
  }
  y += 12;

  const widths = columnWidths(ctx, rows, tableWidth);
  ctx.font = '12px sans-serif';
  y = drawRow(ctx, HEADERS.map((text) => ({ text })), widths, margin, y, rowH, true);
  for (const row of rows) y = drawRow(ctx, row, widths, margin, y, rowH, false);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The report image could not be created.');
  saveBlob(blob, `${fileBase(model)}.png`);
}