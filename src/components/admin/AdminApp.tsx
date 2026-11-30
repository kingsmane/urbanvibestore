import React, { useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { AdminCouriers } from './AdminCouriers';
import { AdminDashboard } from './AdminDashboard';
import { AdminOrders } from './AdminOrders';
import { AdminProductEdit } from './AdminProductEdit';
import { AdminProducts } from './AdminProducts';
import { AdminUsers } from './AdminUsers';
import { AdminVouchers } from './AdminVouchers';

const NAV = [
  { to: '/admin', label: 'Ringkasan', icon: 'dashboard', end: true, desc: 'Statistik & prioritas' },
  { to: '/admin/pesanan', label: 'Pesanan', icon: 'receipt_long', end: false, desc: 'Pembayaran & resi' },
  { to: '/admin/produk', label: 'Produk & Stok', icon: 'inventory_2', end: false, desc: 'Katalog & varian' },
  { to: '/admin/pengiriman', label: 'Pengiriman', icon: 'local_shipping', end: false, desc: 'Kurir & tarif ongkir' },
  { to: '/admin/voucher', label: 'Voucher', icon: 'confirmation_number', end: false, desc: 'Kode promo checkout' },
  { to: '/admin/pengguna', label: 'Pengguna', icon: 'group', end: false, desc: 'Akun & hak akses' },
];

const getSectionMeta = (pathname: string) => {
  if (pathname.startsWith('/admin/produk/')) {
    return { title: 'Edit Detail Produk', parent: 'Produk & Stok' };
  }
  const found = NAV.find((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to)));
  return { title: found?.label ?? 'Ringkasan', parent: 'Admin Console' };
};

export default function AdminApp() {
  const { profile, user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const displayName = profile?.fullName || user?.email || 'Administrator';
  const initial = displayName.trim().charAt(0).toUpperCase() || 'A';
  const section = getSectionMeta(location.pathname);

  const handleSignOut = async () => {
    await signOut();
    navigate('/masuk', { replace: true });
  };

  const renderNavLinks = (onSelect?: () => void) => (
    <ul className="space-y-1">
      {NAV.map((item) => (
        <li key={item.to}>
          <NavLink
            to={item.to}
            end={item.end}
            onClick={onSelect}
            className={({ isActive }) =>
              `group flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
                isActive
                  ? 'bg-badge-promo text-text-on-accent font-bold'
                  : 'text-inverse-primary hover:bg-primary-container hover:text-on-primary'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  aria-hidden="true"
                  className={`material-symbols-outlined text-[20px] shrink-0 ${
                    isActive ? 'text-text-on-accent' : 'text-outline group-hover:text-badge-promo'
                  }`}
                >
                  {item.icon}
                </span>
                <span className="font-label-caps text-label-caps uppercase tracking-wider truncate">
                  {item.label}
                </span>
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body-md flex flex-col lg:flex-row">
      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-primary text-on-primary border-b border-primary-container px-margin py-3 flex items-center justify-between gap-space-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Buka menu admin"
            className="w-9 h-9 flex items-center justify-center border border-primary-container hover:border-badge-promo text-on-primary cursor-pointer"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
              menu
            </span>
          </button>
          <div className="flex items-center gap-2">
            <span className="font-headline-sm text-headline-sm uppercase tracking-tight font-bold">
              UrbanStore
            </span>
            <span className="bg-badge-promo text-text-on-accent px-1.5 py-0.5 font-label-caps text-[10px] uppercase font-bold">
              Admin
            </span>
          </div>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-1 font-label-caps text-label-caps uppercase text-inverse-primary hover:text-badge-promo transition-colors"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
            storefront
          </span>
          <span>Lihat Toko</span>
        </Link>
      </header>

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-primary/60 backdrop-blur-[1px]"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (Fixed on Desktop, Slide-over on Mobile) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 lg:z-20 h-screen w-64 shrink-0 bg-primary text-on-primary flex flex-col border-r border-primary-container transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div className="px-5 py-5 border-b border-primary-container flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-headline-sm text-headline-sm uppercase tracking-tight font-bold text-on-primary">
                UrbanStore
              </span>
              <span className="bg-badge-promo text-text-on-accent px-1.5 py-0.5 font-label-caps text-[10px] uppercase font-bold tracking-wider">
                Admin
              </span>
            </div>
            <p className="font-label-sm text-label-sm text-on-primary-container mt-1">
              Console Operasional Toko
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu admin"
            className="lg:hidden w-8 h-8 flex items-center justify-center text-inverse-primary hover:text-badge-promo cursor-pointer"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
              close
            </span>
          </button>
        </div>

        {/* Left Navigation Menu */}
        <nav aria-label="Navigasi admin" className="flex-1 overflow-y-auto px-3 py-4">
          <p className="px-3.5 pb-2 font-label-caps text-[10px] uppercase tracking-widest text-on-primary-container">
            Menu Utama
          </p>
          {renderNavLinks(() => setMobileMenuOpen(false))}
        </nav>

        {/* Sidebar Footer: Store Link, Profile & Sign Out */}
        <div className="p-3 border-t border-primary-container space-y-2">
          <div className="px-3 py-2.5 bg-primary-container/70 flex items-center gap-2.5">
            <div className="w-8 h-8 bg-badge-promo text-text-on-accent flex items-center justify-center font-headline-sm text-body-sm font-bold shrink-0">
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-body-sm text-body-sm font-semibold text-on-primary truncate">
                {displayName}
              </p>
              <p className="font-label-sm text-[10px] uppercase tracking-wider text-on-primary-container">
                Administrator
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <Link
              to="/"
              className="flex items-center justify-center gap-1.5 py-2 px-2 border border-primary-container hover:border-badge-promo text-inverse-primary hover:text-badge-promo font-label-caps text-[11px] uppercase tracking-wider transition-colors"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                storefront
              </span>
              <span>Lihat Toko</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center justify-center gap-1.5 py-2 px-2 border border-primary-container hover:border-error text-inverse-primary hover:text-error-container font-label-caps text-[11px] uppercase tracking-wider transition-colors cursor-pointer"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                logout
              </span>
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Top Utility Bar */}
        <div className="hidden lg:flex sticky top-0 z-10 bg-canvas-base/95 backdrop-blur-xs border-b border-border-hairline px-space-xl py-3.5 items-center justify-between gap-space-md">
          <div className="flex items-center gap-2 font-label-caps text-label-caps uppercase tracking-wider">
            <span className="text-outline">{section.parent}</span>
            <span className="text-outline-variant">/</span>
            <span className="text-primary font-bold">{section.title}</span>
          </div>
          <div className="flex items-center gap-space-md">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-subtle border border-border-hairline font-label-caps text-[11px] uppercase text-on-surface-variant">
              <span className="w-2 h-2 rounded-full bg-badge-promo border border-border-strong" />
              Sinkronisasi Toko Aktif
            </span>
          </div>
        </div>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-margin md:px-space-lg lg:px-space-xl py-space-lg">
          <Routes>
            <Route index element={<AdminDashboard />} />
            <Route path="pesanan" element={<AdminOrders />} />
            <Route path="produk" element={<AdminProducts />} />
            <Route path="produk/:productId" element={<AdminProductEdit />} />
            <Route path="pengiriman" element={<AdminCouriers />} />
            <Route path="voucher" element={<AdminVouchers />} />
            <Route path="pengguna" element={<AdminUsers />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
