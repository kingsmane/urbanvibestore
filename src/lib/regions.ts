export interface RegionItem {
  code: string;
  name: string;
}

export const FALLBACK_PROVINCES: RegionItem[] = [
  { code: '31', name: 'DKI Jakarta' },
  { code: '32', name: 'Jawa Barat' },
  { code: '36', name: 'Banten' },
  { code: '34', name: 'DI Yogyakarta' },
];

export const FALLBACK_REGENCIES: Record<string, RegionItem[]> = {
  '31': [
    { code: '31.74', name: 'Kota Jakarta Selatan' },
    { code: '31.71', name: 'Kota Jakarta Pusat' },
    { code: '31.73', name: 'Kota Jakarta Barat' },
    { code: '31.75', name: 'Kota Jakarta Timur' },
    { code: '31.72', name: 'Kota Jakarta Utara' },
  ],
  '36': [{ code: '36.74', name: 'Kota Tangerang Selatan' }],
  '32': [{ code: '32.73', name: 'Kota Bandung' }],
  '34': [{ code: '34.71', name: 'Kota Yogyakarta' }],
};

export const FALLBACK_DISTRICTS: Record<string, RegionItem[]> = {
  '31.74': [
    { code: '31.74.07', name: 'Kebayoran Baru' },
    { code: '31.74.06', name: 'Cilandak' },
    { code: '31.74.02', name: 'Setiabudi' },
    { code: '31.74.03', name: 'Mampang Prapatan' },
  ],
};

const UPPER_TOKENS = new Set(['DKI', 'DI', 'NTB', 'NTT']);

/** Merapikan kapitalisasi nama wilayah dari API publik (mis. "DKI JAKARTA" -> "DKI Jakarta"). */
export function normalizeRegionName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      const upper = word.toUpperCase();
      if (UPPER_TOKENS.has(upper)) return upper;
      if (/^[IVX]+$/i.test(word) && word.length <= 4) return upper;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

export function findRegionByName(items: RegionItem[], targetName?: string): RegionItem | undefined {
  const clean = (targetName ?? '').trim().toLowerCase();
  if (!clean) return undefined;
  return (
    items.find((item) => item.name.toLowerCase() === clean) ||
    items.find((item) => item.name.toLowerCase().includes(clean) || clean.includes(item.name.toLowerCase()))
  );
}

const clientCache = new Map<string, RegionItem[]>();

async function fetchRegionEndpoint(url: string): Promise<RegionItem[] | null> {
  if (typeof fetch !== 'function') return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const payload = (await res.json()) as { data?: RegionItem[] };
    if (!Array.isArray(payload.data) || payload.data.length === 0) return null;
    return payload.data;
  } catch {
    return null;
  }
}

export async function fetchProvinces(): Promise<RegionItem[]> {
  const key = 'provinces';
  if (clientCache.has(key)) return clientCache.get(key)!;
  const data = await fetchRegionEndpoint('/api/regions/provinces');
  const result = data ?? FALLBACK_PROVINCES;
  if (data) clientCache.set(key, data);
  return result;
}

export async function fetchRegencies(provinceCode: string): Promise<RegionItem[]> {
  if (!provinceCode) return [];
  const key = `regencies:${provinceCode}`;
  if (clientCache.has(key)) return clientCache.get(key)!;
  const data = await fetchRegionEndpoint(`/api/regions/regencies/${encodeURIComponent(provinceCode)}`);
  const result = data ?? FALLBACK_REGENCIES[provinceCode] ?? [];
  if (data) clientCache.set(key, data);
  return result;
}

export async function fetchDistricts(regencyCode: string): Promise<RegionItem[]> {
  if (!regencyCode) return [];
  const key = `districts:${regencyCode}`;
  if (clientCache.has(key)) return clientCache.get(key)!;
  const data = await fetchRegionEndpoint(`/api/regions/districts/${encodeURIComponent(regencyCode)}`);
  const result = data ?? FALLBACK_DISTRICTS[regencyCode] ?? [];
  if (data) clientCache.set(key, data);
  return result;
}
