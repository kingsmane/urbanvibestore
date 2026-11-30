import type { IncomingMessage, ServerResponse } from 'http';
import {
  parseRajaOngkirEtd,
  type RajaOngkirDestination,
  type RajaOngkirRate,
  type ShippingRatesResponse,
  type ShippingStatusResponse,
} from '../src/lib/rajaongkir';

const DEFAULT_BASE_URL = 'https://rajaongkir.komerce.id/api/v1';
const DEFAULT_ORIGIN_POSTAL = '12160';
const DEFAULT_COURIERS = 'jne:jnt:sicepat:anteraja';
const MAX_BODY_BYTES = 64 * 1024;
const CACHE_TTL_MS = 5 * 60 * 1000;

export interface RajaOngkirEnvConfig {
  apiKey: string;
  originPostalCode: string;
  originId: string;
  baseUrl: string;
  couriers: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function mapRawDestination(item: Record<string, unknown>): RajaOngkirDestination | null {
  const id = Number(item.id);
  if (!Number.isFinite(id) || id <= 0) return null;
  return {
    id,
    label: String(item.label ?? ''),
    provinceName: String(item.province_name ?? ''),
    cityName: String(item.city_name ?? ''),
    districtName: String(item.district_name ?? ''),
    subdistrictName: String(item.subdistrict_name ?? ''),
    zipCode: String(item.zip_code ?? ''),
  };
}

export function createRajaOngkirMiddleware(getConfig: () => RajaOngkirEnvConfig) {
  const destinationCache = new Map<string, CacheEntry<RajaOngkirDestination[]>>();
  const rateCache = new Map<string, CacheEntry<RajaOngkirRate[]>>();

  const searchDestinations = async (
    cfg: RajaOngkirEnvConfig,
    search: string
  ): Promise<RajaOngkirDestination[]> => {
    const q = search.trim();
    if (!q) return [];
    const cacheKey = q.toLowerCase();
    const cached = destinationCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const baseUrl = (cfg.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    const url = `${baseUrl}/destination/domestic-destination?search=${encodeURIComponent(q)}&limit=10&offset=0`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { key: cfg.apiKey },
    });

    if (!res.ok) {
      throw new Error(`RajaOngkir destination error (${res.status})`);
    }

    const payload = (await res.json()) as { data?: Record<string, unknown>[] };
    const list = (Array.isArray(payload.data) ? payload.data : [])
      .map(mapRawDestination)
      .filter((d): d is RajaOngkirDestination => d !== null);

    destinationCache.set(cacheKey, { value: list, expiresAt: Date.now() + CACHE_TTL_MS });
    return list;
  };

  const resolveDestinationId = async (
    cfg: RajaOngkirEnvConfig,
    input: { destinationId?: number; destinationPostalCode?: string; destinationQuery?: string }
  ): Promise<number | null> => {
    if (input.destinationId && Number.isInteger(input.destinationId) && input.destinationId > 0) {
      return input.destinationId;
    }
    const query = (input.destinationPostalCode || input.destinationQuery || '').trim();
    if (!query) return null;
    const matches = await searchDestinations(cfg, query);
    return matches[0]?.id ?? null;
  };

  const resolveOriginId = async (cfg: RajaOngkirEnvConfig): Promise<number | null> => {
    const rawId = Number(cfg.originId);
    if (Number.isInteger(rawId) && rawId > 0) return rawId;
    const postal = cfg.originPostalCode || DEFAULT_ORIGIN_POSTAL;
    const matches = await searchDestinations(cfg, postal);
    return matches[0]?.id ?? null;
  };

