'use client';

import { PaymentRequestsReview } from '../payment-requests-review';
import { OwnerAudit } from './owner-audit';
import { OwnerBrokers } from './owner-brokers';
import { OwnerCustomers } from './owner-customers';
import { OwnerInvoices } from './owner-invoices';
import { OwnerMrpc } from './owner-mrpc';
import { OwnerOperations } from './owner-operations';
import { OwnerOverview } from './owner-overview';
import { OwnerPlans } from './owner-plans';
import { OwnerStrategies } from './owner-strategies';
import { OwnerSymbols } from './owner-symbols';

import type { OwnerSection } from '@/lib/owner-sections';

export type { OwnerSection };

export function OwnerConsole({ section }: { section: OwnerSection }) {
  switch (section) {
    case 'customers':
      return <OwnerCustomers />;
    case 'plans':
      return <OwnerPlans />;
    case 'payments':
      return (
        <div className="owner-console">
          <PaymentRequestsReview />
        </div>
      );
    case 'invoices':
      return <OwnerInvoices />;
    case 'symbols':
      return <OwnerSymbols />;
    case 'strategies':
      return <OwnerStrategies />;
    case 'brokers':
      return <OwnerBrokers />;
    case 'mrpc':
      return <OwnerMrpc />;
    case 'operations':
      return <OwnerOperations />;
    case 'audit':
      return <OwnerAudit />;
    default:
      return <OwnerOverview />;
  }
}
