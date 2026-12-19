import { getApiUrl } from './session';
import type { StrategyPerformance } from './strategy-performance';

/** Forex results for the public website (no India). Null when the API cannot be reached. */
export async function getPublicPerformance(): Promise<StrategyPerformance | null> {
  try {
    const response = await fetch(`${getApiUrl()}/strategy-performance/public`, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    return (await response.json()) as StrategyPerformance;
  } catch {
    return null;
  }
}
