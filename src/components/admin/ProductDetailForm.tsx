import React, { useMemo, useState } from 'react';
import { formatRupiah } from '../../data/storeData';
import { compressImage } from '../../lib/imageCompress';
import { describeError } from '../../services/errors';
import { useServices } from '../../services/ServicesContext';
import type { AdminProductBadge, AdminProductDetail, AdminProductInput } from '../../services/types';

const inputClass =
  'w-full bg-surface-subtle border border-border-hairline px-3 py-2 font-body-sm text-body-sm text-on-surface placeholder:text-outline outline-none focus:bg-canvas-base focus:border-border-strong transition-colors';

const labelClass =
  'flex flex-col gap-1.5 font-label-caps text-label-caps uppercase tracking-wider text-on-surface-variant';

const formatBytes = (bytes: number): string =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const parseVariants = (raw: string): { size: string; stock: number }[] | null => {
  const entries = raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (entries.length === 0) return null;
  const result: { size: string; stock: number }[] = [];
  for (const entry of entries) {
    const [sizeRaw, stockRaw] = entry.split(':').map((s) => s.trim());
    const stock = Number(stockRaw);
    if (!sizeRaw || stockRaw === undefined || !Number.isInteger(stock) || stock < 0) return null;
    result.push({ size: sizeRaw.toUpperCase(), stock });
  }
  return result;
};

const formatVariantsText = (items: { size: string; stock: number }[]) =>
  items.map((v) => `${v.size}:${v.stock}`).join(', ');

const SIZE_PRESETS: { label: string; variants: { size: string; stock: number }[] }[] = [
  {
    label: 'Atasan (S–XXL)',
    variants: [
      { size: 'S', stock: 10 },
      { size: 'M', stock: 15 },
      { size: 'L', stock: 15 },
      { size: 'XL', stock: 10 },
      { size: 'XXL', stock: 5 },
    ],
  },
  {
    label: 'Celana (26–34)',
    variants: [
      { size: '26', stock: 6 },
      { size: '28', stock: 10 },
      { size: '30', stock: 10 },
      { size: '32', stock: 8 },
      { size: '34', stock: 4 },
    ],
  },
  {
    label: 'Sepatu (40–44)',
    variants: [
      { size: '40', stock: 4 },
      { size: '41', stock: 6 },
      { size: '42', stock: 8 },
      { size: '43', stock: 6 },
      { size: '44', stock: 4 },
    ],
  },
  {
    label: 'One Size (OS)',
    variants: [{ size: 'OS', stock: 20 }],
  },
];

const SUBCATEGORY_EXAMPLES: Record<'Pria' | 'Wanita' | 'Aksesoris', string> = {
  Pria: 'Pria // Esensial',
  Wanita: 'Wanita // Atasan',
  Aksesoris: 'Aksesoris // Tas',
};

interface ProductDetailFormProps {
  mode: 'create' | 'edit';
  initial?: AdminProductDetail;
  onSubmit: (input: AdminProductInput) => Promise<void>;
  onCancel: () => void;
}

const SectionHeader: React.FC<{ step: string; title: string; hint: string; icon: string }> = ({
  step,
  title,
  hint,
  icon,
}) => (
  <div className="flex items-start justify-between gap-space-sm pb-space-sm border-b border-border-hairline">
    <div className="flex items-start gap-3">
      <span className="w-7 h-7 bg-primary text-badge-promo font-label-caps text-label-caps font-bold flex items-center justify-center shrink-0">
        {step}
      </span>
      <div>
        <h3 className="font-headline-sm text-body-md uppercase tracking-tight font-bold text-primary">
          {title}
        </h3>
        <p className="font-body-sm text-body-sm text-outline">{hint}</p>
      </div>
    </div>
    <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-outline shrink-0">
      {icon}
    </span>
  </div>
);