  const calculateRates = async (
    cfg: RajaOngkirEnvConfig,
    originId: number,
    destinationId: number,
    weightGrams: number,
    couriers: string
  ): Promise<RajaOngkirRate[]> => {
    const cacheKey = `${originId}:${destinationId}:${weightGrams}:${couriers}`;
    const cached = rateCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const baseUrl = (cfg.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
    const form = new URLSearchParams({
      origin: String(originId),
      destination: String(destinationId),
      weight: String(Math.max(100, Math.round(weightGrams))),
      courier: couriers,
      price: 'lowest',
    });

    const res = await fetch(`${baseUrl}/calculate/domestic-cost`, {
      method: 'POST',
      headers: {
        key: cfg.apiKey,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    if (!res.ok) {
      throw new Error(`RajaOngkir cost error (${res.status})`);
    }

    const payload = (await res.json()) as {
      data?: {
        name?: string;
        code?: string;
        service?: string;
        description?: string;
        cost?: number;
        etd?: string;
      }[];
    };

    const rates: RajaOngkirRate[] = (Array.isArray(payload.data) ? payload.data : [])
      .filter((item) => typeof item.cost === 'number' && item.cost >= 0)
      .map((item) => {
        const code = String(item.code ?? 'kurir').toLowerCase().trim();
        const service = String(item.service ?? 'REG').trim();
        const eta = parseRajaOngkirEtd(item.etd);
        return {
          id: `${code}_${service.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          courierCode: code,
          courierName: String(item.name ?? code.toUpperCase()).trim(),
          service,
          description: String(item.description ?? '').trim(),
          cost: Math.round(Number(item.cost)),
          etd: String(item.etd ?? '').trim() || `${eta.min}-${eta.max} hari`,
          etaMinDays: eta.min,
          etaMaxDays: eta.max,
        };
      })
      .sort((a, b) => a.cost - b.cost);

    rateCache.set(cacheKey, { value: rates, expiresAt: Date.now() + CACHE_TTL_MS });
    return rates;
  };

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url || '';
    const parsedUrl = new URL(rawUrl, 'http://localhost');

    if (parsedUrl.pathname === '/api/shipping/status' && req.method === 'GET') {
      const cfg = getConfig();
      const configured = Boolean(cfg.apiKey.trim());
      const body: ShippingStatusResponse = {
        configured,
        mode: configured ? 'rajaongkir' : 'flat',
        originPostalCode: cfg.originPostalCode || DEFAULT_ORIGIN_POSTAL,
        provider: 'RajaOngkir (Komerce V2)',
      };
      sendJson(res, 200, body);
      return;
    }

    if (parsedUrl.pathname === '/api/shipping/destination' && req.method === 'GET') {
      const cfg = getConfig();
      if (!cfg.apiKey.trim()) {
        sendJson(res, 200, { configured: false, results: [] });
        return;
      }
      const search = parsedUrl.searchParams.get('search') ?? '';
      void searchDestinations(cfg, search)
        .then((results) => sendJson(res, 200, { configured: true, results }))
        .catch((err) =>
          sendJson(res, 502, {
            configured: true,
            results: [],
            error: err instanceof Error ? err.message : 'Gagal mencari lokasi RajaOngkir.',
          })
        );
      return;
    }

    if (parsedUrl.pathname !== '/api/shipping/rates' || req.method !== 'POST') {
      return next();
    }

    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        sendJson(res, 413, { error: 'Permintaan terlalu besar.' });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      void (async () => {
        const cfg = getConfig();
        const originPostalCode = cfg.originPostalCode || DEFAULT_ORIGIN_POSTAL;
        const configured = Boolean(cfg.apiKey.trim());

        let parsedBody: {
          destinationId?: number;
          destinationPostalCode?: string;
          destinationQuery?: string;
          weightGrams?: number;
          couriers?: string;
        } = {};

        try {
          parsedBody = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        } catch {
          sendJson(res, 400, { error: 'Format JSON tidak valid.' });
          return;
        }

        const weightGrams = Math.max(100, Number(parsedBody.weightGrams) || 1000);

        if (!configured) {
          const fallback: ShippingRatesResponse = {
            configured: false,
            mode: 'flat',
            originPostalCode,
            weightGrams,
            rates: [],
          };
          sendJson(res, 200, fallback);
          return;
        }

        try {
          const [originId, destinationId] = await Promise.all([
            resolveOriginId(cfg),
            resolveDestinationId(cfg, parsedBody),
          ]);

          if (!originId || !destinationId) {
            sendJson(res, 200, {
              configured: true,
              mode: 'rajaongkir',
              originPostalCode,
              weightGrams,
              rates: [],
              error: 'Kode pos / kecamatan tujuan belum ditemukan di RajaOngkir.',
            } satisfies ShippingRatesResponse);
            return;
          }

          const rates = await calculateRates(
            cfg,
            originId,
            destinationId,
            weightGrams,
            parsedBody.couriers || cfg.couriers || DEFAULT_COURIERS
          );

          sendJson(res, 200, {
            configured: true,
            mode: 'rajaongkir',
            originPostalCode,
            weightGrams,
            rates,
          } satisfies ShippingRatesResponse);
        } catch (err) {
          sendJson(res, 200, {
            configured: true,
            mode: 'flat',
            originPostalCode,
            weightGrams,
            rates: [],
            error:
              err instanceof Error
                ? err.message
                : 'Gagal mengambil tarif RajaOngkir; menggunakan tarif flat toko.',
          } satisfies ShippingRatesResponse);
        }
      })();
    });
  };
}
