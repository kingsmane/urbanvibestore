import { formatRupiah, OrderStatus } from '../../data/storeData';
import type { AdminOrder, AdminProduct } from '../../services/types';

export type PeriodPreset = 'ALL' | 'TODAY' | '7D' | '30D' | 'THIS_MONTH' | 'CUSTOM';

export interface DashboardFilter {
  period: PeriodPreset;
  startDate: string;
  endDate: string;
  status: 'SEMUA' | OrderStatus;
  courier: string;
  paymentMethod: string;
}

const PAID_STATUSES = new Set<OrderStatus>(['PAID', 'PROCESSING', 'IN_TRANSIT', 'COMPLETED']);

export function filterDashboardOrders(
  orders: AdminOrder[],
  filter: DashboardFilter,
  now = new Date()
): AdminOrder[] {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msDay = 24 * 60 * 60 * 1000;

  let minTime: number | null = null;
  let maxTime: number | null = null;

  switch (filter.period) {
    case 'TODAY':
      minTime = startOfToday;
      maxTime = startOfToday + msDay - 1;
      break;
    case '7D':
      minTime = startOfToday - 6 * msDay;
      maxTime = now.getTime();
      break;
    case '30D':
      minTime = startOfToday - 29 * msDay;
      maxTime = now.getTime();
      break;
    case 'THIS_MONTH':
      minTime = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      maxTime = now.getTime();
      break;
    case 'CUSTOM':
      if (filter.startDate) {
        minTime = new Date(`${filter.startDate}T00:00:00`).getTime();
      }
      if (filter.endDate) {
        maxTime = new Date(`${filter.endDate}T23:59:59.999`).getTime();
      }
      break;
    default:
      break;
  }

  return orders.filter((o) => {
    const createdMs = new Date(o.createdAt).getTime();
    if (minTime !== null && Number.isFinite(createdMs) && createdMs < minTime) return false;
    if (maxTime !== null && Number.isFinite(createdMs) && createdMs > maxTime) return false;
    if (filter.status !== 'SEMUA' && o.status !== filter.status) return false;
    if (filter.courier !== 'SEMUA' && o.courierName !== filter.courier) return false;
    if (filter.paymentMethod !== 'SEMUA' && o.paymentMethod !== filter.paymentMethod) return false;
    return true;
  });
}

export interface DashboardSummary {
  totalOrders: number;
  paidOrdersCount: number;
  paidRevenue: number;
  totalDiscount: number;
  averageOrderValue: number;
  paymentConversionPct: number;
  totalUnitsSold: number;
  statusBreakdown: { status: OrderStatus; count: number; pct: number }[];
  courierBreakdown: { name: string; count: number; revenue: number }[];
  paymentBreakdown: { method: string; count: number; revenue: number }[];
  topProducts: { name: string; units: number; revenue: number }[];
  insights: string[];
}

export function computeDashboardSummary(
  filteredOrders: AdminOrder[],
  products: AdminProduct[]
): DashboardSummary {
  const totalOrders = filteredOrders.length;
  const paidOrders = filteredOrders.filter((o) => PAID_STATUSES.has(o.status));
  const paidOrdersCount = paidOrders.length;
  const paidRevenue = paidOrders.reduce((sum, o) => sum + o.total, 0);
  const totalDiscount = paidOrders.reduce((sum, o) => sum + o.discount, 0);
  const averageOrderValue = paidOrdersCount > 0 ? Math.round(paidRevenue / paidOrdersCount) : 0;
  const paymentConversionPct = totalOrders > 0 ? Math.round((paidOrdersCount / totalOrders) * 100) : 0;

  let totalUnitsSold = 0;
  const statusMap = new Map<OrderStatus, number>();
  const courierMap = new Map<string, { count: number; revenue: number }>();
  const paymentMap = new Map<string, { count: number; revenue: number }>();
  const productMap = new Map<string, { units: number; revenue: number }>();

  for (const o of filteredOrders) {
    statusMap.set(o.status, (statusMap.get(o.status) ?? 0) + 1);

    const cPrev = courierMap.get(o.courierName) ?? { count: 0, revenue: 0 };
    cPrev.count += 1;
    if (PAID_STATUSES.has(o.status)) cPrev.revenue += o.total;
    courierMap.set(o.courierName, cPrev);

    const pPrev = paymentMap.get(o.paymentMethod) ?? { count: 0, revenue: 0 };
    pPrev.count += 1;
    if (PAID_STATUSES.has(o.status)) pPrev.revenue += o.total;
    paymentMap.set(o.paymentMethod, pPrev);

    const isCountedForSales = PAID_STATUSES.has(o.status);
    for (const item of o.items) {
      if (isCountedForSales) {
        totalUnitsSold += item.quantity;
        const prodPrev = productMap.get(item.name) ?? { units: 0, revenue: 0 };
        prodPrev.units += item.quantity;
        prodPrev.revenue += item.price * item.quantity;
        productMap.set(item.name, prodPrev);
      }
    }
  }

  const statusBreakdown = [...statusMap.entries()]
    .map(([status, count]) => ({
      status,
      count,
      pct: totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const courierBreakdown = [...courierMap.entries()]
    .map(([name, val]) => ({ name, ...val }))
    .sort((a, b) => b.count - a.count);

  const paymentBreakdown = [...paymentMap.entries()]
    .map(([method, val]) => ({ method, ...val }))
    .sort((a, b) => b.count - a.count);

  const topProducts = [...productMap.entries()]
    .map(([name, val]) => ({ name, ...val }))
    .sort((a, b) => b.revenue - a.revenue || b.units - a.units)
    .slice(0, 5);

  const insights: string[] = [];
  if (totalOrders === 0) {
    insights.push('Belum ada transaksi pada periode dan filter yang dipilih.');
  } else {
    insights.push(
      `Dari ${totalOrders} pesanan pada filter ini, ${paidOrdersCount} pesanan (${paymentConversionPct}%) telah terbayar dengan rata-rata nilai belanja ${formatRupiah(averageOrderValue)}.`
    );
    if (topProducts[0]) {
      insights.push(
        `Produk terlaris: ${topProducts[0].name} (${topProducts[0].units} pcs • ${formatRupiah(topProducts[0].revenue)}).`
      );
    }
    if (courierBreakdown[0]) {
      insights.push(
        `Ekspedisi paling diminati: ${courierBreakdown[0].name} (${courierBreakdown[0].count} pesanan).`
      );
    }
  }

  const lowStockCount = products.reduce(
    (sum, p) => sum + p.variants.filter((v) => v.stock <= 3).length,
    0
  );
  if (lowStockCount > 0) {
    insights.push(`Perhatian inventori: terdapat ${lowStockCount} varian ukuran dengan stok menipis (≤ 3).`);
  }

  return {
    totalOrders,
    paidOrdersCount,
    paidRevenue,
    totalDiscount,
    averageOrderValue,
    paymentConversionPct,
    totalUnitsSold,
    statusBreakdown,
    courierBreakdown,
    paymentBreakdown,
    topProducts,
    insights,
  };
}
