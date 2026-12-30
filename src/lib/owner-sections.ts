/** Owner console sections (/owner/<section>). Plain module so server pages can read it. */
export const OWNER_SECTIONS = ['customers', 'plans', 'payments', 'invoices', 'symbols', 'strategies', 'brokers', 'mrpc', 'operations', 'audit'] as const;
export type OwnerSection = 'overview' | (typeof OWNER_SECTIONS)[number];
