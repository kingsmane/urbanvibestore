import type { Product } from '../data/storeData';
import { computeRecommendedSize, recommendedBottomSize, type FitPreference } from './sizing';

export const CS_CHAT_LIMIT = 5;
export const CS_WINDOW_MS = 24 * 60 * 60 * 1000;

const GUEST_ID_KEY = 'urbanstore_cs_guest_id_v1';
const QUOTA_PREFIX = 'urbanstore_cs_quota_v1:';

export interface CsQuotaState {
  used: number;
  limit: number;
  remaining: number;
  firstChatAt: number | null;
  resetAt: number | null;
}

export interface CsChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
}

export interface CatalogSummaryItem {
  id: string;
  sku: string;
  name: string;
  shortName: string;
  category: string;
  subCategory: string;
  tagLabel: string;
  price: number;
  originalPrice?: number;
  isSoldOut: boolean;
  colors: string[];
  sizes: { code: string; stock: number; status: string }[];
  specs: {
    density: string;
    silhouette: string;
    materialTag: string;
    fitNote: string;
  };
}

/**
 * Membersihkan seluruh simbol markdown (*, **, #, `, _) atau karakter dekoratif aneh
 * agar jawaban AI selalu rapi, bersih, dan profesional.
 */
export function sanitizeAiReply(raw: string): string {
  if (!raw) return '';
  let text = raw.replace(/\r\n/g, '\n');

  // Hilangkan code fence & backtick
  text = text.replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, ''));
  text = text.replace(/`([^`]+)`/g, '$1');

  // Ubah bullet bintang/plus/bullet unicode di awal baris menjadi strip rapi "- "
  text = text.replace(/^[ \t]*[*•+][ \t]+/gm, '- ');

  // Hilangkan heading markdown (#, ##, ###)
  text = text.replace(/^[ \t]*#{1,6}[ \t]+/gm, '');

  // Hilangkan bold/italic markdown (**teks**, __teks__, *teks*)
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/\*([^*\n]+)\*/g, '$1');

  // Sapu sisa tanda bintang, tilde, atau simbol markdown yang tertinggal
  text = text.replace(/\*/g, '');
  text = text.replace(/~{2,}/g, '');

  // Rapikan spasi berlebih dan baris kosong bertumpuk
  text = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

/** Membuat atau mengambil ID unik guest untuk pemisahan kuota 24 jam. */
export function getOrCreateGuestId(): string {
  try {
    const existing = window.localStorage.getItem(GUEST_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `guest-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
        : `guest-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(GUEST_ID_KEY, generated);
    return generated;
  } catch {
    return 'guest-session';
  }
}

export function getCsClientKey(userId?: string | null): string {
  return userId ? `user:${userId}` : `guest:${getOrCreateGuestId()}`;
}

export function normalizeQuota(
  record: { firstChatAt: number | null; used: number } | null,
  now = Date.now()
): CsQuotaState {
  if (!record || !record.firstChatAt || record.used <= 0 || now - record.firstChatAt >= CS_WINDOW_MS) {
    return {
      used: 0,
      limit: CS_CHAT_LIMIT,
      remaining: CS_CHAT_LIMIT,
      firstChatAt: null,
      resetAt: null,
    };
  }
  const used = Math.min(CS_CHAT_LIMIT, Math.max(0, Math.floor(record.used)));
  return {
    used,
    limit: CS_CHAT_LIMIT,
    remaining: Math.max(0, CS_CHAT_LIMIT - used),
    firstChatAt: record.firstChatAt,
    resetAt: record.firstChatAt + CS_WINDOW_MS,
  };
}

export function readLocalQuota(clientKey: string, now = Date.now()): CsQuotaState {
  try {
    const raw = window.localStorage.getItem(`${QUOTA_PREFIX}${clientKey}`);
    if (!raw) return normalizeQuota(null, now);
    const parsed = JSON.parse(raw) as { firstChatAt?: number | null; used?: number };
    const state = normalizeQuota(
      { firstChatAt: parsed.firstChatAt ?? null, used: parsed.used ?? 0 },
      now
    );
    if (state.used === 0) {
      window.localStorage.removeItem(`${QUOTA_PREFIX}${clientKey}`);
    }
    return state;
  } catch {
    return normalizeQuota(null, now);
  }
}

export function saveLocalQuota(clientKey: string, quota: CsQuotaState): void {
  try {
    if (quota.used <= 0 || !quota.firstChatAt) {
      window.localStorage.removeItem(`${QUOTA_PREFIX}${clientKey}`);
      return;
    }
    window.localStorage.setItem(
      `${QUOTA_PREFIX}${clientKey}`,
      JSON.stringify({ firstChatAt: quota.firstChatAt, used: quota.used })
    );
  } catch {
    /* abaikan bila storage tidak tersedia */
  }
}

export function recordLocalChatUsage(clientKey: string, now = Date.now()): CsQuotaState {
  const current = readLocalQuota(clientKey, now);
  if (current.remaining <= 0) return current;
  const firstChatAt = current.firstChatAt ?? now;
  const next = normalizeQuota({ firstChatAt, used: current.used + 1 }, now);
  saveLocalQuota(clientKey, next);
  return next;
}

export function formatResetTime(resetAt: number | null): string {
  if (!resetAt) return '';
  return new Date(resetAt).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Ringkas katalog aktif untuk konteks AI agar tidak melebihi batas token & tetap akurat. */
export function buildCatalogContext(products: Product[]): CatalogSummaryItem[] {
  return products.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    shortName: p.shortName,
    category: p.category,
    subCategory: p.subCategory,
    tagLabel: p.tagLabel,
    price: p.price,
    originalPrice: p.originalPrice,
    isSoldOut: Boolean(p.isSoldOut || p.sizes.every((s) => s.stock <= 0)),
    colors: p.colors.map((c) => c.name),
    sizes: p.sizes.map((s) => ({
      code: s.code,
      stock: s.stock,
      status: s.statusLabel,
    })),
    specs: {
      density: p.specs.density,
      silhouette: p.specs.silhouette,
      materialTag: p.specs.materialTag,
      fitNote: p.specs.fitNote,
    },
  }));
}

/**
 * Deteksi TB (tinggi badan cm) dan BB (berat badan kg) dari pesan user,
 * lalu hitung rekomendasi ukuran resmi UrbanStore sebagai referensi pasti untuk AI.
 */
export function computeSizeHintFromMessage(message: string): string | null {
  const lower = message.toLowerCase();
  const tbMatch =
    lower.match(/(?:tb|tinggi(?:\s*badan)?)\s*[:=]?\s*(\d{3})\s*(?:cm)?/i) ||
    lower.match(/(\d{3})\s*cm/i);
  const bbMatch =
    lower.match(/(?:bb|berat(?:\s*badan)?)\s*[:=]?\s*(\d{2,3})\s*(?:kg)?/i) ||
    lower.match(/(\d{2,3})\s*kg/i);

  if (!tbMatch || !bbMatch) return null;
  const heightCm = Number(tbMatch[1]);
  const weightKg = Number(bbMatch[1]);
  if (heightCm < 130 || heightCm > 220 || weightKg < 30 || weightKg > 180) return null;

  let pref: FitPreference = 'regular';
  if (/\bslim\b|\bpas\b|\bfit\b/i.test(lower)) pref = 'slim';
  else if (/\boversize|\blonggar|\bboxy|\bloose/i.test(lower)) pref = 'oversized';

  const topRegular = computeRecommendedSize(heightCm, weightKg, 'regular');
  const topPref = computeRecommendedSize(heightCm, weightKg, pref);
  const bottom = recommendedBottomSize(weightKg);

  return `Hasil kalkulasi resmi UrbanStore untuk TB ${heightCm} cm, BB ${weightKg} kg (preferensi ${pref}): Atasan ${topPref} (reguler: ${topRegular}), Bawahan ${bottom}.`;
}
