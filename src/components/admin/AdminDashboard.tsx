import React from 'react';
import { Link } from 'react-router-dom';
import { formatRupiah } from '../../data/storeData';
import { ORDER_STATUS_LABEL } from '../../lib/orderStatus';
import { mapOrderStatus } from '../../services/mappers';
import { useServices } from '../../services/ServicesContext';
import { useAdminData } from './useAdminData';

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

export const AdminDashboard: React.FC = () => {
  const { admin } = useServices();
  const { data, loading, error } = useAdminData(() => admin.stats());

  if (loading) return <p role="status" className="text-outline">Memuat ringkasan…</p>;
  if (error || !data) return <p role="alert" className="text-error">{error ?? 'Data tidak tersedia.'}</p>;

  const statuses = Object.entries(data.ordersByStatus);
  const pending = data.ordersByStatus.PENDING_PAYMENT ?? 0;
  const toProcess = (data.ordersByStatus.PAID ?? 0) + (data.ordersByStatus.PROCESSING ?? 0);

  return (
    <div className="space-y-space-lg">
      <div>
        <h1 className="font-headline-md text-headline-md uppercase tracking-tight text-primary">Ringkasan</h1>
        <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
          Ikhtisar performa penjualan, ketersediaan katalog, dan antrean pesanan toko.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md">
        <Tile label="Pendapatan (dibayar)" value={formatRupiah(data.revenuePaid)} icon="payments" highlight />
        <Tile label="Pelanggan" value={String(data.customers)} icon="group" />
        <Tile label="Produk aktif" value={String(data.activeProducts)} icon="inventory_2" />
        <Tile
          label="Stok menipis"
          value={String(data.lowStockVariants)}
          hint="Ukuran dengan stok ≤ 3"
          icon="warning"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
        <div className="bg-canvas-base border border-border-hairline p-space-md md:p-space-lg">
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
                <span className="underline">{data.lowStockVariants} ukuran dengan stok menipis</span>
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-outline">
                  arrow_forward
                </span>
              </Link>
            </li>
          </ul>
        </div>

        <div className="bg-canvas-base border border-border-hairline p-space-md md:p-space-lg">
          <h2 className="font-label-caps text-label-caps uppercase text-primary font-bold pb-space-xs border-b border-border-hairline mb-space-sm">
            Pesanan per status
          </h2>
          {statuses.length === 0 ? (
            <p className="text-on-surface-variant py-2">Belum ada pesanan.</p>
          ) : (
            <ul className="divide-y divide-border-hairline">
              {statuses.map(([status, count]) => (
                <li key={status} className="flex justify-between py-2.5 font-body-md text-body-md">
                  <span className="text-on-surface-variant">{ORDER_STATUS_LABEL[mapOrderStatus(status)]}</span>
                  <strong className="font-price-display text-primary">{count}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
