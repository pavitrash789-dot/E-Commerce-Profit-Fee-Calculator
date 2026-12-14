import { describe, expect, it } from 'vitest';
import { calculateProfit, DEFAULT_INPUTS } from '../calculator';
import { formatINR, formatNumberIN, formatPercent } from '../format';

describe('format helpers', () => {
  it('formats INR with Indian digit grouping', () => {
    expect(formatINR(123456)).toBe('₹1,23,456');
    expect(formatINR(1000000)).toBe('₹10,00,000');
    expect(formatINR(-25000)).toBe('-₹25,000');
    expect(formatINR(-0)).toBe('₹0');
    expect(formatINR(Number.NaN)).toBe('₹0');
  });

  it('formats numbers and percentages safely', () => {
    expect(formatNumberIN(150000)).toBe('1,50,000');
    expect(formatPercent(18.456, 1)).toBe('18.5%');
    expect(formatPercent(Number.POSITIVE_INFINITY)).toBe('0.0%');
  });
});

describe('calculateProfit', () => {
  it('computes GST-inclusive revenue, 18% fee GST, and net profit accurately', () => {
    const res = calculateProfit({
      sellingPrice: 1180,
      productCost: 400,
      unitsPerMonth: 100,
      channel: 'own_website',
      gateway: 'razorpay',
      shippingPerOrder: 60,
      packagingPerOrder: 10,
      adSpendPerOrder: 100,
      returnRatePct: 0,
      gstRatePct: 18,
      gstMode: 'inclusive',
    });

    // Net revenue ex-GST = 1180 / 1.18 = 1000
    expect(res.netRevenueExGstPerRetainedOrder).toBeCloseTo(1000, 4);
    expect(res.outputGstPerRetainedOrder).toBeCloseTo(180, 4);

    // Razorpay 2% of 1180 = 23.60 base; + 18% GST on fee = 27.848
    expect(res.perShippedOrder.channelAndGatewayFeesBase).toBeCloseTo(23.6, 4);
    expect(res.perShippedOrder.feeGst).toBeCloseTo(4.248, 4);
    expect(res.perShippedOrder.totalFeesInclGst).toBeCloseTo(27.848, 4);

    // Total costs = 400 + 27.848 + 60 + 10 + 100 = 597.848
    expect(res.perShippedOrder.netProfit).toBeCloseTo(402.152, 3);
    expect(res.monthly.netProfit).toBeCloseTo(40215.2, 2);
    expect(res.isLoss).toBe(false);
  });

  it('computes GST-exclusive revenue and applies gateway fees on gross checkout price', () => {
    const res = calculateProfit({
      sellingPrice: 1000,
      productCost: 400,
      unitsPerMonth: 50,
      channel: 'own_website',
      gateway: 'razorpay',
      shippingPerOrder: 50,
      packagingPerOrder: 10,
      adSpendPerOrder: 100,
      returnRatePct: 0,
      gstRatePct: 18,
      gstMode: 'exclusive',
    });

    expect(res.grossSellingPricePerOrder).toBeCloseTo(1180, 4);
    expect(res.netRevenueExGstPerRetainedOrder).toBeCloseTo(1000, 4);
    // Gateway 2% applies on ₹1,180 paid at checkout = ₹23.60 * 1.18 = ₹27.848
    expect(res.perShippedOrder.totalFeesInclGst).toBeCloseTo(27.848, 4);
  });

  it('accounts for return rate cost and reverse shipping accurately', () => {
    const res = calculateProfit({
      sellingPrice: 1000,
      productCost: 300,
      unitsPerMonth: 100,
      channel: 'own_website',
      gateway: 'razorpay',
      shippingPerOrder: 60,
      packagingPerOrder: 15,
      adSpendPerOrder: 100,
      returnRatePct: 20,
      gstRatePct: 0,
      gstMode: 'inclusive',
      reverseShippingPerReturn: 70,
    });

    expect(res.retainedShare).toBeCloseTo(0.8, 5);
    // Return cost per shipped order = 0.2 * (60 + 15 + 100 + 70) = 49
    expect(res.perShippedOrder.returnCost).toBeCloseTo(49, 4);
    // Retained revenue = 800; retained COGS = 240; retained fees = 0.8 * 20 * 1.18 = 18.88;
    // kept ship+pack = 0.8 * 75 = 60; kept ads = 80; returnCost = 49
    // Net profit/order = 800 - (240 + 18.88 + 60 + 80 + 49) = 352.12
    expect(res.perShippedOrder.netProfit).toBeCloseTo(352.12, 2);
  });

  it('calculates break-even selling price and break-even ad spend that yield zero profit', () => {
    const res = calculateProfit(DEFAULT_INPUTS);
    expect(res.breakEvenSellingPrice).not.toBeNull();
    expect(res.breakEvenAdSpend).not.toBeNull();

    const atBreakEvenPrice = calculateProfit({
      ...DEFAULT_INPUTS,
      sellingPrice: res.breakEvenSellingPrice!,
    });
    expect(atBreakEvenPrice.perShippedOrder.netProfit).toBeCloseTo(0, 2);
    expect(atBreakEvenPrice.isLoss).toBe(false);

    const atBreakEvenAd = calculateProfit({
      ...DEFAULT_INPUTS,
      adSpendPerOrder: res.breakEvenAdSpend!,
    });
    expect(atBreakEvenAd.perShippedOrder.netProfit).toBeCloseTo(0, 2);
    expect(atBreakEvenAd.isLoss).toBe(false);
  });

  it('allows overriding default fees and flags unverified defaults properly', () => {
    const amazonDefault = calculateProfit({
      ...DEFAULT_INPUTS,
      channel: 'amazon_easy_ship',
    });
    expect(amazonDefault.effectiveRates.hasUnverifiedDefaults).toBe(true);

    const amazonOverridden = calculateProfit({
      ...DEFAULT_INPUTS,
      channel: 'amazon_easy_ship',
      overrides: {
        channelCommissionPct: 8,
        channelFixedFeePerOrder: 20,
        monthlyPlatformFee: 0,
      },
    });
    expect(amazonOverridden.effectiveRates.hasUnverifiedDefaults).toBe(false);
    expect(amazonOverridden.effectiveRates.channelCommissionPct).toBe(8);
  });

  it('handles edge cases (zero, negative, 100% return rate, huge values) safely', () => {
    const zeroUnitsShopify = calculateProfit({
      ...DEFAULT_INPUTS,
      unitsPerMonth: 0,
    });
    expect(zeroUnitsShopify.monthly.netProfit).toBeCloseTo(-1768.82, 2);
    expect(zeroUnitsShopify.warnings.length).toBeGreaterThan(0);

    const zeroUnitsOwnSite = calculateProfit({
      ...DEFAULT_INPUTS,
      channel: 'own_website',
      unitsPerMonth: 0,
    });
    expect(zeroUnitsOwnSite.monthly.netProfit).toBe(0);
    expect(zeroUnitsOwnSite.isLoss).toBe(false);

    const negativeInputs = calculateProfit({
      ...DEFAULT_INPUTS,
      sellingPrice: -500,
      productCost: -100,
    });
    expect(negativeInputs.sanitizedInputs.sellingPrice).toBe(0);
    expect(negativeInputs.sanitizedInputs.productCost).toBe(0);
    expect(negativeInputs.isLoss).toBe(true);
    expect(negativeInputs.warnings.length).toBeGreaterThanOrEqual(2);

    const fullReturn = calculateProfit({
      ...DEFAULT_INPUTS,
      returnRatePct: 100,
    });
    expect(fullReturn.retainedShare).toBe(0);
    expect(fullReturn.breakEvenSellingPrice).toBeNull();
    expect(fullReturn.breakEvenAdSpend).toBeNull();
    expect(fullReturn.isLoss).toBe(true);
  });
});
