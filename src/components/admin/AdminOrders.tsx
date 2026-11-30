import React, { useEffect, useMemo, useState } from 'react';
import { formatRupiah, OrderStatus } from '../../data/storeData';
import { ORDER_STATUS_LABEL } from '../../lib/orderStatus';
import { FALLBACK_PROVINCES, fetchProvinces, type RegionItem } from '../../lib/regions';
import { describeError } from '../../services/errors';
import { useServices } from '../../services/ServicesContext';
import type { AdminOrder } from '../../services/types';
import { formatDateTime, useAdminData } from './useAdminData';

const STATUS_FILTERS: ('SEMUA' | OrderStatus)[] = [
  'SEMUA',
  'PENDING_PAYMENT',
  'PAID',
  'PROCESSING',
  'IN_TRANSIT',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
  'REFUNDED',
];

const badgeClass = (status: OrderStatus) =>
  status === 'PENDING_PAYMENT'
    ? 'bg-badge-promo text-text-on-accent'
    : status === 'CANCELLED' || status === 'EXPIRED' || status === 'REFUNDED'
      ? 'bg-surface-muted text-on-surface-variant'
      : 'bg-primary text-on-primary';

const PAGE_SIZE = 20;

const csvCell = (val: string | number | undefined): string => {
  const str = String(val ?? '');
  return `"${str.replace(/"/g, '""')}"`;
};

