import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Product } from '../../data/storeData';
import {
  buildCatalogContext,
  CS_CHAT_LIMIT,
  formatResetTime,
  getCsClientKey,
  readLocalQuota,
  recordLocalChatUsage,
  sanitizeAiReply,
  saveLocalQuota,
  type CsChatMessage,
  type CsQuotaState,
} from '../../lib/csChat';

interface CustomerServiceWidgetProps {
  products: Product[];
  userId?: string | null;
  userName?: string | null;
}

const QUICK_PROMPTS = [
  'Bantu hitung size untuk TB 172 cm, BB 68 kg',
  'Rekomendasi outfit kasual pria yang stoknya ready',
  'Info ongkir, pengiriman, dan penukaran ukuran',
];

const formatTime = (ts: number): string =>
  new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

/** Render pesan AI dengan paragraf & daftar yang bersih dan rapi tanpa simbol aneh. */
const FormattedReply: React.FC<{ text: string }> = ({ text }) => {
  const clean = sanitizeAiReply(text);
  const blocks = clean.split(/\n{2,}/).filter(Boolean);

  return (
    <div className="space-y-2 leading-relaxed">
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').filter((l) => l.trim().length > 0);
        const isList = lines.length > 1 && lines.every((l) => /^(-|\d+\.)\s+/.test(l.trim()));

        if (isList) {
          return (
            <ul key={bIdx} className="space-y-1 pl-0.5">
              {lines.map((line, lIdx) => {
                const trimmed = line.trim();
                const isDash = trimmed.startsWith('- ');
                return (
                  <li key={lIdx} className="flex items-start gap-2">
                    <span className="text-secondary font-bold shrink-0">
                      {isDash ? '–' : trimmed.split(/\s+/)[0]}
                    </span>
                    <span>{isDash ? trimmed.slice(2) : trimmed.replace(/^\d+\.\s+/, '')}</span>
                  </li>
                );
              })}
            </ul>
          );
        }

        return (
          <p key={bIdx} className="whitespace-pre-line">
            {lines.join('\n')}
          </p>
        );
      })}
    </div>
  );
};

