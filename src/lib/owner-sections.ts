/** Owner console sections (/owner/<section>). Plain module so server pages can read it. */
export const OWNER_SECTIONS = ['customers', 'plans', 'payments', 'invoices', 'mrpc', 'operations', 'audit'] as const;
export type OwnerSection = 'overview' | (typeof OWNER_SECTIONS)[number];
