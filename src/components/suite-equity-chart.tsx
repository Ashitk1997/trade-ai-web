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

function cssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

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

    const applyChartTheme = () => {
      const mint = cssVar('--mint', '#78d7ae');
      const muted = cssVar('--muted', '#88948d');
      const line = cssVar('--line', '#29312d');
      return { mint, muted, line };
    };

    let chart: IChartApi;
    let series: ISeriesApi<'Area'>;

    const paint = () => {
      const { mint, muted, line } = applyChartTheme();
      if (!chartRef.current || !seriesRef.current) return;
      chartRef.current.applyOptions({
        layout: { textColor: muted },
        grid: {
          vertLines: { color: `${line}33` },
          horzLines: { color: `${line}66` },
        },
      });
      seriesRef.current.applyOptions({
        lineColor: mint,
        topColor: `${mint}66`,
        bottomColor: `${mint}08`,
      });
    };

    const mount = () => {
      const { mint, muted, line } = applyChartTheme();
      chart = createChart(host.current!, {
        layout: {
          background: { type: ColorType.Solid, color: 'transparent' },
          textColor: muted,
          fontFamily: 'DM Mono, Consolas, monospace',
        },
        grid: {
          vertLines: { color: `${line}33` },
          horzLines: { color: `${line}66` },
        },
        rightPriceScale: { visible: false },
        leftPriceScale: { visible: false },
        timeScale: { visible: false, borderVisible: false },
        crosshair: { vertLine: { visible: false }, horzLine: { visible: false } },
        handleScroll: false,
        handleScale: false,
      });
      series = chart.addSeries(AreaSeries, {
        lineColor: mint,
        topColor: `${mint}66`,
        bottomColor: `${mint}08`,
        lineWidth: 2,
      });
      chartRef.current = chart;
      seriesRef.current = series;
    };

    mount();
    paint();

    const ro = new ResizeObserver(() => {
      chartRef.current?.applyOptions({
        width: host.current?.clientWidth ?? 0,
        height: host.current?.clientHeight ?? 0,
      });
    });
    ro.observe(host.current);

    const themeObs = new MutationObserver(() => paint());
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-preset'] });

    return () => {
      themeObs.disconnect();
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