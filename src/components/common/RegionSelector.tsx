import React, { useEffect, useState } from 'react';
import {
  FALLBACK_PROVINCES,
  fetchDistricts,
  fetchProvinces,
  fetchRegencies,
  findRegionByName,
  type RegionItem,
} from '../../lib/regions';

interface RegionSelectorProps {
  provinsi: string;
  setProvinsi: (v: string) => void;
  kota: string;
  setKota: (v: string) => void;
  kecamatan: string;
  setKecamatan: (v: string) => void;
  idPrefix?: string;
  labelClassName?: string;
  selectWrapperClassName?: string;
  selectClassName?: string;
}

export const RegionSelector: React.FC<RegionSelectorProps> = ({
  provinsi,
  setProvinsi,
  kota,
  setKota,
  kecamatan,
  setKecamatan,
  idPrefix = 'select',
  labelClassName = 'font-label-caps text-label-caps uppercase text-on-surface tracking-wider block',
  selectWrapperClassName = 'relative bg-surface-subtle',
  selectClassName = 'w-full bg-transparent p-space-sm font-body-md text-body-md text-on-surface outline-none appearance-none pr-8',
}) => {
  const [provinces, setProvinces] = useState<RegionItem[]>(FALLBACK_PROVINCES);
  const [regencies, setRegencies] = useState<RegionItem[]>([]);
  const [districts, setDistricts] = useState<RegionItem[]>([]);

  const [loadingProv, setLoadingProv] = useState(true);
  const [loadingReg, setLoadingReg] = useState(false);
  const [loadingDist, setLoadingDist] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingProv(true);
    void fetchProvinces()
      .then((list) => {
        if (!active || list.length === 0) return;
        setProvinces(list);
        const matched = findRegionByName(list, provinsi);
        if (!matched) {
          setProvinsi(list[0].name);
        } else if (matched.name !== provinsi) {
          setProvinsi(matched.name);
        }
      })
      .finally(() => {
        if (active) setLoadingProv(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedProvince = findRegionByName(provinces, provinsi) ?? provinces[0];

  useEffect(() => {
    if (!selectedProvince) return;
    let active = true;
    setLoadingReg(true);
    void fetchRegencies(selectedProvince.code)
      .then((list) => {
        if (!active) return;
        setRegencies(list);
        if (list.length === 0) {
          setKota('');
          return;
        }
        const matched = findRegionByName(list, kota);
        if (!matched) {
          setKota(list[0].name);
        } else if (matched.name !== kota) {
          setKota(matched.name);
        }
      })
      .finally(() => {
        if (active) setLoadingReg(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProvince?.code]);

  const selectedRegency = findRegionByName(regencies, kota) ?? regencies[0];

  useEffect(() => {
    if (!selectedRegency) {
      setDistricts([]);
      return;
    }
    let active = true;
    setLoadingDist(true);
    void fetchDistricts(selectedRegency.code)
      .then((list) => {
        if (!active) return;
        setDistricts(list);
        if (list.length === 0) {
          setKecamatan('');
          return;
        }
        const matched = findRegionByName(list, kecamatan);
        if (!matched) {
          setKecamatan(list[0].name);
        } else if (matched.name !== kecamatan) {
          setKecamatan(matched.name);
        }
      })
      .finally(() => {
        if (active) setLoadingDist(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRegency?.code]);

  return (
    <>
      <div className="space-y-space-xs">
        <label className={labelClassName} htmlFor={`${idPrefix}-provinsi`}>
          Provinsi
        </label>
        <div className={selectWrapperClassName}>
          <select
            id={`${idPrefix}-provinsi`}
            value={selectedProvince?.name ?? provinsi}
            disabled={loadingProv && provinces.length === 0}
            onChange={(e) => setProvinsi(e.target.value)}
            className={selectClassName}
          >
            {provinces.map((p) => (
              <option key={p.code} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-outline text-[18px]">
            expand_more
          </span>
        </div>
      </div>

      <div className="space-y-space-xs">
        <label className={labelClassName} htmlFor={`${idPrefix}-kota`}>
          Kota / Kab.
        </label>
        <div className={selectWrapperClassName}>
          <select
            id={`${idPrefix}-kota`}
            value={selectedRegency?.name ?? kota}
            disabled={loadingReg || regencies.length === 0}
            onChange={(e) => setKota(e.target.value)}
            className={selectClassName}
          >
            {regencies.length === 0 ? (
              <option value={kota}>{loadingReg ? 'Memuat kota…' : kota || 'Pilih Kota'}</option>
            ) : (
              regencies.map((r) => (
                <option key={r.code} value={r.name}>
                  {r.name}
                </option>
              ))
            )}
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-outline text-[18px]">
            expand_more
          </span>
        </div>
      </div>

      <div className="space-y-space-xs">
        <label className={labelClassName} htmlFor={`${idPrefix}-kecamatan`}>
          Kecamatan
        </label>
        <div className={selectWrapperClassName}>
          <select
            id={`${idPrefix}-kecamatan`}
            value={findRegionByName(districts, kecamatan)?.name ?? kecamatan}
            disabled={loadingDist || districts.length === 0}
            onChange={(e) => setKecamatan(e.target.value)}
            className={selectClassName}
          >
            {districts.length === 0 ? (
              <option value={kecamatan}>
                {loadingDist ? 'Memuat kecamatan…' : kecamatan || 'Pilih Kecamatan'}
              </option>
            ) : (
              districts.map((d) => (
                <option key={d.code} value={d.name}>
                  {d.name}
                </option>
              ))
            )}
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-outline text-[18px]">
            expand_more
          </span>
        </div>
      </div>
    </>
  );
};
