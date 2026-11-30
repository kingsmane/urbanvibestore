import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatRupiah, OrderStatus } from '../../data/storeData';
import { ORDER_STATUS_LABEL } from '../../lib/orderStatus';
import { mapOrderStatus } from '../../services/mappers';
import { useServices } from '../../services/ServicesContext';
import {
  computeDashboardSummary,
  filterDashboardOrders,
  type DashboardFilter,
  type PeriodPreset,
} from './dashboardAnalytics';
import { formatDateTime, useAdminData } from './useAdminData';

const Tile: React.FC<{ label: string; value: string; hint?: string; icon: string; highlight?: boolean }> = ({
  label,
  value,
  hint,
  icon,
  highlight,
}) => (
  <div className="bg-canvas-base border border-border-hairline p-space-md flex flex-col justify-between gap-2">
    <div className="flex items-center justify-between gap-2">
      <p className="font-label-caps text-label-caps uppercase text-outline tracking-wider">{label}</p>
      <span
        aria-hidden="true"
        className={`material-symbols-outlined text-[20px] ${highlight ? 'text-secondary' : 'text-outline'}`}
      >
        {icon}
      </span>
    </div>
    <div>
      <p className="font-headline-lg text-headline-lg text-primary">{value}</p>
      {hint && <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">{hint}</p>}
    </div>
  </div>
);

const PERIOD_OPTIONS: { value: PeriodPreset; label: string }[] = [
  { value: 'ALL', label: 'Semua Periode' },
  { value: 'TODAY', label: 'Hari Ini' },
  { value: '7D', label: '7 Hari Terakhir' },
  { value: '30D', label: '30 Hari Terakhir' },
  { value: 'THIS_MONTH', label: 'Bulan Ini' },
  { value: 'CUSTOM', label: 'Rentang Kustom' },
];

const STATUS_OPTIONS: ('SEMUA' | OrderStatus)[] = [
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

const DEFAULT_FILTER: DashboardFilter = {
  period: 'ALL',
  startDate: '',
  endDate: '',
  status: 'SEMUA',
  courier: 'SEMUA',
  paymentMethod: 'SEMUA',
};

export const AdminDashboard: React.FC = () => {
  const { admin } = useServices();
  const { data, loading, error } = useAdminData(async () => {
    const [stats, orders, products] = await Promise.all([
      admin.stats(),
      admin.listOrders(),
      admin.listProducts(),
    ]);
    return { stats, orders, products };
  });

  const [filter, setFilter] = useState<DashboardFilter>(DEFAULT_FILTER);
  const [detailTab, setDetailTab] = useState<'orders' | 'inventory'>('orders');

  const courierOptions = useMemo(
    () => ['SEMUA', ...Array.from(new Set((data?.orders ?? []).map((o) => o.courierName)))],
    [data?.orders]
  );
  const paymentOptions = useMemo(
    () => ['SEMUA', ...Array.from(new Set((data?.orders ?? []).map((o) => o.paymentMethod)))],
    [data?.orders]
  );

  const filteredOrders = useMemo(
    () => filterDashboardOrders(data?.orders ?? [], filter),
    [data?.orders, filter]
  );

  const summary = useMemo(
    () => computeDashboardSummary(filteredOrders, data?.products ?? []),
    [filteredOrders, data?.products]
  );

  const lowStockRows = useMemo(
    () =>
      (data?.products ?? [])
        .flatMap((p) =>
          p.variants
            .filter((v) => v.stock <= 3)
            .map((v) => ({ product: p, variant: v }))
        )
        .sort((a, b) => a.variant.stock - b.variant.stock),
    [data?.products]
  );

  if (loading) return <p role="status" className="text-outline">Memuat ringkasan…</p>;
  if (error || !data) return <p role="alert" className="text-error">{error ?? 'Data tidak tersedia.'}</p>;

  const { stats } = data;
  const statuses = Object.entries(stats.ordersByStatus);
  const pending = stats.ordersByStatus.PENDING_PAYMENT ?? 0;
  const toProcess = (stats.ordersByStatus.PAID ?? 0) + (stats.ordersByStatus.PROCESSING ?? 0);
  const hasActiveFilter =
    filter.period !== 'ALL' ||
    filter.status !== 'SEMUA' ||
    filter.courier !== 'SEMUA' ||
    filter.paymentMethod !== 'SEMUA';

  const maxTopRevenue = summary.topProducts[0]?.revenue || 1;

  return (
    <div className="space-y-space-lg">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-space-sm">
        <div>
          <h1 className="font-headline-md text-headline-md uppercase tracking-tight text-primary">
            Ringkasan
          </h1>
          <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
            Ikhtisar performa penjualan, analisa periode, dan detail transaksi maupun stok toko.
          </p>
        </div>
        {hasActiveFilter && (
          <button
            type="button"
            onClick={() => setFilter(DEFAULT_FILTER)}
            className="px-3 py-1.5 border border-border-strong bg-canvas-base hover:bg-primary hover:text-on-primary font-label-caps text-label-caps uppercase font-bold cursor-pointer transition-colors"
          >
            Reset Filter Analisa
          </button>
        )}
      </div>

      {/* KPI Utama Toko */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md">
        <Tile label="Pendapatan (dibayar)" value={formatRupiah(stats.revenuePaid)} icon="payments" highlight />
        <Tile label="Pelanggan" value={String(stats.customers)} icon="group" />
        <Tile label="Produk aktif" value={String(stats.activeProducts)} icon="inventory_2" />
        <Tile
          label="Stok menipis"
          value={String(stats.lowStockVariants)}
          hint="Ukuran dengan stok ≤ 3"
          icon="warning"
        />
      </div>

      {/* Filter Bar Analisa Periode & Atribut */}
      <section className="bg-canvas-base border border-border-hairline p-space-md space-y-space-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border-hairline">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-primary">
              analytics
            </span>
            <h2 className="font-label-caps text-label-caps uppercase font-bold text-primary">
              Filter Analisa &amp; Detail Data
            </h2>
          </div>
          <span className="font-label-caps text-[11px] uppercase text-outline">
            Menampilkan {summary.totalOrders} transaksi
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-sm">
          <label className="flex flex-col gap-1 font-label-caps text-[10px] uppercase text-on-surface-variant">
            <span>Periode Waktu</span>
            <select
              value={filter.period}
              onChange={(e) =>
                setFilter((prev) => ({ ...prev, period: e.target.value as PeriodPreset }))
              }
              aria-label="Filter periode analisa"
              className="bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm outline-none focus:border-border-strong"
            >
              {PERIOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 font-label-caps text-[10px] uppercase text-on-surface-variant">
            <span>Status Pesanan</span>
            <select
              value={filter.status}
              onChange={(e) =>
                setFilter((prev) => ({ ...prev, status: e.target.value as DashboardFilter['status'] }))
              }
              aria-label="Filter status analisa"
              className="bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm outline-none focus:border-border-strong"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s === 'SEMUA' ? 'Semua status' : ORDER_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 font-label-caps text-[10px] uppercase text-on-surface-variant">
            <span>Ekspedisi / Kurir</span>
            <select
              value={filter.courier}
              onChange={(e) => setFilter((prev) => ({ ...prev, courier: e.target.value }))}
              aria-label="Filter kurir analisa"
              className="bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm outline-none focus:border-border-strong"
            >
              {courierOptions.map((c) => (
                <option key={c} value={c}>
                  {c === 'SEMUA' ? 'Semua kurir' : c}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 font-label-caps text-[10px] uppercase text-on-surface-variant">
            <span>Metode Pembayaran</span>
            <select
              value={filter.paymentMethod}
              onChange={(e) => setFilter((prev) => ({ ...prev, paymentMethod: e.target.value }))}
              aria-label="Filter metode pembayaran analisa"
              className="bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm outline-none focus:border-border-strong"
            >
              {paymentOptions.map((p) => (
                <option key={p} value={p}>
                  {p === 'SEMUA' ? 'Semua metode' : p}
                </option>
              ))}
            </select>
          </label>
        </div>

        {filter.period === 'CUSTOM' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm pt-1">
            <label className="flex flex-col gap-1 font-label-caps text-[10px] uppercase text-on-surface-variant">
              <span>Dari Tanggal</span>
              <input
                type="date"
                value={filter.startDate}
                onChange={(e) => setFilter((prev) => ({ ...prev, startDate: e.target.value }))}
                aria-label="Dari tanggal"
                className="bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm outline-none focus:border-border-strong"
              />
            </label>
            <label className="flex flex-col gap-1 font-label-caps text-[10px] uppercase text-on-surface-variant">
              <span>Sampai Tanggal</span>
              <input
                type="date"
                value={filter.endDate}
                onChange={(e) => setFilter((prev) => ({ ...prev, endDate: e.target.value }))}
                aria-label="Sampai tanggal"
                className="bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm outline-none focus:border-border-strong"
              />
            </label>
          </div>
        )}
      </section>

      {/* Summary Analisa Terfilter */}
      <section className="space-y-space-md">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md">
          <Tile
            label="Omzet Terfilter"
            value={formatRupiah(summary.paidRevenue)}
            hint={`Diskon voucher: ${formatRupiah(summary.totalDiscount)}`}
            icon="trending_up"
            highlight
          />
          <Tile
            label="Rata-rata Order (AOV)"
            value={formatRupiah(summary.averageOrderValue)}
            hint={`${summary.paidOrdersCount} dari ${summary.totalOrders} order dibayar`}
            icon="shopping_cart_checkout"
          />
          <Tile
            label="Konversi Bayar"
            value={`${summary.paymentConversionPct}%`}
            hint="Rasio order terbayar"
            icon="verified"
          />
          <Tile
            label="Unit Terjual"
            value={`${summary.totalUnitsSold} pcs`}
            hint="Dari pesanan terbayar"
            icon="checkroom"
          />
        </div>

        {/* Insight Box */}
        <div className="bg-primary text-on-primary p-space-md space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 bg-badge-promo text-text-on-accent font-label-caps text-[10px] uppercase font-bold">
              Summary Analisa
            </span>
            <span className="font-label-sm text-label-sm text-inverse-primary">
              Ringkasan otomatis berdasarkan filter aktif
            </span>
          </div>
          <ul className="space-y-1 font-body-sm text-body-sm text-on-primary">
            {summary.insights.map((line, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-badge-promo font-bold shrink-0">–</span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Breakdown Performa & Tindakan */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-space-md">
        {/* Produk Terlaris */}
        <div className="bg-canvas-base border border-border-hairline p-space-md">
          <h2 className="font-label-caps text-label-caps uppercase text-primary font-bold pb-space-xs border-b border-border-hairline mb-space-sm">
            Top Produk Terlaris (Terfilter)
          </h2>
          {summary.topProducts.length === 0 ? (
            <p className="text-on-surface-variant font-body-sm text-body-sm py-2">
              Belum ada penjualan terbayar pada filter ini.
            </p>
          ) : (
            <ul className="space-y-3">
              {summary.topProducts.map((item) => {
                const pct = Math.max(6, Math.round((item.revenue / maxTopRevenue) * 100));
                return (
                  <li key={item.name} className="space-y-1">
                    <div className="flex justify-between gap-2 font-body-sm text-body-sm">
                      <span className="font-medium text-primary truncate">{item.name}</span>
                      <span className="font-price-display font-bold text-primary shrink-0">
                        {formatRupiah(item.revenue)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-surface-muted overflow-hidden">
                      <div className="h-full bg-badge-promo" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="font-label-sm text-[11px] text-outline">{item.units} pcs terjual</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Perlu Tindakan */}
        <div className="bg-canvas-base border border-border-hairline p-space-md">
          <h2 className="font-label-caps text-label-caps uppercase text-primary font-bold pb-space-xs border-b border-border-hairline mb-space-sm">
            Perlu tindakan
          </h2>
          <ul className="divide-y divide-border-hairline font-body-md text-body-md">
            <li className="py-2.5">
              <Link to="/admin/pesanan" className="flex items-center justify-between gap-2 hover:text-secondary transition-colors">
                <span className="underline">{pending} pesanan menunggu pembayaran</span>
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-outline">
                  arrow_forward
                </span>
              </Link>
            </li>
            <li className="py-2.5">
              <Link to="/admin/pesanan" className="flex items-center justify-between gap-2 hover:text-secondary transition-colors">
                <span className="underline">{toProcess} pesanan dibayar / perlu diproses dan dikirim</span>
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-outline">
                  arrow_forward
                </span>
              </Link>
            </li>
            <li className="py-2.5">
              <Link to="/admin/produk" className="flex items-center justify-between gap-2 hover:text-secondary transition-colors">
                <span className="underline">{stats.lowStockVariants} ukuran dengan stok menipis</span>
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-outline">
                  arrow_forward
                </span>
              </Link>
            </li>
          </ul>
        </div>

        {/* Pesanan per Status & Kurir */}
        <div className="bg-canvas-base border border-border-hairline p-space-md space-y-space-md">
          <div>
            <h2 className="font-label-caps text-label-caps uppercase text-primary font-bold pb-space-xs border-b border-border-hairline mb-space-sm">
              Pesanan per status
            </h2>
            {statuses.length === 0 ? (
              <p className="text-on-surface-variant font-body-sm text-body-sm py-2">Belum ada pesanan.</p>
            ) : (
              <ul className="divide-y divide-border-hairline">
                {statuses.map(([status, count]) => (
                  <li key={status} className="flex justify-between py-2 font-body-sm text-body-sm">
                    <span className="text-on-surface-variant">{ORDER_STATUS_LABEL[mapOrderStatus(status)]}</span>
                    <strong className="font-price-display text-primary">{count}</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {summary.courierBreakdown.length > 0 && (
            <div>
              <h3 className="font-label-caps text-[11px] uppercase text-outline font-bold pb-1 border-b border-border-hairline mb-2">
                Ekspedisi (Terfilter)
              </h3>
              <ul className="space-y-1.5 font-body-sm text-body-sm">
                {summary.courierBreakdown.map((c) => (
                  <li key={c.name} className="flex justify-between gap-2">
                    <span className="text-on-surface-variant truncate">{c.name}</span>
                    <span className="font-semibold text-primary shrink-0">{c.count} order</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Detail Data Interaktif */}
      <section className="bg-canvas-base border border-border-hairline">
        <div className="px-space-md pt-space-md border-b border-border-hairline flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDetailTab('orders')}
              className={`px-3 py-2 font-label-caps text-label-caps uppercase font-bold border-b-2 cursor-pointer transition-colors ${
                detailTab === 'orders'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-outline hover:text-primary'
              }`}
            >
              Detail Transaksi ({filteredOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setDetailTab('inventory')}
              className={`px-3 py-2 font-label-caps text-label-caps uppercase font-bold border-b-2 cursor-pointer transition-colors ${
                detailTab === 'inventory'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-outline hover:text-primary'
              }`}
            >
              Detail Stok Menipis ({lowStockRows.length})
            </button>
          </div>
          <Link
            to={detailTab === 'orders' ? '/admin/pesanan' : '/admin/produk'}
            className="font-label-caps text-[11px] uppercase text-primary underline pb-2"
          >
            {detailTab === 'orders' ? 'Kelola Semua Pesanan →' : 'Kelola Produk & Stok →'}
          </Link>
        </div>

        {detailTab === 'orders' ? (
          <div className="overflow-x-auto">
            <table className="w-full font-body-sm text-body-sm">
              <thead>
                <tr className="text-left font-label-caps text-label-caps uppercase text-outline bg-surface-subtle border-b border-border-hairline">
                  <th className="p-space-sm">No. Pesanan</th>
                  <th className="p-space-sm">Tanggal</th>
                  <th className="p-space-sm">Pelanggan</th>
                  <th className="p-space-sm">Kurir &amp; Bayar</th>
                  <th className="p-space-sm">Status</th>
                  <th className="p-space-sm text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-space-md text-center text-on-surface-variant">
                      Tidak ada transaksi yang cocok dengan filter periode atau status saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.slice(0, 15).map((o) => (
                    <tr key={o.id} className="border-b border-border-hairline last:border-0 hover:bg-surface-subtle/60">
                      <td className="p-space-sm font-label-caps text-label-caps font-bold text-primary">
                        {o.orderNumber}
                      </td>
                      <td className="p-space-sm text-on-surface-variant">{formatDateTime(o.createdAt)}</td>
                      <td className="p-space-sm">
                        <p className="font-medium text-primary">{o.recipientName}</p>
                        <p className="text-[11px] text-outline truncate max-w-[220px]">{o.shippingAddress}</p>
                      </td>
                      <td className="p-space-sm text-on-surface-variant">
                        <p>{o.courierName}</p>
                        <p className="text-[11px] text-outline">{o.paymentMethod}</p>
                      </td>
                      <td className="p-space-sm">
                        <span className="px-2 py-0.5 bg-surface-muted font-label-caps text-[10px] uppercase font-bold text-primary">
                          {ORDER_STATUS_LABEL[o.status]}
                        </span>
                      </td>
                      <td className="p-space-sm text-right font-price-display font-bold text-primary">
                        {formatRupiah(o.total)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full font-body-sm text-body-sm">
              <thead>
                <tr className="text-left font-label-caps text-label-caps uppercase text-outline bg-surface-subtle border-b border-border-hairline">
                  <th className="p-space-sm">SKU</th>
                  <th className="p-space-sm">Produk</th>
                  <th className="p-space-sm">Kategori</th>
                  <th className="p-space-sm">Ukuran</th>
                  <th className="p-space-sm text-right">Sisa Stok</th>
                  <th className="p-space-sm text-right">Harga</th>
                </tr>
              </thead>
              <tbody>
                {lowStockRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-space-md text-center text-on-surface-variant">
                      Semua varian produk memiliki stok aman (&gt; 3).
                    </td>
                  </tr>
                ) : (
                  lowStockRows.map(({ product, variant }) => (
                    <tr key={variant.id} className="border-b border-border-hairline last:border-0 hover:bg-surface-subtle/60">
                      <td className="p-space-sm font-mono text-primary">{product.sku}</td>
                      <td className="p-space-sm font-medium text-primary">{product.name}</td>
                      <td className="p-space-sm text-on-surface-variant">{product.category}</td>
                      <td className="p-space-sm font-label-caps font-bold">{variant.size}</td>
                      <td className="p-space-sm text-right">
                        <span
                          className={`px-2 py-0.5 font-label-caps text-[11px] font-bold ${
                            variant.stock === 0
                              ? 'bg-error-container text-on-error-container'
                              : 'bg-badge-promo text-text-on-accent'
                          }`}
                        >
                          {variant.stock === 0 ? 'Habis (0)' : `Sisa ${variant.stock}`}
                        </span>
                      </td>
                      <td className="p-space-sm text-right font-price-display font-bold text-primary">
                        {formatRupiah(product.price)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
