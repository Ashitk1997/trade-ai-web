'use client';

import { ChartWorkspace } from './chart-workspace';
import { useStrategyChart } from '@/hooks/use-strategy-chart';

export function ChartPage() {
  const chart = useStrategyChart();
  return <ChartWorkspace chart={chart} fillViewport showAccountInToolbar />;
}
