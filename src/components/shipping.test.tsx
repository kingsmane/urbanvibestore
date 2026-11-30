import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { PRODUCTS } from '../data/storeData';
import { CUSTOMER } from '../test/memoryServices';
import { renderApp } from '../test/renderApp';

const tee = PRODUCTS.find((p) => p.id === 'prod-1')!;

const seedCart = (quantity: number) =>
  localStorage.setItem(
    `urbanstore_cart_v2:${CUSTOMER.id}`,
    JSON.stringify([
      {
        id: 'c1', productId: tee.id, sku: `${tee.sku}-M`, name: tee.shortName,
        price: tee.price, color: 'Chalk White', size: 'M', quantity, image: tee.image,
      },
    ])
  );

const placeOrder = async () => {
  const user = userEvent.setup();
  const app = renderApp({ path: '/checkout' });
  await screen.findByPlaceholderText('nama@email.com');
  await user.type(screen.getByPlaceholderText(/Nama jalan, nomor rumah/), 'Jl. Mawar No. 5 RT 2');
  await user.type(screen.getByPlaceholderText('12160'), '12345');
  await user.click(await screen.findByRole('button', { name: /Lanjut ke Pembayaran \(/ }));
  await waitFor(() => expect(app.state.orders).toHaveLength(1));
  return app.state.orders[0];
};

describe('gratis ongkir di checkout', () => {
  it('subtotal >= Rp 500.000 (3 x 249.000): ongkir reguler Rp 0 dan total konsisten', async () => {
    seedCart(3);
    const order = await placeOrder();
    expect(order.subtotal).toBe(747000);
    expect(order.shippingFee).toBe(0);
    expect(order.total).toBe(747000 + 0 + order.serviceFee);
  }, 30000);

  it('subtotal < Rp 500.000 (1 x 249.000): ongkir Rp 12.000', async () => {
    seedCart(1);
    const order = await placeOrder();
    expect(order.shippingFee).toBe(12000);
    expect(order.total).toBe(249000 + 12000 + order.serviceFee);
  }, 30000);

  it('ringkasan menampilkan petunjuk sisa belanja bila di bawah batas', async () => {
    seedCart(1);
    renderApp({ path: '/checkout' });
    expect(
      await screen.findByText(/Tambah Rp 251\.000 lagi untuk gratis ongkir reguler/)
    ).toBeInTheDocument();
  });

  it('tidak ada petunjuk dan tampil "Gratis" bila sudah memenuhi syarat', async () => {
    seedCart(3);
    renderApp({ path: '/checkout' });
    await screen.findByText('Penyelesaian Pesanan');
    expect(screen.queryByText(/lagi untuk gratis ongkir/)).toBeNull();
    expect((await screen.findAllByText('Gratis')).length).toBeGreaterThan(0);
  });

  it('menampilkan kurir baru yang ditambahkan ke layanan dan menghitung ongkir sesuai tarifnya', async () => {
    seedCart(1);
    const user = userEvent.setup();
    const app = renderApp({ path: '/checkout' });
    app.state.couriers.set('anteraja', {
      id: 'anteraja',
      name: 'AnterAja Same Day',
      tier: 'Same Day',
      baseCost: 22000,
      etaMinDays: 0,
      etaMaxDays: 0,
      freeShippingEligible: false,
      isActive: true,
      sortOrder: 4,
    });

    await screen.findByText('02. Opsi Ekspedisi');
    const courierRadio = await screen.findByText('AnterAja Same Day');
    expect(screen.getByText('Rp 22.000')).toBeInTheDocument();
    await user.click(courierRadio);

    await user.type(screen.getByPlaceholderText(/Nama jalan, nomor rumah/), 'Jl. Mawar No. 5 RT 2');
    await user.type(screen.getByPlaceholderText('12160'), '12345');
    await user.click(await screen.findByRole('button', { name: /Lanjut ke Pembayaran \(/ }));
    await waitFor(() => expect(app.state.orders).toHaveLength(1));
    expect(app.state.orders[0].courierName).toBe('AnterAja Same Day');
    expect(app.state.orders[0].shippingFee).toBe(22000);
  }, 30000);
});
