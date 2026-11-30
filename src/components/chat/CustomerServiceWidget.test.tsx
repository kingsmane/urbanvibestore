import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRODUCTS } from '../../data/storeData';
import { CS_WINDOW_MS } from '../../lib/csChat';
import { CustomerServiceWidget } from './CustomerServiceWidget';

describe('CustomerServiceWidget', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('guest dapat membuka jendela chat, mengirim pesan, dan menerima balasan bersih tanpa bintang', async () => {
    const user = userEvent.setup();
    const now = Date.now();

    globalThis.fetch = vi.fn(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/cs-chat/quota')) {
        return new Response(
          JSON.stringify({
            quota: { used: 0, limit: 5, remaining: 5, firstChatAt: null, resetAt: null },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          reply: '**Halo!** Untuk TB 172 cm dan BB 68 kg, kami sarankan:\n* Atasan: **Size L**\n* Produk ready: Oversized Heavyweight Tee - Charcoal.',
          quota: {
            used: 1,
            limit: 5,
            remaining: 4,
            firstChatAt: now,
            resetAt: now + CS_WINDOW_MS,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    render(<CustomerServiceWidget products={PRODUCTS} />);

    // Guest klik floating button tanpa login
    await user.click(screen.getByRole('button', { name: 'Buka Customer Service AI' }));
    expect(
      screen.getByRole('dialog', { name: 'Customer Service & Stylist AI UrbanStore' })
    ).toBeInTheDocument();
    expect(screen.getByText('Sisa 5/5')).toBeInTheDocument();

    await user.type(
      screen.getByLabelText('Tulis pesan untuk CS AI UrbanStore'),
      'TB 172 cm BB 68 kg cocok size apa?'
    );
    await user.click(screen.getByRole('button', { name: 'Kirim pesan' }));

    await waitFor(() => {
      expect(screen.getByText(/Atasan: Size L/)).toBeInTheDocument();
    });
    expect(screen.queryByText(/\*/)).toBeNull();
    expect(screen.getByText('Sisa 4/5')).toBeInTheDocument();
  });

  it('menampilkan status kuota habis dan menonaktifkan input setelah 5 chat', async () => {
    const user = userEvent.setup();
    const now = Date.now();

    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          quota: {
            used: 5,
            limit: 5,
            remaining: 0,
            firstChatAt: now,
            resetAt: now + CS_WINDOW_MS,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as typeof fetch;

    render(<CustomerServiceWidget products={PRODUCTS} userId="user-test-1" />);
    await user.click(screen.getByRole('button', { name: 'Buka Customer Service AI' }));

    expect(await screen.findByText('Kuota 5 Chat / 24 Jam Habis')).toBeInTheDocument();
    expect(screen.queryByLabelText('Tulis pesan untuk CS AI UrbanStore')).toBeNull();
  });
});
