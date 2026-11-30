import fs from 'fs';
import os from 'os';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import {
  CS_CHAT_LIMIT,
  CS_WINDOW_MS,
  computeSizeHintFromMessage,
  normalizeQuota,
  sanitizeAiReply,
  type CatalogSummaryItem,
  type CsQuotaState,
} from '../src/lib/csChat';

const GEMINI_MODELS = [
  'gemini-flash-lite-latest',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
];
const MAX_BODY_BYTES = 256 * 1024;
const QUOTA_STORE_FILE = path.join(os.tmpdir(), 'urbanstore-cs-quota-v1.json');

interface QuotaRecord {
  firstChatAt: number;
  used: number;
}

type QuotaStore = Record<string, QuotaRecord>;

function loadQuotaStore(): QuotaStore {
  try {
    if (!fs.existsSync(QUOTA_STORE_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(QUOTA_STORE_FILE, 'utf8')) as QuotaStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveQuotaStore(store: QuotaStore): void {
  try {
    const now = Date.now();
    const pruned: QuotaStore = {};
    for (const [k, v] of Object.entries(store)) {
      if (v && typeof v.firstChatAt === 'number' && now - v.firstChatAt < CS_WINDOW_MS) {
        pruned[k] = v;
      }
    }
    fs.writeFileSync(QUOTA_STORE_FILE, JSON.stringify(pruned), 'utf8');
  } catch {
    /* abaikan bila tmpdir tidak bisa ditulis */
  }
}

function resolveQuotaKey(req: IncomingMessage, rawClientKey?: string): string {
  const clean = (rawClientKey ?? '').trim();
  if (/^(user|guest):[a-zA-Z0-9_-]{3,80}$/.test(clean)) {
    return clean;
  }
  const forwarded = req.headers['x-forwarded-for'];
  const ip =
    (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]) ||
    req.socket?.remoteAddress ||
    'local';
  return `ip:${ip.trim()}`;
}

function getServerQuota(store: QuotaStore, key: string, now = Date.now()): CsQuotaState {
  const rec = store[key] ?? null;
  const state = normalizeQuota(rec, now);
  if (state.used === 0 && store[key]) {
    delete store[key];
    saveQuotaStore(store);
  }
  return state;
}

function consumeServerQuota(store: QuotaStore, key: string, now = Date.now()): CsQuotaState {
  const current = getServerQuota(store, key, now);
  const firstChatAt = current.firstChatAt ?? now;
  const nextCount = Math.min(CS_CHAT_LIMIT, current.used + 1);
  store[key] = { firstChatAt, used: nextCount };
  saveQuotaStore(store);
  return normalizeQuota(store[key], now);
}

function buildSystemInstruction(catalog: CatalogSummaryItem[], sizeHint: string | null): string {
  const catalogLines =
    catalog.length === 0
      ? 'Saat ini belum ada produk aktif di katalog.'
      : catalog
          .map((p) => {
            const priceText = p.originalPrice
              ? `Rp ${p.price.toLocaleString('id-ID')} (harga normal Rp ${p.originalPrice.toLocaleString('id-ID')})`
              : `Rp ${p.price.toLocaleString('id-ID')}`;
            const sizeText = p.sizes
              .map((s) => `${s.code}: stok ${s.stock} (${s.status})`)
              .join(', ');
            const colorText = p.colors.join(', ') || '-';
            return [
              `- ${p.name} [SKU: ${p.sku}] | Kategori: ${p.category} (${p.subCategory || '-'}) | Harga: ${priceText} | Status: ${p.isSoldOut ? 'HABIS' : 'Tersedia'}`,
              `  Warna: ${colorText} | Ukuran & Stok: ${sizeText}`,
              `  Spesifikasi: ${p.specs.materialTag || '-'}, ${p.specs.density || '-'}, siluet ${p.specs.silhouette || '-'}. Catatan fit: ${p.specs.fitNote || '-'}`,
            ].join('\n');
          })
          .join('\n');

  return [
    'Kamu adalah asisten resmi Customer Service dan Personal Stylist UrbanStore (toko streetwear dan pakaian esensial minimalis Indonesia).',
    '',
    'ATURAN WAJIB:',
    '1. Peran kamu HANYA sebagai Customer Service dan Stylist UrbanStore. Kamu membantu pelanggan memilih produk, memadupadankan outfit dari katalog UrbanStore, menghitung rekomendasi ukuran berdasarkan tinggi badan (TB) dan berat badan (BB), serta menjawab pertanyaan seputar pengiriman, pembayaran, penukaran ukuran, dan cara belanja di UrbanStore.',
    '2. DILARANG KERAS menjawab pertanyaan apa pun di luar konteks UrbanStore (misalnya berita, politik, pemrograman, matematika umum, resep masakan, kesehatan, merek lain, atau obrolan umum). Jika ditanya di luar konteks UrbanStore, tolak dengan sopan dalam 1-2 kalimat singkat dan arahkan kembali ke layanan UrbanStore.',
    '3. DILARANG KERAS mengarang nama produk, varian warna, harga, ukuran, atau jumlah stok di luar DATA KATALOG AKTIF di bawah ini. Jika produk atau ukuran tidak ada atau stok 0, sampaikan dengan jujur dan tawarkan alternatif yang benar-benar tersedia di katalog.',
    '4. Gaya bahasa: ramah, sopan, hangat, profesional, langsung ke inti, dan tidak bertele-tele. Gunakan Bahasa Indonesia yang natural.',
    '5. Rumus resmi ukuran atasan UrbanStore: skor = (TB dalam cm x 0.4) + (BB dalam kg x 0.6). Skor < 96 = S, < 109 = M, < 122 = L, < 135 = XL, >= 135 = XXL. Jika pelanggan suka slim fit, turunkan 1 ukuran dari L/XL/XXL. Jika suka oversized, naikkan S menjadi M. Untuk bawahan/celana: BB < 58 kg = Size 27 (atau 26-28), 58-67 kg = Size 29 (atau 28-30), >= 68 kg = Size 31 (atau 30-34). Jika pelanggan belum menyebut TB atau BB saat tanya ukuran, tanyakan TB dan BB secara singkat.',
    '6. Info layanan UrbanStore: pesanan sebelum 15.00 WIB dikirim di hari kerja yang sama dari Hub Logistik Jakarta; gratis ongkir reguler se-Indonesia untuk subtotal minimal Rp 500.000; gratis penukaran ukuran atau retur dalam 7 hari kerja sejak paket diterima (tag utuh dan belum dicuci); pembayaran mendukung QRIS/E-Wallet, Virtual Account BCA, dan Kartu Kredit/Debit 3DS.',
    '7. ATURAN FORMAT PENULISAN (SANGAT PENTING):',
    '   - Tulis hanya dalam teks biasa yang bersih dan profesional.',
    '   - DILARANG KERAS menggunakan tanda bintang (* atau **), tanda pagar (#), backtick (`), garis bawah (_), atau simbol markdown apa pun.',
    '   - Gunakan paragraf singkat, baris baru yang rapi, serta daftar bernomor (1., 2., 3.) atau tanda strip (- ) bila menyebutkan beberapa item.',
    '',
    sizeHint ? `REFERENSI HITUNGAN UKURAN PELANGGAN SAAT INI:\n${sizeHint}\n` : '',
    'DATA KATALOG AKTIF URBANSTORE:',
    catalogLines,
  ]
    .filter(Boolean)
    .join('\n');
}

interface IncomingHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

async function callGemini(
  apiKey: string,
  systemInstruction: string,
  history: IncomingHistoryItem[],
  userMessage: string
): Promise<string> {
  const contents = [
    ...history.slice(-8).map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.text.slice(0, 1000) }],
    })),
    {
      role: 'user',
      parts: [{ text: userMessage }],
    },
  ];

  let lastError = 'Layanan AI sedang sibuk. Silakan coba beberapa saat lagi.';

  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 512,
        },
      }),
    });

    if (response.ok) {
      const payload = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const rawText = payload.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('\n')
        .trim();
      if (rawText) {
        return sanitizeAiReply(rawText);
      }
      lastError = 'Asisten belum dapat menyusun jawaban. Silakan ulangi pertanyaan Anda.';
      continue;
    }

    // Jika model tidak tersedia (404) atau quota/rate-limit (429/503), coba model fallback berikutnya.
    if ([404, 429, 503].includes(response.status)) {
      lastError =
        response.status === 429
          ? 'Antrean asisten AI sedang penuh. Silakan coba kembali sebentar lagi.'
          : 'Layanan AI sementara tidak tersedia. Silakan coba kembali.';
      continue;
    }

    lastError = 'Gagal terhubung ke layanan AI. Periksa konfigurasi API key Anda.';
    break;
  }

  throw new Error(lastError);
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