export const ProductDetailForm: React.FC<ProductDetailFormProps> = ({
  mode,
  initial,
  onSubmit,
  onCancel,
}) => {
  const { admin } = useServices();
  const [name, setName] = useState(initial?.name ?? '');
  const [shortName, setShortName] = useState(initial?.shortName ?? '');
  const [sku, setSku] = useState(initial?.sku ?? '');
  const [category, setCategory] = useState<'Pria' | 'Wanita' | 'Aksesoris'>(initial?.category ?? 'Pria');
  const [subCategory, setSubCategory] = useState(initial?.subCategory ?? '');
  const [tagLabel, setTagLabel] = useState(initial?.tagLabel ?? (mode === 'create' ? 'Ready' : ''));
  const [badges, setBadges] = useState<AdminProductBadge[]>(
    initial?.badges && initial.badges.length > 0
      ? initial.badges
      : mode === 'create'
        ? [{ text: 'New Drop', variant: 'promo' }]
        : []
  );
  const [price, setPrice] = useState(initial ? String(initial.price) : '');
  const [originalPrice, setOriginalPrice] = useState(
    initial?.originalPrice != null ? String(initial.originalPrice) : ''
  );
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '');
  const [galleryText, setGalleryText] = useState((initial?.galleryUrls ?? []).join('\n'));
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState<string | null>(null);
  const [colors, setColors] = useState<{ name: string; hex: string }[]>(
    initial?.colors && initial.colors.length > 0
      ? initial.colors
      : [
          { name: 'Charcoal Black', hex: '#1C1C1C' },
          { name: 'Chalk White', hex: '#F5F5F0' },
        ]
  );
  const [variantsText, setVariantsText] = useState(
    initial?.variants && initial.variants.length > 0
      ? formatVariantsText(initial.variants)
      : 'S:10, M:15, L:15, XL:10'
  );
  const [defaultSize, setDefaultSize] = useState(initial?.defaultSize ?? '');
  const [fitNote, setFitNote] = useState(initial?.specs?.fitNote ?? '');
  const [materialTag, setMaterialTag] = useState(initial?.specs?.materialTag ?? '');
  const [density, setDensity] = useState(initial?.specs?.density ?? '');
  const [silhouette, setSilhouette] = useState(initial?.specs?.silhouette ?? '');
  const [detailLabel, setDetailLabel] = useState(initial?.specs?.detailLabel ?? 'Kerah');
  const [detailValue, setDetailValue] = useState(initial?.specs?.detailValue ?? '');
  const [carePointsText, setCarePointsText] = useState(
    initial?.specs?.carePoints && initial.specs.carePoints.length > 0
      ? initial.specs.carePoints.join('\n')
      : '• Cuci mesin air dingin (maks. 30°C) dengan warna serupa.\n• Jemur mendatar di tempat teduh; hindari pengering panas.'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedVariants = useMemo(() => parseVariants(variantsText) ?? [], [variantsText]);
  const galleryList = useMemo(
    () =>
      galleryText
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean),
    [galleryText]
  );

  const numericPrice = Number(price) || 0;
  const numericOrig = originalPrice.trim() !== '' ? Number(originalPrice) : null;
  const discountPct =
    numericOrig && numericOrig > numericPrice && numericPrice > 0
      ? Math.round(((numericOrig - numericPrice) / numericOrig) * 100)
      : null;

  const updateVariantRow = (index: number, patch: Partial<{ size: string; stock: number }>) => {
    const next = parsedVariants.map((item, i) => (i === index ? { ...item, ...patch } : item));
    setVariantsText(formatVariantsText(next));
  };

  const addVariantRow = () => {
    const next = [...parsedVariants, { size: 'XXL', stock: 5 }];
    setVariantsText(formatVariantsText(next));
  };

  const removeVariantRow = (index: number) => {
    if (parsedVariants.length <= 1) return;
    const next = parsedVariants.filter((_, i) => i !== index);
    setVariantsText(formatVariantsText(next));
  };

  const handleUploadFiles = async (files: FileList | null, target: 'main' | 'gallery') => {
    if (!files || files.length === 0 || uploading) return;
    setUploading(true);
    setError(null);
    try {
      let totalOrig = 0;
      let totalComp = 0;
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const compressed = await compressImage(file);
        totalOrig += compressed.originalSize;
        totalComp += compressed.compressedSize;
        const url = await admin.uploadProductImage(compressed.blob, compressed.fileName);
        uploadedUrls.push(url);
      }
      if (target === 'main' && uploadedUrls[0]) {
        setImageUrl(uploadedUrls[0]);
      } else if (target === 'gallery' && uploadedUrls.length > 0) {
        setGalleryText((prev) => [prev.trim(), ...uploadedUrls].filter(Boolean).join('\n'));
      }
      setUploadNote(
        `Unggah berhasil (${uploadedUrls.length} foto • dikompresi ${formatBytes(totalOrig)} → ${formatBytes(totalComp)})`
      );
    } catch (err) {
      setError(describeError(err));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || uploading) return;
    const parsedPrice = Number(price);
    const parsedOrig = originalPrice.trim() === '' ? null : Number(originalPrice);
    const variants = parseVariants(variantsText);
    const cleanColors = colors
      .map((c) => ({ name: c.name.trim(), hex: c.hex.trim() }))
      .filter((c) => c.name.length > 0 && /^#[0-9a-fA-F]{6}$/.test(c.hex));
    const cleanBadges = badges
      .map((b) => ({ text: b.text.trim(), variant: b.variant }))
      .filter((b) => b.text.length > 0);

    if (!name.trim()) return setError('Nama produk wajib diisi.');
    if (!sku.trim()) return setError('SKU wajib diisi.');
    if (price.trim() === '' || !Number.isInteger(parsedPrice) || parsedPrice < 0) {
      return setError('Harga harus berupa angka 0 atau lebih.');
    }
    if (parsedOrig !== null && (!Number.isInteger(parsedOrig) || parsedOrig < parsedPrice)) {
      return setError('Harga coret harus lebih besar atau sama dengan harga jual.');
    }
    if (cleanColors.length === 0) {
      return setError('Minimal satu warna valid harus diisi.');
    }
    if (!variants) {
      return setError('Format ukuran & stok tidak valid (contoh: S:10, M:15, L:10).');
    }

    const carePoints = carePointsText
      .split('\n')
      .map((pt) => pt.trim())
      .filter(Boolean);

    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        shortName: shortName.trim() || name.trim(),
        sku: sku.trim().toUpperCase(),
        category,
        subCategory: subCategory.trim(),
        tagLabel: tagLabel.trim(),
        badges: cleanBadges,
        price: parsedPrice,
        originalPrice: parsedOrig,
        imageUrl: imageUrl.trim() || undefined,
        galleryUrls: galleryList,
        colors: cleanColors,
        defaultSize: defaultSize.trim().toUpperCase() || variants[0]?.size,
        variants,
        specs: {
          density: density.trim(),
          silhouette: silhouette.trim(),
          detailLabel: detailLabel.trim(),
          detailValue: detailValue.trim(),
          fitNote: fitNote.trim(),
          materialTag: materialTag.trim(),
          carePoints,
        },
        isActive,
      });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-space-lg">
      {/* Form Top Bar */}
      <div className="bg-canvas-base border border-border-hairline p-space-md flex flex-wrap items-center justify-between gap-space-sm">
        <div>
          <span className="font-label-caps text-[10px] uppercase tracking-widest text-outline">
            Template Katalog UrbanStore
          </span>
          <h2 className="font-headline-sm text-headline-sm uppercase tracking-tight text-primary font-bold">
            {mode === 'create'
              ? 'Tambah Produk Baru'
              : `Edit Detail Produk: ${initial?.name ?? ''}`}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-space-md">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-surface-subtle border border-border-hairline font-label-caps text-label-caps uppercase cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              aria-label="Status Aktif Produk"
              className="w-4 h-4 accent-primary"
            />
            <span>{isActive ? 'Aktif di Toko' : 'Nonaktif'}</span>
          </label>
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 border border-border-hairline bg-canvas-base hover:border-border-strong font-label-caps text-label-caps uppercase text-outline hover:text-primary cursor-pointer transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>

      {/* Main 12-col grid: Form Sections (8) + Live Storefront Preview (4) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-space-lg items-start">
        <div className="xl:col-span-8 space-y-space-lg">
          {/* Bagian 1: Identitas, Kategori, Harga & Badge */}
          <section className="bg-canvas-base border border-border-hairline p-space-md md:p-space-lg space-y-space-md">
            <SectionHeader
              step="01"
              title="Identitas, Kategori & Harga"
              hint="Ditampilkan pada kartu produk di halaman beranda toko dan header halaman detail produk."
              icon="sell"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-space-md">
              <label className={`${labelClass} sm:col-span-2`}>
                <span>Nama Lengkap Produk *</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Oversized Heavyweight Tee - Charcoal"
                  aria-label="Nama Produk Baru"
                  className={inputClass}
                />
              </label>

              <label className={labelClass}>
                <span>SKU *</span>
                <input
                  value={sku}
                  onChange={(e) => setSku(e.target.value.toUpperCase())}
                  placeholder="URBN-CRG-99"
                  aria-label="SKU Produk Baru"
                  className={inputClass}
                />
              </label>

              <label className={`${labelClass} sm:col-span-2`}>
                <span>Nama Singkat (Judul Halaman Detail)</span>
                <input
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  placeholder="Oversized Heavyweight Tee"
                  aria-label="Nama Singkat Produk Baru"
                  className={inputClass}
                />
              </label>

              <label className={labelClass}>
                <span>Kategori Utama</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as typeof category)}
                  aria-label="Kategori Produk Baru"
                  className={inputClass}
                >
                  <option value="Pria">Pria</option>
                  <option value="Wanita">Wanita</option>
                  <option value="Aksesoris">Aksesoris</option>
                </select>
              </label>

              <label className={labelClass}>
                <span>Sub-Kategori (Kartu Katalog)</span>
                <input
                  value={subCategory}
                  onChange={(e) => setSubCategory(e.target.value)}
                  placeholder={SUBCATEGORY_EXAMPLES[category]}
                  aria-label="Sub Kategori Produk Baru"
                  className={inputClass}
                />
              </label>

              <label className={labelClass}>
                <span>Label Tag Kanan</span>
                <input
                  value={tagLabel}
                  onChange={(e) => setTagLabel(e.target.value)}
                  placeholder="Ready / Pure Linen / Tailored"
                  aria-label="Label Tag Produk Baru"
                  className={inputClass}
                />
              </label>

              <div className="hidden lg:block" />

              <label className={labelClass}>
                <span>Harga Jual (Rp) *</span>
                <input
                  type="number"
                  min={0}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="499000"
                  aria-label="Harga Produk Baru"
                  className={inputClass}
                />
              </label>

              <label className={labelClass}>
                <span>Harga Coret / Normal (Opsional)</span>
                <input
                  type="number"
                  min={0}
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="599000"
                  aria-label="Harga Coret Produk Baru"
                  className={inputClass}
                />
              </label>

              <div className="flex items-end pb-2">
                {discountPct ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-badge-promo text-text-on-accent font-label-caps text-[11px] uppercase font-bold">
                    Hemat {discountPct}% ({formatRupiah((numericOrig ?? 0) - numericPrice)})
                  </span>
                ) : (
                  <span className="font-body-sm text-body-sm text-outline">
                    Isi harga coret untuk menampilkan promo diskon di toko.
                  </span>
                )}
              </div>
            </div>

            {/* Badge Katalog */}
            <div className="pt-space-sm border-t border-border-hairline space-y-space-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-label-caps text-label-caps uppercase text-on-surface font-semibold">
                    Badge Sorotan Kartu Toko
                  </span>
                  <p className="font-body-sm text-body-sm text-outline">
                    Muncul di pojok kiri atas foto produk (mis. New Drop, 280 GSM, Best Seller).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBadges((prev) => [...prev, { text: '', variant: 'promo' }])}
                  className="px-3 py-1.5 border border-border-strong bg-canvas-base font-label-caps text-label-caps uppercase text-primary hover:bg-primary hover:text-on-primary cursor-pointer transition-colors"
                >
                  + Tambah Badge
                </button>
              </div>
              {badges.length === 0 ? (
                <p className="font-body-sm text-body-sm text-outline italic">
                  Belum ada badge sorotan.
                </p>
              ) : (
                <div className="space-y-2">
                  {badges.map((badge, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={badge.text}
                        placeholder="Teks badge (mis. New Drop, 280 GSM)"
                        aria-label={`Teks badge ${idx + 1}`}
                        onChange={(e) =>
                          setBadges((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, text: e.target.value } : item))
                          )
                        }
                        className={`${inputClass} flex-1 min-w-[180px]`}
                      />
                      <select
                        value={badge.variant}
                        aria-label={`Gaya badge ${idx + 1}`}
                        onChange={(e) =>
                          setBadges((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, variant: e.target.value as AdminProductBadge['variant'] }
                                : item
                            )
                          )
                        }
                        className={`${inputClass} w-40`}
                      >
                        <option value="promo">Promo (Neon Lime)</option>
                        <option value="dark">Gelap (Hitam)</option>
                        <option value="white">Putih (Bersih)</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setBadges((prev) => prev.filter((_, i) => i !== idx))}
                        className="px-2.5 py-2 text-error font-label-caps text-label-caps uppercase cursor-pointer hover:bg-error-container transition-colors"
                      >
                        Hapus
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Bagian 2: Foto Utama & Galeri */}
          <section className="bg-canvas-base border border-border-hairline p-space-md md:p-space-lg space-y-space-md">
            <SectionHeader
              step="02"
              title="Media Foto Utama & Galeri"
              hint="Rasio foto toko adalah 3:4 (portrait). Foto yang diunggah otomatis dikompresi."
              icon="photo_library"
            />

            <div className="grid grid-cols-1 md:grid-cols-12 gap-space-md items-start">
              <div className="md:col-span-8 space-y-space-sm">
                <label className={labelClass}>
                  <span>URL Foto Utama (atau unggah berkas)</span>
                  <input
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://... atau /uploads/products/..."
                    aria-label="URL Foto Produk Baru"
                    className={inputClass}
                  />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 border border-border-strong bg-surface-subtle text-primary font-label-caps text-label-caps uppercase font-bold cursor-pointer hover:bg-primary hover:text-on-primary transition-colors">
                    <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                      upload
                    </span>
                    <span>{uploading ? 'Mengunggah…' : 'Upload & Kompres Foto Utama'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploading}
                      aria-label="Upload Foto Utama"
                      onChange={(e) => void handleUploadFiles(e.target.files, 'main')}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>

              <div className="md:col-span-4">
                <div className="w-full max-w-[140px] aspect-[3/4] bg-surface-muted border border-border-hairline overflow-hidden flex items-center justify-center">
                  {imageUrl.trim() ? (
                    <img
                      src={imageUrl}
                      alt="Pratinjau foto utama"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-label-caps text-[10px] uppercase text-outline text-center px-2">
                      Belum ada foto utama
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-space-sm border-t border-border-hairline space-y-space-sm">
              <label className={labelClass}>
                <span>URL Foto Galeri Tambahan (1 URL per baris, opsional)</span>
                <textarea
                  rows={3}
                  value={galleryText}
                  onChange={(e) => setGalleryText(e.target.value)}
                  placeholder="https://.../foto-2.jpg&#10;https://.../foto-3.jpg"
                  aria-label="Galeri Foto Produk Baru"
                  className={inputClass}
                />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 border border-border-strong bg-surface-subtle text-primary font-label-caps text-label-caps uppercase font-bold cursor-pointer hover:bg-primary hover:text-on-primary transition-colors">
                  <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                    add_photo_alternate
                  </span>
                  <span>{uploading ? 'Mengunggah…' : 'Upload & Kompres Foto Galeri'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading}
                    aria-label="Upload Foto Galeri"
                    onChange={(e) => void handleUploadFiles(e.target.files, 'gallery')}
                    className="sr-only"
                  />
                </label>
                {galleryList.length > 0 && (
                  <span className="font-label-caps text-[11px] uppercase text-outline">
                    {galleryList.length} foto galeri tambahan
                  </span>
                )}
              </div>

              {galleryList.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {galleryList.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="relative w-16 h-20 bg-surface-muted border border-border-hairline overflow-hidden group"
                    >
                      <img
                        src={url}
                        alt={`Galeri ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label={`Hapus foto galeri ${idx + 1}`}
                        onClick={() =>
                          setGalleryText(galleryList.filter((_, i) => i !== idx).join('\n'))
                        }
                        className="absolute top-0.5 right-0.5 w-5 h-5 bg-primary/85 text-on-primary flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[13px]">
                          close
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {uploadNote && (
                <p className="font-body-sm text-body-sm text-primary bg-surface-subtle border-l-2 border-badge-promo px-3 py-1.5">
                  {uploadNote}
                </p>
              )}
            </div>
          </section>

          {/* Bagian 3: Varian Warna, Ukuran & Stok */}
          <section className="bg-canvas-base border border-border-hairline p-space-md md:p-space-lg space-y-space-md">
            <SectionHeader
              step="03"
              title="Varian Warna, Ukuran & Stok"
              hint="Menentukan pilihan swatch warna dan ketersediaan ukuran pada panel pembelian toko."
              icon="palette"
            />

            {/* Daftar Warna */}
            <div className="space-y-space-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label-caps text-label-caps uppercase text-on-surface font-semibold">
                  Daftar Warna (Color Swatch)
                </span>
                <button
                  type="button"
                  onClick={() => setColors((prev) => [...prev, { name: '', hex: '#333333' }])}
                  className="px-3 py-1.5 border border-border-strong bg-canvas-base font-label-caps text-label-caps uppercase text-primary hover:bg-primary hover:text-on-primary cursor-pointer transition-colors"
                >
                  + Tambah Warna
                </button>
              </div>
              <div className="space-y-2">
                {colors.map((c, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center gap-2 p-2 bg-surface-subtle border border-border-hairline"
                  >
                    <input
                      type="color"
                      value={c.hex}
                      aria-label={`Pilih warna ${idx + 1}`}
                      onChange={(e) =>
                        setColors((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, hex: e.target.value } : item))
                        )
                      }
                      className="w-10 h-9 p-0.5 bg-canvas-base border border-border-hairline cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={c.name}
                      placeholder="Nama warna (mis. Charcoal Black)"
                      aria-label={`Nama warna ${idx + 1}`}
                      onChange={(e) =>
                        setColors((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                        )
                      }
                      className={`${inputClass} flex-1 min-w-[180px] bg-canvas-base`}
                    />
                    <span className="font-mono text-body-sm text-outline w-20 text-center">
                      {c.hex.toUpperCase()}
                    </span>
                    {colors.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setColors((prev) => prev.filter((_, i) => i !== idx))}
                        className="px-2.5 py-1.5 text-error font-label-caps text-label-caps uppercase cursor-pointer hover:bg-error-container transition-colors"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Ukuran & Stok */}
            <div className="pt-space-sm border-t border-border-hairline space-y-space-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label-caps text-label-caps uppercase text-on-surface font-semibold">
                  Varian Ukuran &amp; Stok
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SIZE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setVariantsText(formatVariantsText(preset.variants));
                        setDefaultSize(preset.variants[Math.min(1, preset.variants.length - 1)]?.size ?? '');
                      }}
                      className="px-2 py-1 bg-surface-subtle hover:bg-badge-promo hover:text-text-on-accent border border-border-hairline font-label-caps text-[10px] uppercase text-on-surface-variant cursor-pointer transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {parsedVariants.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {parsedVariants.map((v, idx) => (
                    <div
                      key={`${v.size}-${idx}`}
                      className="bg-surface-subtle border border-border-hairline p-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <input
                          type="text"
                          value={v.size}
                          aria-label={`Kode ukuran ${idx + 1}`}
                          onChange={(e) =>
                            updateVariantRow(idx, { size: e.target.value.toUpperCase() })
                          }
                          className="w-14 bg-canvas-base border border-border-hairline px-2 py-1 font-label-caps text-label-caps uppercase font-bold text-primary outline-none focus:border-border-strong"
                        />
                        {parsedVariants.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Hapus ukuran ${v.size}`}
                            onClick={() => removeVariantRow(idx)}
                            className="text-outline hover:text-error cursor-pointer"
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                              close
                            </span>
                          </button>
                        )}
                      </div>
                      <label className="flex items-center justify-between gap-1 font-label-sm text-[11px] text-outline">
                        <span>Stok</span>
                        <input
                          type="number"
                          min={0}
                          value={v.stock}
                          aria-label={`Jumlah stok ${v.size}`}
                          onChange={(e) =>
                            updateVariantRow(idx, { stock: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-16 bg-canvas-base border border-border-hairline px-2 py-1 font-body-sm text-body-sm text-right text-primary outline-none focus:border-border-strong"
                        />
                      </label>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={addVariantRow}
                    className="border border-dashed border-border-strong bg-canvas-base hover:bg-surface-subtle p-2 flex flex-col items-center justify-center gap-1 font-label-caps text-[11px] uppercase text-primary cursor-pointer transition-colors"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                      add
                    </span>
                    <span>Tambah Ukuran</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-md pt-1">
                <label className={`${labelClass} sm:col-span-2`}>
                  <span>Format Ringkas Ukuran:Stok (pisahkan koma)</span>
                  <input
                    value={variantsText}
                    onChange={(e) => setVariantsText(e.target.value)}
                    placeholder="S:10, M:15, L:15, XL:10"
                    aria-label="Ukuran dan Stok Awal"
                    className={inputClass}
                  />
                </label>

                <label className={labelClass}>
                  <span>Ukuran Default Terpilih</span>
                  <input
                    value={defaultSize}
                    onChange={(e) => setDefaultSize(e.target.value.toUpperCase())}
                    placeholder={parsedVariants[0]?.size || 'M'}
                    aria-label="Ukuran Default Produk Baru"
                    className={inputClass}
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Bagian 4: Spesifikasi, Catatan Fitting & Perawatan */}
          <section className="bg-canvas-base border border-border-hairline p-space-md md:p-space-lg space-y-space-md">
            <SectionHeader
              step="04"
              title="Spesifikasi, Catatan Fitting & Perawatan"
              hint="Ditampilkan pada overlay foto utama, 3 strip spesifikasi kain, dan tab Material & Perawatan di PDP."
              icon="straighten"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-space-md">
              <label className={`${labelClass} sm:col-span-2`}>
                <span>Catatan Fitting (Overlay Bawah Foto)</span>
                <input
                  value={fitNote}
                  onChange={(e) => setFitNote(e.target.value)}
                  placeholder="Model tinggi 182 cm, berat 72 kg mengenakan ukuran L"
                  aria-label="Catatan Fitting Produk Baru"
                  className={inputClass}
                />
              </label>

              <label className={labelClass}>
                <span>Tag Material (Badge Foto)</span>
                <input
                  value={materialTag}
                  onChange={(e) => setMaterialTag(e.target.value)}
                  placeholder="100% Cotton 24S"
                  aria-label="Material Produk Baru"
                  className={inputClass}
                />
              </label>

              <label className={labelClass}>
                <span>Kerapatan Kain / Gramasi</span>
                <input
                  value={density}
                  onChange={(e) => setDensity(e.target.value)}
                  placeholder="240 GSM"
                  aria-label="Gramasi Produk Baru"
                  className={inputClass}
                />
              </label>

              <label className={labelClass}>
                <span>Potongan Siluet</span>
                <input
                  value={silhouette}
                  onChange={(e) => setSilhouette(e.target.value)}
                  placeholder="Boxy Oversized"
                  aria-label="Siluet Produk Baru"
                  className={inputClass}
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className={labelClass}>
                  <span>Label Detail</span>
                  <input
                    value={detailLabel}
                    onChange={(e) => setDetailLabel(e.target.value)}
                    placeholder="Kerah"
                    aria-label="Label Detail Produk Baru"
                    className={inputClass}
                  />
                </label>
                <label className={labelClass}>
                  <span>Nilai Detail</span>
                  <input
                    value={detailValue}
                    onChange={(e) => setDetailValue(e.target.value)}
                    placeholder="Rib 2.5cm"
                    aria-label="Nilai Detail Produk Baru"
                    className={inputClass}
                  />
                </label>
              </div>

              <label className={`${labelClass} sm:col-span-2 lg:col-span-3`}>
                <span>Poin Material &amp; Perawatan (1 poin per baris)</span>
                <textarea
                  rows={3}
                  value={carePointsText}
                  onChange={(e) => setCarePointsText(e.target.value)}
                  aria-label="Poin Perawatan Produk Baru"
                  className={inputClass}
                />
              </label>
            </div>
          </section>
        </div>

        {/* Right Sticky Column: Live Storefront Card Preview */}
        <aside className="xl:col-span-4 xl:sticky xl:top-20 space-y-space-md">
          <div className="bg-canvas-base border border-border-hairline p-space-md space-y-space-sm">
            <div className="flex items-center justify-between border-b border-border-hairline pb-2">
              <span className="font-label-caps text-label-caps uppercase font-bold text-primary">
                Pratinjau Kartu Toko
              </span>
              <span
                className={`px-2 py-0.5 font-label-caps text-[10px] uppercase font-bold ${
                  isActive ? 'bg-badge-promo text-text-on-accent' : 'bg-surface-muted text-outline'
                }`}
              >
                {isActive ? 'Tayang' : 'Draft'}
              </span>
            </div>

            {/* Simulated Storefront Product Card */}
            <div className="border border-border-hairline p-2 bg-canvas-base">
              <div className="relative w-full aspect-[3/4] bg-surface-muted overflow-hidden flex items-center justify-center">
                {imageUrl.trim() ? (
                  <img
                    src={imageUrl}
                    alt={name || 'Pratinjau produk'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center p-4 text-outline">
                    <span aria-hidden="true" className="material-symbols-outlined text-[32px] block mb-1">
                      checkroom
                    </span>
                    <span className="font-label-caps text-[10px] uppercase">Foto Produk 3:4</span>
                  </div>
                )}

                {badges.some((b) => b.text.trim()) && (
                  <div className="absolute top-2 left-2 flex flex-col gap-1">
                    {badges
                      .filter((b) => b.text.trim())
                      .map((b, i) => (
                        <span
                          key={i}
                          className={`px-2 py-0.5 font-label-caps text-[10px] uppercase font-bold shadow-sm ${
                            b.variant === 'promo'
                              ? 'bg-badge-promo text-text-on-accent'
                              : b.variant === 'dark'
                                ? 'bg-primary text-on-primary'
                                : 'bg-canvas-base text-primary'
                          }`}
                        >
                          {b.text}
                        </span>
                      ))}
                  </div>
                )}

                {(fitNote.trim() || materialTag.trim()) && (
                  <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-primary/75 via-primary/25 to-transparent p-2.5 text-on-primary flex items-end justify-between gap-2">
                    <p className="font-body-sm text-[11px] leading-tight line-clamp-2">
                      {fitNote.trim() || 'Catatan fitting'}
                    </p>
                    {materialTag.trim() && (
                      <span className="font-label-caps text-[9px] uppercase bg-canvas-base/20 px-1.5 py-0.5 shrink-0">
                        {materialTag}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-outline">
                  <span className="font-label-caps text-[10px] uppercase truncate">
                    {subCategory.trim() || SUBCATEGORY_EXAMPLES[category]}
                  </span>
                  {tagLabel.trim() && (
                    <span className="font-label-caps text-[10px] text-badge-soldout bg-surface-muted px-1.5 py-0.5 shrink-0">
                      {tagLabel}
                    </span>
                  )}
                </div>

                <p className="font-body-md text-body-md text-primary font-semibold line-clamp-1">
                  {name.trim() || 'Nama Lengkap Produk'}
                </p>

                <div className="flex items-center gap-1.5">
                  {colors
                    .filter((c) => /^#[0-9a-fA-F]{6}$/.test(c.hex))
                    .map((c, idx) => (
                      <span
                        key={idx}
                        style={{ backgroundColor: c.hex }}
                        title={c.name || c.hex}
                        className="w-3.5 h-3.5 rounded-full border border-border-hairline inline-block"
                      />
                    ))}
                </div>

                <div className="flex items-baseline gap-2 pt-1">
                  <span className="font-price-display text-price-display text-primary">
                    {formatRupiah(numericPrice)}
                  </span>
                  {numericOrig && numericOrig > numericPrice && (
                    <span className="font-price-strike text-price-strike text-outline line-through">
                      {formatRupiah(numericOrig)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Mini PDP Spec Strip */}
            <div className="grid grid-cols-3 gap-1.5 text-center pt-1">
              <div className="bg-surface-subtle border border-border-hairline p-1.5">
                <span className="font-label-caps text-[9px] uppercase block text-outline">Kain</span>
                <span className="font-body-sm text-[11px] font-bold text-primary truncate block">
                  {density.trim() || '—'}
                </span>
              </div>
              <div className="bg-surface-subtle border border-border-hairline p-1.5">
                <span className="font-label-caps text-[9px] uppercase block text-outline">Siluet</span>
                <span className="font-body-sm text-[11px] font-bold text-primary truncate block">
                  {silhouette.trim() || '—'}
                </span>
              </div>
              <div className="bg-surface-subtle border border-border-hairline p-1.5">
                <span className="font-label-caps text-[9px] uppercase block text-outline truncate">
                  {detailLabel.trim() || 'Detail'}
                </span>
                <span className="font-body-sm text-[11px] font-bold text-primary truncate block">
                  {detailValue.trim() || '—'}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Form Footer Action Bar */}
      <div className="bg-canvas-base border border-border-strong p-space-md flex flex-wrap items-center justify-between gap-space-sm">
        <div className="min-w-0 flex-1">
          {error ? (
            <p role="alert" className="text-error font-body-sm text-body-sm font-medium">
              {error}
            </p>
          ) : (
            <p className="font-body-sm text-body-sm text-on-surface-variant">
              Perubahan akan langsung tersinkronisasi dengan katalog dan halaman detail produk toko.
            </p>
          )}
        </div>
        <div className="flex items-center gap-space-sm shrink-0">
          <button
            type="button"
            onClick={onCancel}
            className="px-space-md py-2.5 border border-border-hairline bg-canvas-base hover:border-border-strong font-label-caps text-label-caps uppercase cursor-pointer transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={busy || uploading}
            className="px-space-lg py-2.5 bg-primary text-on-primary hover:bg-badge-promo hover:text-text-on-accent disabled:opacity-60 font-label-caps text-label-caps uppercase font-bold cursor-pointer transition-colors"
          >
            {busy
              ? 'Menyimpan…'
              : mode === 'create'
                ? 'Simpan Produk Baru'
                : 'Simpan Perubahan'}
          </button>
        </div>
      </div>
    </form>
  );
};
