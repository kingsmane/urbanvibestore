import { beforeEach, describe, expect, it } from 'vitest';
import {
  CS_CHAT_LIMIT,
  CS_WINDOW_MS,
  computeSizeHintFromMessage,
  normalizeQuota,
  readLocalQuota,
  recordLocalChatUsage,
  sanitizeAiReply,
} from './csChat';

describe('sanitizeAiReply', () => {
  it('menghapus seluruh tanda bintang, heading markdown, dan backtick', () => {
    const dirty = [
      '### Rekomendasi Outfit UrbanStore',
      '**Oversized Heavyweight Tee** sangat cocok untuk Anda.',
      '* Warna: `Charcoal Black`',
      '* Harga: **Rp 249.000**',
      '__Catatan__: *Stok ukuran L tersedia*.',
    ].join('\n');

    const clean = sanitizeAiReply(dirty);
    expect(clean).not.toContain('*');
    expect(clean).not.toContain('#');
    expect(clean).not.toContain('`');
    expect(clean).not.toContain('__');
    expect(clean).toContain('Rekomendasi Outfit UrbanStore');
    expect(clean).toContain('- Warna: Charcoal Black');
    expect(clean).toContain('- Harga: Rp 249.000');
  });
});

describe('kuota 5 chat per 24 jam sejak chat pertama', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('menghitung kuota sejak chat pertama dan mereset setelah 24 jam', () => {
    const t0 = 1_700_000_000_000;
    const key = 'guest:abc12345';

    let state = readLocalQuota(key, t0);
    expect(state.remaining).toBe(CS_CHAT_LIMIT);
    expect(state.firstChatAt).toBeNull();

    // 5 chat dalam rentang waktu 2 jam -> semua memakai firstChatAt = t0
    for (let i = 1; i <= CS_CHAT_LIMIT; i += 1) {
      state = recordLocalChatUsage(key, t0 + i * 1000);
      expect(state.used).toBe(i);
      expect(state.remaining).toBe(CS_CHAT_LIMIT - i);
      expect(state.firstChatAt).toBe(t0 + 1000);
      expect(state.resetAt).toBe(t0 + 1000 + CS_WINDOW_MS);
    }

    // Chat ke-6 sebelum 24 jam tetap tertahan di 0 sisa
    const blocked = recordLocalChatUsage(key, t0 + CS_WINDOW_MS - 5000);
    expect(blocked.remaining).toBe(0);
    expect(blocked.used).toBe(CS_CHAT_LIMIT);

    // Tepat 24 jam setelah chat pertama -> reset penuh ke 5
    const reset = readLocalQuota(key, t0 + 1000 + CS_WINDOW_MS);
    expect(reset.used).toBe(0);
    expect(reset.remaining).toBe(CS_CHAT_LIMIT);
    expect(reset.firstChatAt).toBeNull();
  });

  it('memisahkan kuota antara guest dan user yang login', () => {
    const t0 = 1_700_000_000_000;
    recordLocalChatUsage('guest:tamu-1', t0);
    recordLocalChatUsage('guest:tamu-1', t0 + 1000);

    expect(readLocalQuota('guest:tamu-1', t0 + 2000).remaining).toBe(3);
    expect(readLocalQuota('user:cust-1', t0 + 2000).remaining).toBe(5);
  });

  it('normalizeQuota mengembalikan reset penuh bila melewati 24 jam', () => {
    const t0 = 1_700_000_000_000;
    const expired = normalizeQuota({ firstChatAt: t0, used: 5 }, t0 + CS_WINDOW_MS + 1);
    expect(expired.remaining).toBe(5);
    expect(expired.used).toBe(0);
  });
});

describe('computeSizeHintFromMessage', () => {
  it('mendeteksi TB dan BB lalu menghitung rekomendasi ukuran UrbanStore', () => {
    const hint = computeSizeHintFromMessage('Halo, TB saya 172 cm dan BB 68 kg, cocok size apa?');
    expect(hint).toContain('TB 172 cm, BB 68 kg');
    expect(hint).toContain('Atasan L');
    expect(hint).toContain('Bawahan Size 31');
  });

  it('mengembalikan null jika TB/BB tidak lengkap', () => {
    expect(computeSizeHintFromMessage('Rekomendasi kaos hitam dong')).toBeNull();
  });
});
