import type {
  CalculatorResult,
  SettlementMode,
  SettlementRow,
  SettlementStatement,
} from './types';

function cleanZero(n: number): number {
  return Object.is(n, -0) ? 0 : n;
}

/**
 * Reconciles rounded integer deduction rows using largest-remainder apportionment
 * so `customerPayment - sum(deductions) === netProfit` holds strictly.
 */
function reconcileRoundedDeductions(
  customerPayment: number,
  targetProfit: number,
  exactDeductions: number[]
): number[] {
  const targetSum = customerPayment - targetProfit;
  const floors = exactDeductions.map((v) => Math.floor(Math.max(0, v)));
  const currentSum = floors.reduce((a, b) => a + b, 0);
  let diff = targetSum - currentSum;

  const result = [...floors];

  if (diff > 0) {
    const order = exactDeductions
      .map((val, idx) => ({
        idx,
        rem: val - floors[idx]!,
        positive: val > 0,
      }))
      .sort((a, b) => {
        if (a.positive !== b.positive) return a.positive ? -1 : 1;
        return b.rem - a.rem;
      });

    let cursor = 0;
    while (diff > 0 && order.length > 0) {
      const target = order[cursor % order.length]!;
      result[target.idx] = (result[target.idx] ?? 0) + 1;
      diff--;
      cursor++;
    }
  } else if (diff < 0) {
    const order = exactDeductions
      .map((val, idx) => ({
        idx,
        rem: val - floors[idx]!,
      }))
      .sort((a, b) => a.rem - b.rem);

    let guard = 0;
    while (diff < 0 && guard < 100) {
      let changed = false;
      for (const item of order) {
        if ((result[item.idx] ?? 0) > 0) {
          result[item.idx] = result[item.idx]! - 1;
          diff++;
          changed = true;
          if (diff === 0) break;
        }
      }
      if (!changed) break;
      guard++;
    }
  }

  return result.map(cleanZero);
}

/**
 * Builds the Seller's Settlement Statement showing how gross customer checkout payment
 * shrinks deduction by deduction into net profit (or loss).
 */
