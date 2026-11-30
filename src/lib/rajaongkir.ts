export interface RajaOngkirDestination {
  id: number;
  label: string;
  provinceName: string;
  cityName: string;
  districtName: string;
  subdistrictName: string;
  zipCode: string;
}

export interface RajaOngkirRate {
  id: string;
  courierCode: string;
  courierName: string;
  service: string;
  description: string;
  cost: number;
  etd: string;
  etaMinDays: number;
  etaMaxDays: number;
}

export interface ShippingStatusResponse {
  configured: boolean;
  mode: 'rajaongkir' | 'flat';
  originPostalCode: string;
  provider: string;
}

export interface ShippingRatesResponse {
  configured: boolean;
  mode: 'rajaongkir' | 'flat';
  originPostalCode: string;
  weightGrams: number;
  rates: RajaOngkirRate[];
  error?: string;
}

/** Estimasi berat per item pakaian (gram) bila belum ada berat spesifik per produk. */
export const DEFAULT_ITEM_WEIGHT_GRAMS = 350;

export function estimateCartWeightGrams(totalItems: number): number {
  const qty = Math.max(1, Math.floor(totalItems || 1));
  return qty * DEFAULT_ITEM_WEIGHT_GRAMS;
}

/** Mengubah string ETD RajaOngkir (mis. "2-3 day", "1", "1-2 HARI") menjadi rentang hari [min, max]. */
export function parseRajaOngkirEtd(etd?: string | null): { min: number; max: number } {
  const clean = (etd ?? '').trim();
  if (!clean) return { min: 2, max: 3 };
  if (/jam|hour|same\s*day|instant/i.test(clean)) return { min: 0, max: 0 };

  const numbers = clean.match(/\d+/g)?.map(Number).filter((n) => Number.isFinite(n) && n >= 0) ?? [];
  if (numbers.length === 0) return { min: 2, max: 3 };
  if (numbers.length === 1) return { min: numbers[0], max: numbers[0] };
  const min = Math.min(numbers[0], numbers[1]);
  const max = Math.max(numbers[0], numbers[1]);
  return { min, max };
}
