import { calculateProfit } from './calculator';
import type { CalculatorInputs, ProjectionRow } from './types';

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  const rounded = Math.round(n * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function generateTwelveMonthProjection(
  inputs: CalculatorInputs
): ProjectionRow[] {
  const res = calculateProfit(inputs);
  const unitsShipped = res.sanitizedInputs.unitsPerMonth;
  const retainedUnits = round2(unitsShipped * res.retainedShare);

  const rows: ProjectionRow[] = [];
  let cumulativeProfit = 0;

  for (let month = 1; month <= 12; month++) {
    cumulativeProfit = round2(cumulativeProfit + res.monthly.netProfit);
    rows.push({
      month,
      monthLabel: `Month ${month}`,
      unitsShipped,
      retainedUnits,
      grossSalesInr: round2(res.monthly.grossCheckoutVolume),
      netRevenueExGstInr: round2(res.monthly.retainedRevenueExGst),
      outputGstInr: round2(res.monthly.outputGstRemitted),
      cogsInr: round2(res.monthly.productCost),
      feesInclGstInr: round2(res.monthly.totalFeesInclGst),
      shippingAndPackagingInr: round2(res.monthly.forwardShippingAndPackaging),
      adSpendInr: round2(res.monthly.adSpend),
      returnCostInr: round2(res.monthly.returnCost),
      netProfitInr: round2(res.monthly.netProfit),
      cumulativeProfitInr: cumulativeProfit,
    });
  }

  return rows;
}

function escapeCsvCell(value: string | number): string {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '0';
  }
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function projectionToCsv(rows: ProjectionRow[]): string {
  const headers = [
    'Month',
    'Units Shipped',
    'Retained Units',
    'Gross Sales (INR)',
    'Net Revenue ex-GST (INR)',
    'Output GST (INR)',
    'Product Cost COGS (INR)',
    'Platform & Gateway Fees incl. GST (INR)',
    'Forward Shipping & Packaging (INR)',
    'Ad Spend (INR)',
    'Return Cost (INR)',
    'Net Profit (INR)',
    'Cumulative Net Profit (INR)',
  ];

  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        escapeCsvCell(r.monthLabel),
        escapeCsvCell(r.unitsShipped),
        escapeCsvCell(r.retainedUnits),
        escapeCsvCell(r.grossSalesInr),
        escapeCsvCell(r.netRevenueExGstInr),
        escapeCsvCell(r.outputGstInr),
        escapeCsvCell(r.cogsInr),
        escapeCsvCell(r.feesInclGstInr),
        escapeCsvCell(r.shippingAndPackagingInr),
        escapeCsvCell(r.adSpendInr),
        escapeCsvCell(r.returnCostInr),
        escapeCsvCell(r.netProfitInr),
        escapeCsvCell(r.cumulativeProfitInr),
      ].join(',')
    );
  }

  return lines.join('\n');
}
