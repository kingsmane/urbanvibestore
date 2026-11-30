import React from 'react';
import { formatRupiah, formatEtaRange } from '../../data/storeData';
import { qualifiesForFreeShipping } from '../../lib/pricing';
import type { RajaOngkirRate } from '../../lib/rajaongkir';
import type { CourierOption } from '../../services/types';
import type { Courier } from './types';

interface CourierStepProps {
  subtotal: number;
  couriers: CourierOption[];
  rajaOngkirRates?: RajaOngkirRate[];
  rajaOngkirConfigured?: boolean;
  rajaOngkirLoading?: boolean;
  rajaOngkirNote?: string | null;
  weightGrams?: number;
  setActiveStep: (step: 1 | 2 | 3) => void;
  selectedCourier: Courier;
  setSelectedCourier: (c: Courier) => void;
}

const formatEtaDesc = (c: CourierOption): string => {
  if (c.etaMaxDays === 0) {
    return 'Estimasi tiba: Maksimal 3 Jam sejak dipickup dari Warehouse';
  }
  if (c.etaMinDays === c.etaMaxDays) {
    return `Estimasi tiba: ${c.etaMinDays} Hari Kerja (Pukul 09.00 - 18.00 WIB)`;
  }
  return `Estimasi tiba: ${c.etaMinDays} – ${c.etaMaxDays} Hari Kerja • Pelacakan Real-time`;
};

const getBadgeInfo = (c: CourierOption, index: number): { label: string; className: string } => {
  if (c.freeShippingEligible) {
    return { label: 'Gratis ≥ 500rb', className: 'bg-badge-promo text-text-on-accent' };
  }
  if (c.etaMaxDays === 0) {
    return { label: 'Prioritas', className: 'bg-badge-soldout text-on-primary' };
  }
  if (c.etaMaxDays === 1) {
    return { label: 'Besok Tiba', className: 'bg-surface-variant text-on-surface-variant' };
  }
  if (index === 0) {
    return { label: 'Rekomendasi', className: 'bg-badge-promo text-text-on-accent' };
  }
  return { label: c.tier || 'Reguler', className: 'bg-surface-variant text-on-surface-variant' };
};

