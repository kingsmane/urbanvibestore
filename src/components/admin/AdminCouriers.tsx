import React, { useEffect, useState } from 'react';
import { formatRupiah } from '../../data/storeData';
import { FREE_SHIPPING_MIN_SUBTOTAL } from '../../lib/pricing';
import type { RajaOngkirRate, ShippingRatesResponse, ShippingStatusResponse } from '../../lib/rajaongkir';
import { describeError } from '../../services/errors';
import { useServices } from '../../services/ServicesContext';
import type { CourierOption } from '../../services/types';
import { RegionSelector } from '../common/RegionSelector';
import { useAdminData } from './useAdminData';

const inputClass =
  'w-full bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm text-on-surface placeholder:text-outline outline-none focus:bg-canvas-base focus:border-border-strong transition-colors';

const labelClass =
  'flex flex-col gap-1.5 font-label-caps text-label-caps uppercase tracking-wider text-on-surface-variant';

const formatEtaLabel = (c: CourierOption): string => {
  if (c.etaMaxDays === 0) return 'Hari ini (maks. 3 jam)';
  if (c.etaMinDays === c.etaMaxDays) return `${c.etaMinDays} hari kerja`;
  return `${c.etaMinDays} – ${c.etaMaxDays} hari kerja`;
};

const CourierRow: React.FC<{
  courier: CourierOption;
  onEdit: (c: CourierOption) => void;
  onSaved: () => Promise<void>;
}> = ({ courier, onEdit, onSaved }) => {
  const { admin } = useServices();
  const [costInput, setCostInput] = useState(String(courier.baseCost));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedCost = Number(costInput);
  const costValid = costInput.trim() !== '' && Number.isInteger(parsedCost) && parsedCost >= 0;
  const costDirty = costValid && parsedCost !== courier.baseCost;

  const saveQuickCost = async () => {
    if (!costDirty || busy) return;
    setBusy(true);
    setError(null);
    try {
      await admin.saveCourier({
        id: courier.id,
        name: courier.name,
        tier: courier.tier,
        baseCost: parsedCost,
        etaMinDays: courier.etaMinDays,
        etaMaxDays: courier.etaMaxDays,
        freeShippingEligible: courier.freeShippingEligible,
        isActive: courier.isActive,
        sortOrder: courier.sortOrder,
      });
      await onSaved();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await admin.toggleCourier(courier.id, next);
      await onSaved();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <tr className="border-b border-border-hairline last:border-0 hover:bg-surface-subtle/60 transition-colors">
      <td className="p-space-sm">
        <span className="inline-block px-2 py-0.5 bg-surface-muted border border-border-hairline font-mono text-body-sm font-bold text-primary">
          {courier.id}
        </span>
      </td>
      <td className="p-space-sm">
        <p className="font-semibold text-primary">{courier.name}</p>
        <p className="font-label-sm text-[11px] uppercase text-outline">
          {courier.tier || 'Standard'} • Urutan #{courier.sortOrder}
        </p>
      </td>
      <td className="p-space-sm text-on-surface-variant">{formatEtaLabel(courier)}</td>
      <td className="p-space-sm">
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            value={costInput}
            onChange={(e) => setCostInput(e.target.value)}
            aria-label={`Tarif ${courier.name}`}
            className="w-28 bg-canvas-base border border-border-hairline px-2 py-1.5 font-body-sm text-body-sm text-right outline-none focus:border-border-strong"
          />
          <button
            type="button"
            disabled={!costDirty || busy}
            onClick={() => void saveQuickCost()}
            aria-label={`Simpan tarif ${courier.name}`}
            className="px-2.5 py-1.5 bg-primary text-on-primary hover:bg-badge-promo hover:text-text-on-accent disabled:opacity-30 font-label-caps text-[11px] uppercase font-bold cursor-pointer transition-colors"
          >
            {busy ? '…' : 'Simpan'}
          </button>
        </div>
        <span className="font-label-sm text-[10px] text-outline block mt-0.5">
          Saat ini {formatRupiah(courier.baseCost)}
        </span>
        {error && (
          <p role="alert" className="text-error font-body-sm text-body-sm mt-1">
            {error}
          </p>
        )}
      </td>
      <td className="p-space-sm">
        {courier.freeShippingEligible ? (
          <span className="inline-block px-2 py-0.5 bg-badge-promo text-text-on-accent font-label-caps text-[10px] uppercase font-bold">
            Gratis ≥ {formatRupiah(FREE_SHIPPING_MIN_SUBTOTAL)}
          </span>
        ) : (
          <span className="font-body-sm text-body-sm text-outline">Berbayar penuh</span>
        )}
      </td>
      <td className="p-space-sm">
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 font-label-caps text-label-caps uppercase cursor-pointer">
            <input
              type="checkbox"
              checked={courier.isActive}
              disabled={busy}
              onChange={(e) => void toggleActive(e.target.checked)}
              aria-label={`Aktifkan kurir ${courier.name}`}
              className="w-4 h-4 accent-primary"
            />
            <span>{courier.isActive ? 'Aktif' : 'Nonaktif'}</span>
          </label>
          <button
            type="button"
            onClick={() => onEdit(courier)}
            className="px-2.5 py-1 border border-border-hairline hover:border-border-strong bg-canvas-base font-label-caps text-[11px] uppercase text-primary cursor-pointer transition-colors"
          >
            Ubah
          </button>
        </div>
      </td>
    </tr>
  );
};

export const AdminCouriers: React.FC = () => {
  const { admin } = useServices();
  const { data, loading, error, reload } = useAdminData(() => admin.listCouriers());

  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [tier, setTier] = useState('Standard');
  const [baseCost, setBaseCost] = useState('');
  const [etaMinDays, setEtaMinDays] = useState('2');
  const [etaMaxDays, setEtaMaxDays] = useState('3');
  const [sortOrder, setSortOrder] = useState('10');
  const [freeShippingEligible, setFreeShippingEligible] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [rajaStatus, setRajaStatus] = useState<ShippingStatusResponse | null>(null);
  const [originProvinsi, setOriginProvinsi] = useState('DKI Jakarta');
  const [originKota, setOriginKota] = useState('Kota Jakarta Selatan');
  const [originKecamatan, setOriginKecamatan] = useState('Kebayoran Baru');
  const [testPostal, setTestPostal] = useState('40115');
  const [testWeight, setTestWeight] = useState('1000');
  const [testBusy, setTestBusy] = useState(false);
  const [testRates, setTestRates] = useState<RajaOngkirRate[]>([]);
  const [testNote, setTestNote] = useState<string | null>(null);

  useEffect(() => {
    if (typeof fetch !== 'function') return;
    let active = true;
    fetch('/api/shipping/status')
      .then((res) => (res.ok ? (res.json() as Promise<ShippingStatusResponse>) : null))
      .then((payload) => {
        if (active && payload) setRajaStatus(payload);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const runRateTest = async () => {
    if (testBusy || typeof fetch !== 'function') return;
    setTestBusy(true);
    setTestNote(null);
    try {
      const res = await fetch('/api/shipping/rates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destinationPostalCode: testPostal.trim(),
          weightGrams: Number(testWeight) || 1000,
        }),
      });
      const payload = (await res.json()) as ShippingRatesResponse;
      setTestRates(payload.rates ?? []);
      if (payload.error) setTestNote(payload.error);
      else if (payload.rates.length === 0) setTestNote('Tidak ada tarif ditemukan untuk kode pos tersebut.');
    } catch {
      setTestNote('Gagal menghubungi endpoint /api/shipping/rates.');
    } finally {
      setTestBusy(false);
    }
  };

  const resetForm = () => {
    setId('');
    setName('');
    setTier('Standard');
    setBaseCost('');
    setEtaMinDays('2');
    setEtaMaxDays('3');
    setSortOrder('10');
    setFreeShippingEligible(false);
    setIsActive(true);
    setEditingId(null);
    setFormError(null);
  };

  const handleEdit = (c: CourierOption) => {
    setEditingId(c.id);
    setId(c.id);
    setName(c.name);
    setTier(c.tier);
    setBaseCost(String(c.baseCost));
    setEtaMinDays(String(c.etaMinDays));
    setEtaMaxDays(String(c.etaMaxDays));
    setSortOrder(String(c.sortOrder));
    setFreeShippingEligible(c.freeShippingEligible);
    setIsActive(c.isActive);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;

    const cleanId = id.trim().toLowerCase();
    const cost = Number(baseCost);
    const minDays = Number(etaMinDays);
    const maxDays = Number(etaMaxDays);
    const order = Number(sortOrder || 10);

    if (!/^[a-z0-9_-]{2,32}$/.test(cleanId)) {
      setFormError('Kode kurir harus 2-32 karakter (huruf kecil, angka, - atau _).');
      return;
    }
    if (!name.trim()) {
      setFormError('Nama jasa pengiriman wajib diisi.');
      return;
    }
    if (baseCost.trim() === '' || !Number.isInteger(cost) || cost < 0) {
      setFormError('Tarif ongkir harus berupa angka 0 atau lebih.');
      return;
    }
    if (!Number.isInteger(minDays) || minDays < 0 || !Number.isInteger(maxDays) || maxDays < minDays) {
      setFormError('Estimasi hari maksimal harus lebih besar atau sama dengan hari minimal (≥ 0).');
      return;
    }

    setBusy(true);
    setFormError(null);
    try {
      await admin.saveCourier({
        id: cleanId,
        name: name.trim(),
        tier: tier.trim() || 'Standard',
        baseCost: cost,
        etaMinDays: minDays,
        etaMaxDays: maxDays,
        freeShippingEligible,
        isActive,
        sortOrder: Number.isInteger(order) ? order : 10,
      });
      resetForm();
      await reload();
    } catch (err) {
      setFormError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-space-lg">
      <div>
        <h1 className="font-headline-md text-headline-md uppercase tracking-tight text-primary">
          Jasa Pengiriman
        </h1>
        <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
          Atur pilihan ekspedisi, tarif ongkir, estimasi tiba, dan kelayakan gratis ongkir yang tampil di checkout pelanggan.
        </p>
      </div>

      {/* Status Integrasi RajaOngkir */}
      <div className="bg-canvas-base border border-border-hairline p-space-md space-y-space-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                rajaStatus?.configured ? 'bg-badge-promo border border-border-strong' : 'bg-outline'
              }`}
            />
            <h2 className="font-label-caps text-label-caps uppercase font-bold text-primary">
              Integrasi RajaOngkir ({rajaStatus?.provider ?? 'Komerce V2'})
            </h2>
          </div>
          <span
            className={`px-2 py-0.5 font-label-caps text-[10px] uppercase font-bold ${
              rajaStatus?.configured
                ? 'bg-badge-promo text-text-on-accent'
                : 'bg-surface-muted text-on-surface-variant'
            }`}
          >
            {rajaStatus?.configured
              ? `Terhubung • Origin ${rajaStatus.originPostalCode}`
              : 'Mode Tarif Flat (API Key Belum Diisi)'}
          </span>
        </div>

        {!rajaStatus?.configured ? (
          <div className="space-y-space-sm">
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Saat ini checkout menggunakan tarif flat dari tabel kurir di bawah. Untuk mengaktifkan hitung ongkir real-time RajaOngkir, tambahkan{' '}
              <code className="bg-surface-subtle px-1.5 py-0.5 border border-border-hairline font-mono text-[12px]">
                RAJAONGKIR_API_KEY
              </code>{' '}
              dan{' '}
              <code className="bg-surface-subtle px-1.5 py-0.5 border border-border-hairline font-mono text-[12px]">
                RAJAONGKIR_ORIGIN_POSTAL_CODE
              </code>{' '}
              di file <code className="font-mono text-[12px]">.env</code> lalu restart server.
            </p>
            <div className="pt-2 border-t border-border-hairline">
              <p className="font-label-caps text-[10px] uppercase text-outline font-bold mb-2">
                Referensi Wilayah Asal Gudang Toko (API Wilayah Indonesia)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm">
                <RegionSelector
                  provinsi={originProvinsi}
                  setProvinsi={setOriginProvinsi}
                  kota={originKota}
                  setKota={setOriginKota}
                  kecamatan={originKecamatan}
                  setKecamatan={setOriginKecamatan}
                  idPrefix="admin-origin"
                  labelClassName="font-label-caps text-[10px] uppercase text-on-surface-variant block"
                  selectWrapperClassName="relative bg-surface-subtle border border-border-hairline"
                  selectClassName="w-full bg-transparent px-2.5 py-1.5 font-body-sm text-body-sm text-on-surface outline-none appearance-none pr-7"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-space-sm pt-1">
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 font-label-caps text-[10px] uppercase text-on-surface-variant">
                <span>Kode Pos Tujuan</span>
                <input
                  value={testPostal}
                  onChange={(e) => setTestPostal(e.target.value)}
                  maxLength={5}
                  className="w-32 bg-surface-subtle border border-border-hairline px-2.5 py-1.5 font-body-sm text-body-sm"
                />
              </label>
              <label className="flex flex-col gap-1 font-label-caps text-[10px] uppercase text-on-surface-variant">
                <span>Berat (gram)</span>
                <input
                  type="number"
                  min={100}
                  value={testWeight}
                  onChange={(e) => setTestWeight(e.target.value)}
                  className="w-28 bg-surface-subtle border border-border-hairline px-2.5 py-1.5 font-body-sm text-body-sm"
                />
              </label>
              <button
                type="button"
                disabled={testBusy}
                onClick={() => void runRateTest()}
                className="px-3 py-1.5 bg-primary text-on-primary hover:bg-badge-promo hover:text-text-on-accent font-label-caps text-label-caps uppercase font-bold cursor-pointer transition-colors"
              >
                {testBusy ? 'Mengecek…' : 'Tes Cek Ongkir'}
              </button>
            </div>
            {testNote && <p className="font-body-sm text-body-sm text-error">{testNote}</p>}
            {testRates.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {testRates.slice(0, 6).map((r) => (
                  <div key={r.id} className="bg-surface-subtle border border-border-hairline p-2 flex justify-between items-center">
                    <div>
                      <p className="font-body-sm text-body-sm font-bold text-primary">
                        {r.courierName} ({r.service})
                      </p>
                      <p className="font-label-sm text-[11px] text-outline">ETD {r.etd}</p>
                    </div>
                    <span className="font-price-display font-bold text-primary">{formatRupiah(r.cost)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-canvas-base border border-border-hairline p-space-md md:p-space-lg space-y-space-md"
      >
        <div className="flex items-start justify-between gap-2 pb-space-sm border-b border-border-hairline">
          <div>
            <h2 className="font-headline-sm text-body-md uppercase tracking-tight text-primary font-bold">
              {editingId ? `Edit Jasa Pengiriman: ${editingId}` : 'Tambah / Perbarui Jasa Pengiriman'}
            </h2>
            <p className="font-body-sm text-body-sm text-outline">
              Gunakan kode yang sama untuk memperbarui layanan, atau isi kode baru (mis. jne-reg, anteraja) untuk menambah kurir.
            </p>
          </div>
          <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-outline">
            local_shipping
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-md">
          <label className={labelClass}>
            <span>Kode Kurir *</span>
            <input
              value={id}
              onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
              placeholder="jne_reg"
              aria-label="Kode Kurir"
              disabled={editingId !== null}
              className={`${inputClass} disabled:opacity-60`}
            />
          </label>

          <label className={`${labelClass} sm:col-span-2`}>
            <span>Nama Jasa Pengiriman *</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="JNE Express Regular"
              aria-label="Nama Kurir"
              className={inputClass}
            />
          </label>

          <label className={labelClass}>
            <span>Kategori / Tier</span>
            <input
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              placeholder="Standard / Next Day / Kilat"
              aria-label="Tier Kurir"
              className={inputClass}
            />
          </label>

          <label className={labelClass}>
            <span>Tarif Ongkir (Rp) *</span>
            <input
              type="number"
              min={0}
              value={baseCost}
              onChange={(e) => setBaseCost(e.target.value)}
              placeholder="15000"
              aria-label="Tarif Ongkir"
              className={inputClass}
            />
          </label>

          <label className={labelClass}>
            <span>Estimasi Min (Hari)</span>
            <input
              type="number"
              min={0}
              value={etaMinDays}
              onChange={(e) => setEtaMinDays(e.target.value)}
              aria-label="Estimasi Minimal Hari"
              className={inputClass}
            />
          </label>

          <label className={labelClass}>
            <span>Estimasi Maks (Hari, 0 = Kilat)</span>
            <input
              type="number"
              min={0}
              value={etaMaxDays}
              onChange={(e) => setEtaMaxDays(e.target.value)}
              aria-label="Estimasi Maksimal Hari"
              className={inputClass}
            />
          </label>

          <label className={labelClass}>
            <span>Urutan Tampil</span>
            <input
              type="number"
              min={0}
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              aria-label="Urutan Tampil Kurir"
              className={inputClass}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-space-lg pt-1">
          <label className="inline-flex items-center gap-2 font-label-caps text-label-caps uppercase cursor-pointer">
            <input
              type="checkbox"
              checked={freeShippingEligible}
              onChange={(e) => setFreeShippingEligible(e.target.checked)}
              aria-label="Ikut Program Gratis Ongkir"
              className="w-4 h-4 accent-primary"
            />
            <span>Gratis Ongkir jika belanja ≥ {formatRupiah(FREE_SHIPPING_MIN_SUBTOTAL)}</span>
          </label>

          <label className="inline-flex items-center gap-2 font-label-caps text-label-caps uppercase cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              aria-label="Kurir Aktif di Checkout"
              className="w-4 h-4 accent-primary"
            />
            <span>Aktif di Checkout</span>
          </label>
        </div>

        <div className="pt-space-sm border-t border-border-hairline flex flex-wrap items-center justify-between gap-space-sm">
          <div>
            {formError && (
              <p role="alert" className="text-error font-body-sm text-body-sm font-medium">
                {formError}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-space-md py-2.5 border border-border-hairline bg-canvas-base font-label-caps text-label-caps uppercase cursor-pointer"
              >
                Batal Ubah
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className="px-space-lg py-2.5 bg-primary text-on-primary hover:bg-badge-promo hover:text-text-on-accent disabled:opacity-60 font-label-caps text-label-caps uppercase font-bold cursor-pointer transition-colors"
            >
              {busy ? 'Menyimpan…' : editingId ? 'Simpan Perubahan Kurir' : 'Simpan Jasa Pengiriman'}
            </button>
          </div>
        </div>
      </form>

      {loading && <p role="status" className="text-outline">Memuat jasa pengiriman…</p>}
      {error && <p role="alert" className="text-error">{error}</p>}

      {!loading && !error && (
        <div className="bg-canvas-base border border-border-hairline overflow-x-auto">
          <table className="w-full font-body-sm text-body-sm">
            <thead>
              <tr className="text-left font-label-caps text-label-caps uppercase text-outline bg-surface-subtle border-b border-border-hairline">
                <th className="p-space-sm">Kode</th>
                <th className="p-space-sm">Layanan</th>
                <th className="p-space-sm">Estimasi</th>
                <th className="p-space-sm">Tarif Ongkir</th>
                <th className="p-space-sm">Program Gratis Ongkir</th>
                <th className="p-space-sm">Status &amp; Aksi</th>
              </tr>
            </thead>
            <tbody>
              {(data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-space-md text-center text-on-surface-variant">
                    Belum ada jasa pengiriman.
                  </td>
                </tr>
              ) : (
                (data ?? []).map((c) => (
                  <CourierRow key={`${c.id}-${c.baseCost}`} courier={c} onEdit={handleEdit} onSaved={reload} />
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
