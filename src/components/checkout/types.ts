export type PaymentMethod = 'qris' | 'va' | 'cc';

export interface Courier {
  id: string;
  /** ID kurir pada tabel database `couriers` saat menggunakan tarif live RajaOngkir. */
  backendCourierId?: string;
  name: string;
  cost: number;
  eta: string;
  freeShippingEligible?: boolean;
}

export interface Voucher {
  code: string;
  amount: number;
}
