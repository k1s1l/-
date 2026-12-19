// Розрахунок вартості. Ціни — ДЕМОНСТРАЦІЙНІ.

/** Знижка за тривалість оренди: від 3 днів −10 %, від 5 днів −15 %. */
export function durationDiscountPct(days: number): number {
  if (days >= 5) return 15;
  if (days >= 3) return 10;
  return 0;
}

export interface PriceBreakdown {
  perDayTotal: number;
  subtotal: number;
  discountPct: number;
  discount: number;
  total: number;
}

export function calcPrice(pricesPerDay: number[], days: number): PriceBreakdown {
  const perDayTotal = pricesPerDay.reduce((a, b) => a + b, 0);
  const subtotal = perDayTotal * days;
  const discountPct = durationDiscountPct(days);
  const discount = Math.round((subtotal * discountPct) / 100);
  return { perDayTotal, subtotal, discountPct, discount, total: subtotal - discount };
}
