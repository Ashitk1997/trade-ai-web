'use client';

import type { ReactNode } from 'react';
import { useOwnerAccess } from '@/lib/owner-access';

/** Shows Telegram group settings only to users the platform owner opened them for. */
export function TelegramOnly({ children, otherwise = null }: { children: ReactNode; otherwise?: ReactNode }) {
  return useOwnerAccess().telegram ? <>{children}</> : <>{otherwise}</>;
}