export const CourierStep: React.FC<CourierStepProps> = ({
  subtotal,
  couriers,
  rajaOngkirRates = [],
  rajaOngkirConfigured = false,
  rajaOngkirLoading = false,
  rajaOngkirNote = null,
  weightGrams,
  setActiveStep,
  selectedCourier,
  setSelectedCourier,
}) => {
  const usingLiveRates = rajaOngkirConfigured && rajaOngkirRates.length > 0;

  return (
    <section
      onClick={() => setActiveStep(2)}
      className="bg-canvas-base p-space-lg shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-space-md">
        <div className="flex items-center gap-space-xs">
          <span className="w-2.5 h-2.5 bg-secondary inline-block"></span>
          <h2 className="font-headline-md text-headline-md uppercase text-on-surface tracking-tight">
            02. Opsi Ekspedisi
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {usingLiveRates && (
            <span className="font-label-caps text-[10px] uppercase bg-badge-promo text-text-on-accent px-2 py-0.5 font-bold">
              Tarif Live RajaOngkir{weightGrams ? ` • ${weightGrams}g` : ''}
            </span>
          )}
          <span className="font-label-caps text-label-caps uppercase text-secondary bg-surface-container px-2 py-0.5">
            Asuransi Paket Aktif
          </span>
        </div>
      </div>

      {rajaOngkirLoading && (
        <p role="status" className="font-body-sm text-body-sm text-outline mb-space-sm">
          Menghitung ongkir real-time dari RajaOngkir…
        </p>
      )}
      {rajaOngkirNote && rajaOngkirConfigured && rajaOngkirRates.length === 0 && (
        <p className="font-body-sm text-body-sm text-on-surface-variant mb-space-sm">
          {rajaOngkirNote}
        </p>
      )}

      <div className="space-y-space-xs">
        {usingLiveRates
          ? rajaOngkirRates.map((rate, index) => {
              const isSelected = selectedCourier.id === rate.id;
              const matchedBackend =
                couriers.find((c) => c.id.startsWith(rate.courierCode)) ?? couriers[0];
              const freeEligible = matchedBackend?.freeShippingEligible ?? false;
              const freeQualified = qualifiesForFreeShipping(subtotal, {
                id: rate.id,
                cost: rate.cost,
                freeShippingEligible: freeEligible,
              });

              return (
                <label
                  key={rate.id}
                  onClick={() =>
                    setSelectedCourier({
                      id: rate.id,
                      backendCourierId: matchedBackend?.id ?? 'jnt',
                      name: `${rate.courierName} (${rate.service})`,
                      cost: rate.cost,
                      eta: rate.etd,
                      freeShippingEligible: freeEligible,
                    })
                  }
                  className={`block p-space-md text-on-surface cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-surface-container'
                      : 'bg-surface-subtle hover:bg-surface-muted'
                  }`}
                >
                  <div className="flex items-start justify-between gap-space-sm">
                    <div className="flex items-start gap-space-sm">
                      <input
                        type="radio"
                        name="courier_choice"
                        checked={isSelected}
                        onChange={() => {}}
                        className="mt-1 w-4 h-4 accent-primary"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-space-xs">
                          <span className="font-headline-sm text-headline-sm uppercase text-on-surface font-bold">
                            {rate.courierName} — {rate.service}
                          </span>
                          {index === 0 && (
                            <span className="font-label-caps text-[10px] px-1.5 py-0.5 font-bold uppercase tracking-wider bg-badge-promo text-text-on-accent">
                              Termurah
                            </span>
                          )}
                        </div>
                        <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                          {rate.description || 'Layanan Pengiriman Domestik'} • Estimasi {rate.etd}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-price-display text-price-display text-on-surface block font-bold">
                        {freeQualified ? 'Gratis' : formatRupiah(rate.cost)}
                      </span>
                      {freeQualified && (
                        <span className="font-body-sm text-body-sm text-outline line-through block">
                          {formatRupiah(rate.cost)}
                        </span>
                      )}
                      <span className="font-label-caps text-label-caps text-outline uppercase">
                        {rate.service}
                      </span>
                    </div>
                  </div>
                </label>
              );
            })
          : couriers.map((cOption, index) => {
              const isSelected = selectedCourier.id === cOption.id;
              const badge = getBadgeInfo(cOption, index);
              const etaStr =
                cOption.etaMaxDays === 0
                  ? 'Hari ini (Maks 3 Jam)'
                  : formatEtaRange(new Date(), cOption.etaMinDays, cOption.etaMaxDays);
              const freeQualified = qualifiesForFreeShipping(subtotal, {
                id: cOption.id,
                cost: cOption.baseCost,
                freeShippingEligible: cOption.freeShippingEligible,
              });

              return (
                <label
                  key={cOption.id}
                  onClick={() =>
                    setSelectedCourier({
                      id: cOption.id,
                      name: cOption.name,
                      cost: cOption.baseCost,
                      eta: etaStr,
                      freeShippingEligible: cOption.freeShippingEligible,
                    })
                  }
                  className={`block p-space-md text-on-surface cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-surface-container'
                      : 'bg-surface-subtle hover:bg-surface-muted'
                  }`}
                >
                  <div className="flex items-start justify-between gap-space-sm">
                    <div className="flex items-start gap-space-sm">
                      <input
                        type="radio"
                        name="courier_choice"
                        checked={isSelected}
                        onChange={() => {}}
                        className="mt-1 w-4 h-4 accent-primary"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-space-xs">
                          <span className="font-headline-sm text-headline-sm uppercase text-on-surface font-bold">
                            {cOption.name}
                          </span>
                          <span
                            className={`font-label-caps text-[10px] px-1.5 py-0.5 font-bold uppercase tracking-wider ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                          {formatEtaDesc(cOption)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-price-display text-price-display text-on-surface block font-bold">
                        {freeQualified ? 'Gratis' : formatRupiah(cOption.baseCost)}
                      </span>
                      {freeQualified && (
                        <span className="font-body-sm text-body-sm text-outline line-through block">
                          {formatRupiah(cOption.baseCost)}
                        </span>
                      )}
                      <span className="font-label-caps text-label-caps text-outline uppercase">
                        {cOption.tier}
                      </span>
                    </div>
                  </div>
                </label>
              );
            })}
      </div>
    </section>
  );
};
