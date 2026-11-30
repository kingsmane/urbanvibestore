import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ITEM_WEIGHT_GRAMS,
  estimateCartWeightGrams,
  parseRajaOngkirEtd,
} from './rajaongkir';

describe('rajaongkir helpers', () => {
  it('menghitung estimasi berat paket berdasarkan jumlah item', () => {
    expect(estimateCartWeightGrams(0)).toBe(DEFAULT_ITEM_WEIGHT_GRAMS);
    expect(estimateCartWeightGrams(3)).toBe(3 * DEFAULT_ITEM_WEIGHT_GRAMS);
  });

  it('mem-parsing format ETD RajaOngkir menjadi rentang hari', () => {
    expect(parseRajaOngkirEtd('2-3 day')).toEqual({ min: 2, max: 3 });
    expect(parseRajaOngkirEtd('1')).toEqual({ min: 1, max: 1 });
    expect(parseRajaOngkirEtd('1-2 HARI')).toEqual({ min: 1, max: 2 });
    expect(parseRajaOngkirEtd('Same Day 3 Jam')).toEqual({ min: 0, max: 0 });
    expect(parseRajaOngkirEtd('')).toEqual({ min: 2, max: 3 });
  });
});
