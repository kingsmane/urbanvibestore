import { describe, expect, it } from 'vitest';
import {
  FALLBACK_PROVINCES,
  findRegionByName,
  normalizeRegionName,
} from './regions';

describe('regions helpers', () => {
  it('merapikan kapitalisasi nama wilayah Indonesia dengan benar', () => {
    expect(normalizeRegionName('DKI JAKARTA')).toBe('DKI Jakarta');
    expect(normalizeRegionName('DI YOGYAKARTA')).toBe('DI Yogyakarta');
    expect(normalizeRegionName('KOTA JAKARTA SELATAN')).toBe('Kota Jakarta Selatan');
    expect(normalizeRegionName('KABUPATEN BANDUNG BARAT')).toBe('Kabupaten Bandung Barat');
  });

  it('mencocokkan nama wilayah secara tepat maupun parsial', () => {
    expect(findRegionByName(FALLBACK_PROVINCES, 'dki jakarta')?.code).toBe('31');
    expect(findRegionByName(FALLBACK_PROVINCES, 'Jawa Barat')?.code).toBe('32');
  });
});
