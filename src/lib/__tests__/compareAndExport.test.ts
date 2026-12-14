import { describe, expect, it } from 'vitest';
import { calculateProfit, DEFAULT_INPUTS } from '../calculator';
import { compareProviders } from '../compare';
import { generateTwelveMonthProjection, projectionToCsv } from '../projection';
import { buildSettlementStatement } from '../settlement';
import { parseQueryToInputs, serializeInputsToQuery } from '../urlState';

describe('compareProviders', () => {
  it('returns 3 cheapest providers sorted strictly by lowest monthly cost without claiming Own Website savings when upkeep is excluded', () => {
    const top3 = compareProviders(DEFAULT_INPUTS, 3);
    expect(top3).toHaveLength(3);
    expect(top3[0]!.monthlyTotalCost).toBeLessThanOrEqual(top3[1]!.monthlyTotalCost);
    expect(top3[1]!.monthlyTotalCost).toBeLessThanOrEqual(top3[2]!.monthlyTotalCost);
    expect(top3[0]!.channelId).toBe('own_website');
    expect(top3[0]!.upkeepIncluded).toBe(false);
    expect(top3[0]!.yearlySavingsVsCurrent).toBeNull();
  });

  it('shows real yearly savings for Own Website only when hosting/upkeep cost is included', () => {
    const withUpkeep = compareProviders(
      {
        ...DEFAULT_INPUTS,
        overrides: { ownWebsiteUpkeepMonthly: 1000 },
      },
      3
    );
    expect(withUpkeep[0]!.channelId).toBe('own_website');
    expect(withUpkeep[0]!.upkeepIncluded).toBe(true);
    expect(withUpkeep[0]!.yearlySavingsVsCurrent).toBeGreaterThan(0);
  });

  it('recommends Shopify Grow over Shopify Basic at very high volume when comparing Shopify tiers', () => {
    const highVolume = {
      ...DEFAULT_INPUTS,
      sellingPrice: 2000,
      unitsPerMonth: 1500, // ₹30L monthly GMV: Grow saves 1% = ₹30k/mo vs ₹4.1k extra subscription
      channel: 'shopify_basic' as const,
    };
    const all = compareProviders(highVolume, 20);
    const basicRazorpay = all.find(
      (p) => p.channelId === 'shopify_basic' && p.gatewayId === 'razorpay'
    );
    const growRazorpay = all.find(
      (p) => p.channelId === 'shopify_grow' && p.gatewayId === 'razorpay'
    );
    expect(growRazorpay!.monthlyTotalCost).toBeLessThan(basicRazorpay!.monthlyTotalCost);
  });
});

describe('12-month projection & CSV', () => {
  it('generates 12 months with accurate cumulative profit and valid CSV headers', () => {
    const rows = generateTwelveMonthProjection(DEFAULT_INPUTS);
    expect(rows).toHaveLength(12);
    expect(rows[11]!.cumulativeProfitInr).toBeCloseTo(rows[0]!.netProfitInr * 12, 1);

    const csv = projectionToCsv(rows);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(13);
    expect(lines[0]).toContain('Net Profit (INR)');
    expect(lines[1]).toContain('Month 1');
  });
});

describe('URL query state serialization', () => {
  it('round-trips calculator inputs and fee overrides through query string', () => {
    const custom = {
      ...DEFAULT_INPUTS,
      sellingPrice: 1499,
      channel: 'amazon_fba' as const,
      gstMode: 'exclusive' as const,
      overrides: {
        channelCommissionPct: 8.5,
        feeGstPct: 18,
        ownWebsiteUpkeepMonthly: 1200,
      },
    };
    const qs = serializeInputsToQuery(custom);
    const parsed = parseQueryToInputs(`?${qs}`);

    expect(parsed.sellingPrice).toBe(1499);
    expect(parsed.channel).toBe('amazon_fba');
    expect(parsed.gstMode).toBe('exclusive');
    expect(parsed.overrides?.channelCommissionPct).toBe(8.5);
    expect(parsed.overrides?.feeGstPct).toBe(18);
    expect(parsed.overrides?.ownWebsiteUpkeepMonthly).toBe(1200);
  });

  it('falls back gracefully on invalid query parameters', () => {
    const parsed = parseQueryToInputs('?p=abc&ch=unknown&gm=bad');
    expect(parsed.sellingPrice).toBe(DEFAULT_INPUTS.sellingPrice);
    expect(parsed.channel).toBe(DEFAULT_INPUTS.channel);
    expect(parsed.gstMode).toBe(DEFAULT_INPUTS.gstMode);
  });
});

describe('buildSettlementStatement', () => {
  const scenarios = [
    DEFAULT_INPUTS,
    { ...DEFAULT_INPUTS, gstMode: 'exclusive' as const, sellingPrice: 1299 },
    { ...DEFAULT_INPUTS, sellingPrice: 350, returnRatePct: 25 },
    { ...DEFAULT_INPUTS, sellingPrice: 0, unitsPerMonth: 50 },
    { ...DEFAULT_INPUTS, returnRatePct: 100 },
    { ...DEFAULT_INPUTS, unitsPerMonth: 0 },
  ];

  it('always ensures customerPayment - sum(deductions) === netProfit after rounding in both modes', () => {
    for (const inputs of scenarios) {
      const calc = calculateProfit(inputs);
      for (const mode of ['order', 'monthly'] as const) {
        const stmt = buildSettlementStatement(calc, mode);
        const deductionsSum = stmt.rows
          .filter((r) => r.kind === 'deduction')
          .reduce((acc, r) => acc + r.amount, 0);
        expect(stmt.customerPayment - deductionsSum).toBe(stmt.netProfit);
      }
    }
  });
});