export function buildSettlementStatement(
  calc: CalculatorResult,
  mode: SettlementMode
): SettlementStatement {
  const { sanitizedInputs: inp, returnRate, retainedShare } = calc;
  const scale = mode === 'monthly' ? inp.unitsPerMonth : 1;

  const customerPaymentExact = calc.grossSellingPricePerOrder * scale;
  const returnedSalesExact = returnRate * calc.grossSellingPricePerOrder * scale;
  const gstExact = retainedShare * calc.outputGstPerRetainedOrder * scale;
  const productCostExact = retainedShare * inp.productCost * scale;
  const feesExact =
    mode === 'monthly'
      ? calc.monthly.totalFeesInclGst
      : calc.perShippedOrder.totalFeesInclGst;
  const feeGstExact =
    mode === 'monthly' ? calc.monthly.feeGst : calc.perShippedOrder.feeGst;
  const shippingPackagingExact =
    retainedShare * (inp.shippingPerOrder + inp.packagingPerOrder) * scale;
  const adsExact = retainedShare * inp.adSpendPerOrder * scale;
  const returnCostsExact =
    mode === 'monthly'
      ? calc.monthly.returnCost
      : calc.perShippedOrder.returnCost;
  const netProfitExact =
    mode === 'monthly' ? calc.monthly.netProfit : calc.perShippedOrder.netProfit;

  const customerPayment = cleanZero(Math.round(customerPaymentExact));
  const exactDeductions = [
    returnedSalesExact,
    gstExact,
    productCostExact,
    feesExact,
    shippingPackagingExact,
    adsExact,
    returnCostsExact,
  ];

  // If gross customer payment is 0 (e.g. price = 0 or units = 0), round deductions normally
  // and ensure profit equals -sum(deductions) so displayed lines still add up identically.
  let roundedDeductions: number[];
  let netProfit: number;

  if (customerPaymentExact === 0) {
    roundedDeductions = exactDeductions.map((v) => cleanZero(Math.round(v)));
    const sumDed = roundedDeductions.reduce((a, b) => a + b, 0);
    netProfit = cleanZero(-sumDed);
  } else {
    netProfit = cleanZero(Math.round(netProfitExact));
    roundedDeductions = reconcileRoundedDeductions(
      customerPayment,
      netProfit,
      exactDeductions
    );
  }

  const totalDeductions = roundedDeductions.reduce((a, b) => a + b, 0);
  const pct = (exact: number): number =>
    customerPaymentExact > 0
      ? Math.min(100, Math.max(0, (exact / customerPaymentExact) * 100))
      : 0;

  const pctProfit =
    customerPaymentExact > 0
      ? Math.min(100, Math.max(0, (Math.abs(netProfitExact) / customerPaymentExact) * 100))
      : 0;

  const feeSublabel =
    feeGstExact > 0.01
      ? `Includes ₹${Math.round(feeGstExact).toLocaleString('en-IN')} GST on fees (${calc.effectiveRates.feeGstPct}%)`
      : undefined;

  const rows: SettlementRow[] = [
    {
      id: 'customer_payment',
      label: 'Customer payment',
      sublabel:
        mode === 'monthly'
          ? `${inp.unitsPerMonth.toLocaleString('en-IN')} orders`
          : 'Checkout price per order',
      kind: 'credit',
      amount: customerPayment,
      exactAmount: customerPaymentExact,
      pctOfPayment: customerPaymentExact > 0 ? 100 : 0,
    },
    {
      id: 'returned_sales',
      label: 'Returned sales',
      sublabel: `${inp.returnRatePct}% cancelled / RTO`,
      kind: 'deduction',
      amount: roundedDeductions[0]!,
      exactAmount: returnedSalesExact,
      pctOfPayment: pct(returnedSalesExact),
    },
    {
      id: 'gst',
      label: 'GST on sales',
      sublabel: `${inp.gstRatePct}% ${inp.gstMode}`,
      kind: 'deduction',
      amount: roundedDeductions[1]!,
      exactAmount: gstExact,
      pctOfPayment: pct(gstExact),
    },
    {
      id: 'product_cost',
      label: 'Product cost',
      kind: 'deduction',
      amount: roundedDeductions[2]!,
      exactAmount: productCostExact,
      pctOfPayment: pct(productCostExact),
    },
    {
      id: 'fees',
      label: 'Platform & gateway fees',
      sublabel: feeSublabel,
      kind: 'deduction',
      amount: roundedDeductions[3]!,
      exactAmount: feesExact,
      pctOfPayment: pct(feesExact),
    },
    {
      id: 'shipping_packaging',
      label: 'Shipping & packaging',
      kind: 'deduction',
      amount: roundedDeductions[4]!,
      exactAmount: shippingPackagingExact,
      pctOfPayment: pct(shippingPackagingExact),
    },
    {
      id: 'ads',
      label: 'Ads',
      kind: 'deduction',
      amount: roundedDeductions[5]!,
      exactAmount: adsExact,
      pctOfPayment: pct(adsExact),
    },
    {
      id: 'return_costs',
      label: 'Return costs',
      sublabel: 'Wasted ship, pack, ads & reverse',
      kind: 'deduction',
      amount: roundedDeductions[6]!,
      exactAmount: returnCostsExact,
      pctOfPayment: pct(returnCostsExact),
    },
    {
      id: 'net_profit',
      label: netProfit < 0 ? 'Net loss' : 'Profit',
      kind: netProfit < 0 ? 'loss' : 'profit',
      amount: netProfit,
      exactAmount: netProfitExact,
      pctOfPayment: pctProfit,
    },
  ];

  return {
    mode,
    customerPayment,
    totalDeductions,
    netProfit,
    rows,
  };
}