export const CustomerServiceWidget: React.FC<CustomerServiceWidgetProps> = ({
  products,
  userId,
  userName,
}) => {
  const clientKey = useMemo(() => getCsClientKey(userId), [userId]);
  const catalogContext = useMemo(() => buildCatalogContext(products), [products]);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quota, setQuota] = useState<CsQuotaState>(() => readLocalQuota(clientKey));

  const greetingText = userName?.trim()
    ? `Halo ${userName.trim()}, saya Stylist & Customer Service UrbanStore. Ada yang bisa saya bantu untuk rekomendasi ukuran (TB/BB), pilihan produk, atau info pengiriman?`
    : 'Halo, selamat datang di UrbanStore. Saya Stylist & Customer Service siap membantu rekomendasi ukuran dari TB/BB, padu padan produk katalog, hingga info pengiriman.';

  const [messages, setMessages] = useState<CsChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: greetingText,
      createdAt: Date.now(),
    },
  ]);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Sinkronkan kuota lokal + server ketika userId/guest berubah atau jendela dibuka
  useEffect(() => {
    setQuota(readLocalQuota(clientKey));
  }, [clientKey]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const syncQuota = async () => {
      try {
        const res = await fetch(`/api/cs-chat/quota?clientKey=${encodeURIComponent(clientKey)}`);
        if (!res.ok) return;
        const payload = (await res.json()) as { quota?: CsQuotaState };
        if (active && payload.quota) {
          saveLocalQuota(clientKey, payload.quota);
          setQuota(payload.quota);
        }
      } catch {
        /* tetap gunakan kuota lokal bila offline/test */
      }
    };
    void syncQuota();
    window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      active = false;
    };
  }, [open, clientKey]);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, open]);

  const isExhausted = quota.remaining <= 0;

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const latestLocalQuota = readLocalQuota(clientKey);
    if (latestLocalQuota.remaining <= 0) {
      setQuota(latestLocalQuota);
      setError('Batas maksimal 5 chat per 24 jam telah tercapai.');
      return;
    }

    const userMsg: CsChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      createdAt: Date.now(),
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setError(null);
    setSending(true);

    try {
      const response = await fetch('/api/cs-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          clientKey,
          history: historyPayload,
          catalog: catalogContext,
        }),
      });

      const payload = (await response.json()) as {
        reply?: string;
        error?: string;
        quota?: CsQuotaState;
      };

      if (payload.quota) {
        saveLocalQuota(clientKey, payload.quota);
        setQuota(payload.quota);
      }

      if (!response.ok || !payload.reply) {
        setError(payload.error || 'Maaf, asisten sedang sibuk. Silakan coba beberapa saat lagi.');
        return;
      }

      if (!payload.quota) {
        const updated = recordLocalChatUsage(clientKey);
        setQuota(updated);
      }

      const aiMsg: CsChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: sanitizeAiReply(payload.reply),
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      setError('Tidak dapat terhubung ke layanan Customer Service AI. Periksa koneksi Anda.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50 flex flex-col items-end gap-3">
      {/* Chat Window */}
      {open && (
        <section
          role="dialog"
          aria-label="Customer Service & Stylist AI UrbanStore"
          className="w-[calc(100vw-2rem)] sm:w-[390px] h-[530px] max-h-[75vh] bg-canvas-base border border-border-strong shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <header className="bg-primary text-on-primary px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 bg-badge-promo text-text-on-accent flex items-center justify-center shrink-0">
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                  support_agent
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="font-headline-sm text-body-md uppercase tracking-tight font-bold truncate">
                    UrbanStore Stylist AI
                  </h2>
                  <span className="w-2 h-2 rounded-full bg-badge-promo shrink-0" aria-hidden="true" />
                </div>
                <p className="font-label-sm text-[11px] text-inverse-primary truncate">
                  CS Resmi &amp; Konsultasi Ukuran
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-2 py-0.5 font-label-caps text-[10px] uppercase font-bold ${
                  isExhausted
                    ? 'bg-error-container text-on-error-container'
                    : 'bg-primary-container text-badge-promo border border-badge-promo/40'
                }`}
              >
                Sisa {quota.remaining}/{CS_CHAT_LIMIT}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup jendela chat AI"
                className="w-8 h-8 flex items-center justify-center text-inverse-primary hover:text-badge-promo cursor-pointer transition-colors"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>
          </header>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto bg-surface-subtle p-4 space-y-3">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[86%] px-3.5 py-2.5 font-body-sm text-body-sm ${
                      isUser
                        ? 'bg-primary text-on-primary'
                        : 'bg-canvas-base text-on-surface border border-border-hairline'
                    }`}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>
                    ) : (
                      <FormattedReply text={msg.text} />
                    )}
                  </div>
                  <span className="font-label-sm text-[10px] text-outline mt-1 px-0.5">
                    {isUser ? 'Anda' : 'Stylist UrbanStore'} • {formatTime(msg.createdAt)}
                  </span>
                </div>
              );
            })}

            {/* Quick Starter Chips (muncul sebelum user mengirim chat pertama di sesi ini) */}
            {messages.length === 1 && !isExhausted && !sending && (
              <div className="pt-1 space-y-1.5">
                <p className="font-label-caps text-[10px] uppercase tracking-wider text-outline">
                  Pertanyaan Cepat
                </p>
                <div className="flex flex-col gap-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendMessage(prompt)}
                      className="text-left px-3 py-2 bg-canvas-base border border-border-hairline hover:border-border-strong hover:bg-surface-muted font-body-sm text-body-sm text-primary transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Typing Indicator */}
            {sending && (
              <div className="flex items-start">
                <div
                  role="status"
                  className="px-3.5 py-2.5 bg-canvas-base border border-border-hairline font-body-sm text-body-sm text-outline flex items-center gap-2"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  <span>Stylist sedang menyiapkan jawaban…</span>
                </div>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="px-3 py-2 bg-error-container text-on-error-container font-body-sm text-body-sm"
              >
                {error}
              </p>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Footer Input / Quota Notice */}
          <div className="bg-canvas-base border-t border-border-hairline p-3 shrink-0 space-y-2">
            {isExhausted ? (
              <div
                role="status"
                className="bg-surface-subtle border border-border-hairline px-3 py-2.5 text-center space-y-1"
              >
                <p className="font-label-caps text-label-caps uppercase font-bold text-primary">
                  Kuota 5 Chat / 24 Jam Habis
                </p>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  {quota.resetAt
                    ? `Kuota akan direset otomatis pada ${formatResetTime(quota.resetAt)}.`
                    : 'Kuota akan direset otomatis 24 jam sejak chat pertama Anda.'}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  maxLength={600}
                  disabled={sending}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Tanya ukuran (TB/BB), stok, atau outfit…"
                  aria-label="Tulis pesan untuk CS AI UrbanStore"
                  className="flex-1 bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm text-on-surface placeholder:text-outline outline-none focus:bg-canvas-base focus:border-border-strong"
                />
                <button
                  type="submit"
                  disabled={sending || input.trim().length === 0}
                  aria-label="Kirim pesan"
                  className="px-3.5 py-2 bg-primary text-on-primary hover:bg-badge-promo hover:text-text-on-accent disabled:opacity-40 font-label-caps text-label-caps uppercase font-bold cursor-pointer transition-colors flex items-center justify-center shrink-0"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                    send
                  </span>
                </button>
              </form>
            )}
            <div className="flex items-center justify-between font-label-sm text-[10px] text-outline">
              <span>Maks. {CS_CHAT_LIMIT} chat / 24 jam sejak chat pertama</span>
              {quota.resetAt && !isExhausted && <span>Reset: {formatResetTime(quota.resetAt)}</span>}
            </div>
          </div>
        </section>
      )}

      {/* Floating Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? 'Tutup Customer Service AI' : 'Buka Customer Service AI'}
        className="group flex items-center gap-2.5 bg-primary text-on-primary hover:bg-badge-promo hover:text-text-on-accent border border-border-strong px-4 py-3 shadow-lg transition-colors cursor-pointer"
      >
        <span className="relative flex items-center justify-center">
          <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
            {open ? 'close' : 'chat'}
          </span>
          {!open && (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-badge-promo border border-primary group-hover:bg-primary"
            />
          )}
        </span>
        <span className="font-label-caps text-label-caps uppercase tracking-wider font-bold">
          {open ? 'Tutup Chat' : 'CS & Stylist AI'}
        </span>
      </button>
    </div>
  );
};
