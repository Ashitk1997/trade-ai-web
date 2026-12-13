/** GST helpers for checkout and invoices. The API decides the amounts; this only collects the buyer's details. */

export type GstState = { code: string; name: string };

/** Same list as the API (trade-ai-api/src/billing/gst.util.ts), used to print state names offline. */
export const GST_STATES: ReadonlyArray<GstState> = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
];

export type PublicGst = { enabled: boolean; ratePercent: number; sellerStateCode: string; states: GstState[] };

export type GstBuyer = { stateCode: string; gstin: string };

export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const gstStateName = (code?: string) => GST_STATES.find((s) => s.code === code)?.name ?? code ?? '';

const STORAGE_KEY = 'tn.gstBuyer';

export function loadGstBuyer(): GstBuyer {
  if (typeof window === 'undefined') return { stateCode: '', gstin: '' };
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<GstBuyer>;
    return { stateCode: raw.stateCode ?? '', gstin: raw.gstin ?? '' };
  } catch {
    return { stateCode: '', gstin: '' };
  }
}

export function saveGstBuyer(buyer: GstBuyer) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(buyer));
  } catch {
    // Private mode: the customer picks the state again next time.
  }
}

/** Error text for the buyer's details, or '' when they can pay. */
export function gstBuyerProblem(buyer: GstBuyer): string {
  if (!GST_STATES.some((s) => s.code === buyer.stateCode)) return 'Select your state for GST.';
  const gstin = buyer.gstin.trim().toUpperCase();
  if (gstin && !GSTIN_PATTERN.test(gstin)) return 'GSTIN is not valid.';
  if (gstin && gstin.slice(0, 2) !== buyer.stateCode) return 'GSTIN belongs to a different state.';
  return '';
}

/** Body fields the API reads for GST. */
export const gstBuyerBody = (buyer: GstBuyer | null | undefined) =>
  buyer ? { buyerStateCode: buyer.stateCode, buyerGstin: buyer.gstin.trim().toUpperCase() || undefined } : {};
