'use client';

import { useEffect, useRef } from 'react';
import {
  AreaSeries,
  ColorType,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';

type Point = { time: UTCTimestamp; value: number };

function buildSeries(base: number | undefined, seed: number): Point[] {
  const start = base && base > 0 ? base : 10000;
  const out: Point[] = [];
  let v = start * 0.92;
  const now = Math.floor(Date.now() / 1000);
  for (let i = 40; i >= 0; i -= 1) {
    const t = now - i * 3600;
    v += (Math.sin((i + seed) * 0.55) + 0.35) * (start * 0.004);
    out.push({ time: t as UTCTimestamp, value: Math.max(v, start * 0.85) });
  }
  if (base && base > 0) out[out.length - 1] = { time: now as UTCTimestamp, value: base };
  return out;
}

export function SuiteEquityChart({ equity }: { equity?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Area'> | null>(null);

  useEffect(() => {
    if (!host.current) return;
    const chart = createChart(host.current, {
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#6e665c',
        fontFamily: 'DM Mono, Consolas, monospace',
      },
      grid: {
        vertLines: { color: '#2a241c22' },
        horzLines: { color: '#2a241c44' },
      },
      rightPriceScale: { visible: false },
      leftPriceScale: { visible: false },
      timeScale: { visible: false, borderVisible: false },
      crosshair: { vertLine: { visible: false }, horzLine: { visible: false } },
      handleScroll: false,
      handleScale: false,
    });
    const series = chart.addSeries(AreaSeries, {
      lineColor: '#78d7ae',
      topColor: 'rgba(120, 215, 174, 0.38)',
      bottomColor: 'rgba(120, 215, 174, 0.02)',
      lineWidth: 2,
    });
    chartRef.current = chart;
    seriesRef.current = series;

    const ro = new ResizeObserver(() => {
      chart.applyOptions({ width: host.current?.clientWidth ?? 0, height: host.current?.clientHeight ?? 0 });
    });
    ro.observe(host.current);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, []);

  useEffect(() => {
    seriesRef.current?.setData(buildSeries(equity, 3));
    chartRef.current?.timeScale().fitContent();
  }, [equity]);

  return <div ref={host} className="suite-chart-canvas" aria-hidden />;
}