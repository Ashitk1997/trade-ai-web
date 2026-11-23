'use client';

import { ChartWorkspace } from './chart-workspace';
import { useStrategyChart } from '@/hooks/use-strategy-chart';

type ApiStatus = 'checking' | 'online' | 'offline';

export function ChartPage({
  apiStatus = 'checking',
  userInitial,
  onToggleSidebar,
  sidebarOpen = true,
}: {
  apiStatus?: ApiStatus;
  userInitial?: string;
  onToggleSidebar?: () => void;
  sidebarOpen?: boolean;
}) {
  const chart = useStrategyChart(undefined, { chartLoadModeControl: true });
  return (
    <ChartWorkspace
      chart={chart}
      fillViewport
      showAccountInToolbar
      apiStatus={apiStatus}
      userInitial={userInitial}
      onToggleSidebar={onToggleSidebar}
      sidebarOpen={sidebarOpen}
    />
  );
}