export function createCsChatMiddleware(getApiKey: () => string) {
  const store = loadQuotaStore();

  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url || '';
    const parsedUrl = new URL(rawUrl, 'http://localhost');

    if (parsedUrl.pathname === '/api/cs-chat/quota' && req.method === 'GET') {
      const clientKey = resolveQuotaKey(req, parsedUrl.searchParams.get('clientKey') ?? undefined);
      const quota = getServerQuota(store, clientKey);
      sendJson(res, 200, { quota });
      return;
    }

    if (parsedUrl.pathname !== '/api/cs-chat' || req.method !== 'POST') {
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
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
            message?: string;
            clientKey?: string;
            history?: IncomingHistoryItem[];
            catalog?: CatalogSummaryItem[];
          };

          const message = (body.message ?? '').trim();
          if (!message) {
            sendJson(res, 400, { error: 'Pesan tidak boleh kosong.' });
            return;
          }
          if (message.length > 600) {
            sendJson(res, 400, { error: 'Pesan maksimal 600 karakter.' });
            return;
          }

          const quotaKey = resolveQuotaKey(req, body.clientKey);
          const currentQuota = getServerQuota(store, quotaKey);
          if (currentQuota.remaining <= 0) {
            sendJson(res, 429, {
              error: 'Batas maksimal 5 chat per 24 jam telah tercapai. Kuota akan otomatis direset 24 jam sejak chat pertama Anda.',
              quota: currentQuota,
            });
            return;
          }

          const apiKey = getApiKey().trim();
          if (!apiKey) {
            sendJson(res, 503, {
              error: 'Layanan AI belum dikonfigurasi (CS_GEMINI_API_KEY belum diisi di .env).',
              quota: currentQuota,
            });
            return;
          }

          const catalog = Array.isArray(body.catalog) ? body.catalog.slice(0, 80) : [];
          const history = Array.isArray(body.history) ? body.history : [];
          const sizeHint = computeSizeHintFromMessage(message);
          const systemInstruction = buildSystemInstruction(catalog, sizeHint);

          const reply = await callGemini(apiKey, systemInstruction, history, message);
          const updatedQuota = consumeServerQuota(store, quotaKey);

          sendJson(res, 200, {
            reply,
            quota: updatedQuota,
          });
        } catch (err) {
          const msg =
            err instanceof Error && err.message
              ? err.message
              : 'Terjadi kendala saat memproses chat. Silakan coba lagi.';
          sendJson(res, 500, { error: msg });
        }
      })();
    });
  };
}
