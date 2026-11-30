/** Subtotal minimum (sebelum kupon) agar kurir reguler gratis. Lihat kebijakan di halaman produk. */
export const FREE_SHIPPING_MIN_SUBTOTAL = 500000;
/** Biaya layanan sistem (ditampilkan di ringkasan; server memakai app_settings.service_fee). */
export const SERVICE_FEE = 1000;
/** Hanya kurir reguler yang digratiskan; kurir lebih cepat tetap berbayar penuh. */
export const FREE_SHIPPING_COURIER_ID = 'jnt';

interface CourierLike {
  id: string;
  cost: number;
  freeShippingEligible?: boolean;
}

export function qualifiesForFreeShipping(subtotal: number, courier: CourierLike): boolean {
  const eligible =
    courier.freeShippingEligible !== undefined
      ? courier.freeShippingEligible
      : courier.id === FREE_SHIPPING_COURIER_ID;
  return eligible && subtotal >= FREE_SHIPPING_MIN_SUBTOTAL;
}

export function calculateShippingFee(subtotal: number, courier: CourierLike): number {
  return qualifiesForFreeShipping(subtotal, courier) ? 0 : courier.cost;
}

/** Sisa belanja agar mencapai gratis ongkir; 0 bila sudah tercapai. */
export function amountToFreeShipping(subtotal: number): number {
  return Math.max(0, FREE_SHIPPING_MIN_SUBTOTAL - subtotal);
}