const exportOrdersCsv = (orders: AdminOrder[]) => {
  const header = ['No. Pesanan', 'Tanggal', 'Penerima', 'Email', 'Total', 'Status', 'Kurir', 'Resi'];
  const rows = orders.map((o) => [
    o.orderNumber,
    o.createdAt,
    o.recipientName,
    o.recipientEmail,
    o.total,
    ORDER_STATUS_LABEL[o.status],
    o.courierName,
    o.trackingNumber ?? '',
  ]);
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pesanan-urbanstore-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

interface OrderActionsProps {
  order: AdminOrder;
  onDone: () => Promise<void>;
}

const OrderActions: React.FC<OrderActionsProps> = ({ order, onDone }) => {
  const { admin } = useServices();
  const [tracking, setTracking] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      await onDone();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const btn =
    'px-space-md py-2 font-label-caps text-label-caps uppercase font-bold disabled:opacity-60 cursor-pointer transition-colors';
  const primary = `${btn} bg-primary text-on-primary hover:bg-badge-promo hover:text-text-on-accent`;
  const danger = `${btn} bg-surface-muted text-error hover:bg-error-container`;

  const reasonOrDefault = () => cancelReason.trim() || 'Dibatalkan admin';

  return (
    <div className="bg-surface-subtle border border-border-hairline p-space-md space-y-space-sm">
      <p className="font-label-caps text-[11px] uppercase text-outline font-bold">
        Tindakan Pemenuhan Pesanan
      </p>
      <div className="flex flex-wrap items-center gap-space-sm">
        {order.status === 'PENDING_PAYMENT' && (
          <>
            <button type="button" disabled={busy} className={primary} onClick={() => run(() => admin.markOrderPaid(order.id))}>
              Tandai Lunas
            </button>
            <button type="button" disabled={busy} className={danger} onClick={() => run(() => admin.cancelOrder(order.id, reasonOrDefault()))}>
              Batalkan
            </button>
          </>
        )}
        {order.status === 'PAID' && (
          <>
            <button type="button" disabled={busy} className={primary} onClick={() => run(() => admin.updateFulfillment(order.id, 'processing'))}>
              Proses Pesanan
            </button>
            <button type="button" disabled={busy} className={danger} onClick={() => run(() => admin.cancelOrder(order.id, reasonOrDefault()))}>
              Batalkan &amp; Refund
            </button>
          </>
        )}
        {order.status === 'PROCESSING' && (
          <>
            <label className="flex items-center gap-space-xs">
              <span className="sr-only">Nomor resi</span>
              <input
                value={tracking}
                onChange={(e) => setTracking(e.target.value)}
                placeholder="Masukkan nomor resi…"
                aria-label="Nomor resi"
                className="bg-canvas-base border border-border-hairline px-3 py-2 font-body-sm text-body-sm outline-none focus:border-border-strong w-56"
              />
            </label>
            <button type="button" disabled={busy} className={primary} onClick={() => run(() => admin.updateFulfillment(order.id, 'shipped', tracking))}>
              Tandai Dikirim
            </button>
            <button type="button" disabled={busy} className={danger} onClick={() => run(() => admin.cancelOrder(order.id, reasonOrDefault()))}>
              Batalkan &amp; Refund
            </button>
          </>
        )}
        {order.status === 'IN_TRANSIT' && (
          <button type="button" disabled={busy} className={primary} onClick={() => run(() => admin.updateFulfillment(order.id, 'completed'))}>
            Tandai Selesai
          </button>
        )}
      </div>
      {['PENDING_PAYMENT', 'PAID', 'PROCESSING'].includes(order.status) && (
        <input
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Alasan pembatalan (opsional)"
          aria-label="Alasan pembatalan"
          className="bg-canvas-base border border-border-hairline px-3 py-2 font-body-sm text-body-sm outline-none focus:border-border-strong w-full max-w-md"
        />
      )}
      {error && (
        <p role="alert" className="font-body-sm text-body-sm text-error font-medium">
          {error}
        </p>
      )}
    </div>
  );
};

export const AdminOrders: React.FC = () => {
  const { admin } = useServices();
  const { data, loading, error, reload } = useAdminData(() => admin.listOrders());
  const [filter, setFilter] = useState<'SEMUA' | OrderStatus>('SEMUA');
  const [provinceFilter, setProvinceFilter] = useState('SEMUA');
  const [provinces, setProvinces] = useState<RegionItem[]>(FALLBACK_PROVINCES);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchProvinces().then((list) => {
      if (active && list.length > 0) setProvinces(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const orders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const prov = provinceFilter === 'SEMUA' ? '' : provinceFilter.toLowerCase();
    return (data ?? []).filter((o) => {
      if (filter !== 'SEMUA' && o.status !== filter) return false;
      if (prov && !o.shippingAddress.toLowerCase().includes(prov)) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.recipientName.toLowerCase().includes(q) ||
        o.recipientEmail.toLowerCase().includes(q) ||
        (o.trackingNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [data, filter, provinceFilter, search]);

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedOrders = orders.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-space-lg">
      <div className="flex flex-wrap items-end justify-between gap-space-sm">
        <div>
          <h1 className="font-headline-md text-headline-md uppercase tracking-tight text-primary">Pesanan</h1>
          <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
            Pantau pembayaran, proses pemenuhan, input nomor resi pengiriman, dan pembatalan pesanan.
          </p>
        </div>
        <button
          type="button"
          disabled={orders.length === 0}
          onClick={() => exportOrdersCsv(orders)}
          className="px-space-md py-2 border border-border-strong bg-canvas-base text-primary hover:bg-primary hover:text-on-primary disabled:opacity-40 font-label-caps text-label-caps uppercase font-bold cursor-pointer transition-colors"
        >
          Ekspor CSV
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-canvas-base border border-border-hairline p-space-md flex flex-wrap items-center justify-between gap-space-sm">
        <div className="flex flex-wrap items-center gap-space-sm flex-1">
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari no. pesanan, penerima, resi…"
            aria-label="Cari pesanan"
            className="bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm outline-none focus:bg-canvas-base focus:border-border-strong w-full sm:w-72"
          />
          <label className="flex items-center gap-space-xs font-label-caps text-label-caps uppercase text-on-surface-variant">
            <span>Status</span>
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value as typeof filter);
                setPage(1);
              }}
              className="bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm normal-case outline-none focus:border-border-strong"
            >
              {STATUS_FILTERS.map((s) => (
                <option key={s} value={s}>
                  {s === 'SEMUA' ? 'Semua status' : ORDER_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-space-xs font-label-caps text-label-caps uppercase text-on-surface-variant">
            <span>Provinsi</span>
            <select
              value={provinceFilter}
              onChange={(e) => {
                setProvinceFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter provinsi pesanan"
              className="bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm normal-case outline-none focus:border-border-strong"
            >
              <option value="SEMUA">Semua provinsi</option>
              {provinces.map((p) => (
                <option key={p.code} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <span className="font-label-caps text-label-caps uppercase text-outline">
          {orders.length} pesanan
        </span>
      </div>

      {loading && <p role="status" className="text-outline">Memuat pesanan…</p>}
      {error && <p role="alert" className="text-error">{error}</p>}
      {!loading && !error && orders.length === 0 && (
        <div className="bg-canvas-base border border-border-hairline p-space-lg text-center text-on-surface-variant">
          Tidak ada pesanan untuk filter ini.
        </div>
      )}

      <ul className="space-y-space-sm">
        {pagedOrders.map((o) => {
          const open = openId === o.id;
          return (
            <li key={o.id} className="bg-canvas-base border border-border-hairline">
              <button
                type="button"
                onClick={() => setOpenId(open ? null : o.id)}
                aria-expanded={open}
                className="w-full text-left p-space-md grid grid-cols-2 md:grid-cols-12 gap-space-sm items-center hover:bg-surface-subtle/60 transition-colors cursor-pointer"
              >
                <span className="md:col-span-3 font-label-caps text-label-caps uppercase font-bold text-primary">
                  {o.orderNumber}
                </span>
                <span className="md:col-span-2 font-body-sm text-body-sm text-on-surface-variant">
                  {formatDateTime(o.createdAt)}
                </span>
                <span className="md:col-span-3 font-body-md text-body-md truncate">{o.recipientName}</span>
                <span className="md:col-span-2 font-price-display text-body-md font-bold">
                  {formatRupiah(o.total)}
                </span>
                <span className="md:col-span-2 flex items-center justify-between gap-2">
                  <span className={`px-2.5 py-1 font-label-caps text-[11px] uppercase font-bold ${badgeClass(o.status)}`}>
                    {ORDER_STATUS_LABEL[o.status]}
                  </span>
                  <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-outline">
                    {open ? 'expand_less' : 'expand_more'}
                  </span>
                </span>
              </button>

              {open && (
                <div className="border-t border-border-hairline p-space-md space-y-space-md">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                    <div className="bg-surface-subtle border border-border-hairline p-space-sm">
                      <h3 className="font-label-caps text-[11px] uppercase text-outline font-bold mb-1">Penerima</h3>
                      <p className="font-body-md text-body-md font-medium">{o.recipientName} • {o.recipientPhone}</p>
                      <p className="font-body-sm text-body-sm text-on-surface-variant">{o.recipientEmail}</p>
                      <p className="font-body-sm text-body-sm mt-1">{o.shippingAddress}</p>
                    </div>
                    <div className="bg-surface-subtle border border-border-hairline p-space-sm">
                      <h3 className="font-label-caps text-[11px] uppercase text-outline font-bold mb-1">
                        Pembayaran &amp; Pengiriman
                      </h3>
                      <p className="font-body-md text-body-md font-medium">
                        {o.paymentMethod}{o.vaNumber ? ` • VA ${o.vaNumber}` : ''}
                      </p>
                      <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                        {o.courierName}{o.trackingNumber ? ` • Resi ${o.trackingNumber}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full font-body-sm text-body-sm">
                      <thead>
                        <tr className="text-left text-outline font-label-caps text-label-caps uppercase border-b border-border-hairline">
                          <th className="py-2">Item</th>
                          <th className="py-2">Ukuran / Warna</th>
                          <th className="py-2 text-right">Qty</th>
                          <th className="py-2 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {o.items.map((i, idx) => (
                          <tr key={`${i.sku}-${idx}`} className="border-b border-border-hairline last:border-0">
                            <td className="py-2 font-medium">{i.name}</td>
                            <td className="py-2 text-on-surface-variant">{i.size} / {i.color}</td>
                            <td className="py-2 text-right">{i.quantity}</td>
                            <td className="py-2 text-right font-medium">{formatRupiah(i.price * i.quantity)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <dl className="grid grid-cols-2 max-w-xs ml-auto gap-x-space-md gap-y-1 font-body-sm text-body-sm pt-2 border-t border-border-hairline">
                    <dt className="text-on-surface-variant">Subtotal</dt>
                    <dd className="text-right">{formatRupiah(o.subtotal)}</dd>
                    <dt className="text-on-surface-variant">Ongkir</dt>
                    <dd className="text-right">{formatRupiah(o.shippingFee)}</dd>
                    <dt className="text-on-surface-variant">Biaya layanan</dt>
                    <dd className="text-right">{formatRupiah(o.serviceFee)}</dd>
                    {o.discount > 0 && (
                      <>
                        <dt className="text-secondary">Diskon {o.voucherCode}</dt>
                        <dd className="text-right text-secondary">-{formatRupiah(o.discount)}</dd>
                      </>
                    )}
                    <dt className="font-bold text-primary pt-1 border-t border-border-hairline">Total</dt>
                    <dd className="text-right font-bold text-primary pt-1 border-t border-border-hairline">
                      {formatRupiah(o.total)}
                    </dd>
                  </dl>

                  <OrderActions order={o} onDone={reload} />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-space-sm border-t border-border-hairline font-label-caps text-label-caps uppercase">
          <span className="text-on-surface-variant">
            Halaman {safePage} dari {totalPages} ({orders.length} pesanan)
          </span>
          <div className="flex gap-space-xs">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-space-sm py-1.5 border border-border-hairline bg-canvas-base disabled:opacity-40 cursor-pointer"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-space-sm py-1.5 border border-border-hairline bg-canvas-base disabled:opacity-40 cursor-pointer"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
