import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useServices } from '../../services/ServicesContext';
import { ProductDetailForm } from './ProductDetailForm';
import { useAdminData } from './useAdminData';

export const AdminProductEdit: React.FC = () => {
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const { admin } = useServices();
  const { data, loading, error } = useAdminData(() =>
    productId ? admin.getProduct(productId) : Promise.resolve(null)
  );

  return (
    <div className="space-y-space-lg">
      <div className="flex flex-wrap items-center justify-between gap-space-sm">
        <div>
          <h1 className="font-headline-md text-headline-md uppercase tracking-tight text-primary">
            Edit Produk
          </h1>
          <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
            Perbarui detail katalog, foto galeri, varian warna &amp; ukuran, serta spesifikasi produk.
          </p>
        </div>
        <Link
          to="/admin/produk"
          className="inline-flex items-center gap-1.5 px-3 py-2 border border-border-hairline bg-canvas-base hover:border-border-strong font-label-caps text-label-caps uppercase text-primary transition-colors"
        >
          ← Kembali ke Produk &amp; Stok
        </Link>
      </div>

      {loading && <p role="status" className="text-outline">Memuat detail produk…</p>}
      {error && <p role="alert" className="text-error">{error}</p>}
      {!loading && !error && !data && (
        <p role="alert" className="text-error">Produk tidak ditemukan.</p>
      )}
      {data && (
        <ProductDetailForm
          mode="edit"
          initial={data}
          onCancel={() => navigate('/admin/produk')}
          onSubmit={async (input) => {
            await admin.replaceProduct(data.id, input);
            navigate('/admin/produk');
          }}
        />
      )}
    </div>
  );
};
