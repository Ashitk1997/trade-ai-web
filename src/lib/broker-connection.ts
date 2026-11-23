export type BrokerAccountRef = {
  id: string;
  platform?: string;
  connectionStatus?: string;
  terminalId?: string | null;
};

/** API returns CONNECTED / DISCONNECTED in uppercase; normalize for UI checks. */
export function isBrokerSessionConnected(status?: string): boolean {
  const normalized = status?.trim().toUpperCase();
  return normalized === 'CONNECTED' || normalized === 'DEGRADED';
}

/** Strategy lab requires MT5 with CONNECTED status and an active terminal session. */
export function isStrategyLabReadyAccount(account: BrokerAccountRef): boolean {
  if ((account.platform ?? '').toUpperCase() !== 'MT5') return false;
  if (account.connectionStatus?.trim().toUpperCase() !== 'CONNECTED') return false;
  return Boolean(account.terminalId);
}

export function pickStrategyLabAccountId(accounts: BrokerAccountRef[]): string | undefined {
  const mt5 = accounts.filter((a) => (a.platform ?? 'MT5').toUpperCase() === 'MT5');
  return mt5.find((a) => isStrategyLabReadyAccount(a))?.id;
}

export function countConnectedBrokerSessions(accounts: BrokerAccountRef[]): number {
  return accounts.filter((a) => isBrokerSessionConnected(a.connectionStatus)).length;
}