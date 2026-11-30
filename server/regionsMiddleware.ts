import type { IncomingMessage, ServerResponse } from 'http';
import { normalizeRegionName, type RegionItem } from '../src/lib/regions';

const WILAYAH_ID_BASE = 'https://wilayah.id/api';
const EMSIFA_BASE = 'https://www.emsifa.com/api-wilayah-indonesia/api';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry {
  data: RegionItem[];
  expiresAt: number;
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

async function fetchFromWilayahId(endpoint: string): Promise<RegionItem[]> {
  const res = await fetch(`${WILAYAH_ID_BASE}/${endpoint}`);
  if (!res.ok) throw new Error(`wilayah.id HTTP ${res.status}`);
  const payload = (await res.json()) as { data?: { code?: string; name?: string }[] };
  const list = Array.isArray(payload.data) ? payload.data : [];
  return list
    .filter((item) => item.code && item.name)
    .map((item) => ({
      code: String(item.code),
      name: normalizeRegionName(String(item.name)),
    }));
}

async function fetchFromEmsifa(endpoint: string): Promise<RegionItem[]> {
  const res = await fetch(`${EMSIFA_BASE}/${endpoint}`);
  if (!res.ok) throw new Error(`emsifa HTTP ${res.status}`);
  const payload = (await res.json()) as { id?: string; name?: string }[];
  const list = Array.isArray(payload) ? payload : [];
  return list
    .filter((item) => item.id && item.name)
    .map((item) => ({
      code: String(item.id),
      name: normalizeRegionName(String(item.name)),
    }));
}

export function createRegionsMiddleware() {
  const cache = new Map<string, CacheEntry>();

  const loadCached = async (
    cacheKey: string,
    wilayahPath: string,
    emsifaPath: string
  ): Promise<RegionItem[]> => {
    const hit = cache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) return hit.data;

    let data: RegionItem[] = [];
    try {
      data = await fetchFromWilayahId(wilayahPath);
    } catch {
      const compactCode = emsifaPath.replace(/\./g, '');
      data = await fetchFromEmsifa(compactCode);
    }

    cache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTL_MS });
    return data;
  };

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.method !== 'GET') return next();
    const parsedUrl = new URL(req.url || '', 'http://localhost');
    const pathname = parsedUrl.pathname;

    if (pathname === '/api/regions/provinces') {
      void loadCached('provinces', 'provinces.json', 'provinces.json')
        .then((data) => sendJson(res, 200, { source: 'wilayah-indonesia', data }))
        .catch(() => sendJson(res, 502, { error: 'Gagal memuat daftar provinsi.', data: [] }));
      return;
    }

    const regenciesMatch = pathname.match(/^\/api\/regions\/regencies\/([0-9.]+)$/);
    if (regenciesMatch) {
      const provCode = regenciesMatch[1];
      void loadCached(
        `regencies:${provCode}`,
        `regencies/${provCode}.json`,
        `regencies/${provCode.replace(/\./g, '')}.json`
      )
        .then((data) => sendJson(res, 200, { source: 'wilayah-indonesia', data }))
        .catch(() => sendJson(res, 502, { error: 'Gagal memuat daftar kota/kabupaten.', data: [] }));
      return;
    }

    const districtsMatch = pathname.match(/^\/api\/regions\/districts\/([0-9.]+)$/);
    if (districtsMatch) {
      const regCode = districtsMatch[1];
      void loadCached(
        `districts:${regCode}`,
        `districts/${regCode}.json`,
        `districts/${regCode.replace(/\./g, '')}.json`
      )
        .then((data) => sendJson(res, 200, { source: 'wilayah-indonesia', data }))
        .catch(() => sendJson(res, 502, { error: 'Gagal memuat daftar kecamatan.', data: [] }));
      return;
    }

    return next();
  };
}
