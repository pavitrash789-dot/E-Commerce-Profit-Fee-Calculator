import { describe, expect, it } from 'vitest';
import { DEFAULT_INPUTS } from '../calculator';
import { compareProviders } from '../compare';
import { generateTwelveMonthProjection, projectionToCsv } from '../projection';
import { parseQueryToInputs, serializeInputsToQuery } from '../urlState';

describe('compareProviders', () => {
  it('returns 3 cheapest providers sorted strictly by lowest monthly cost', () => {
    const top3 = compareProviders(DEFAULT_INPUTS, 3);
    expect(top3).toHaveLength(3);
    expect(top3[0]!.monthlyTotalCost).toBeLessThanOrEqual(top3[1]!.monthlyTotalCost);
    expect(top3[1]!.monthlyTotalCost).toBeLessThanOrEqual(top3[2]!.monthlyTotalCost);
    // Own website has 0% platform fee, so top options should beat Shopify Basic + Razorpay
    expect(top3[0]!.yearlySavingsVsCurrent).toBeGreaterThan(0);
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
      },
    };
    const qs = serializeInputsToQuery(custom);
    const parsed = parseQueryToInputs(`?${qs}`);

    expect(parsed.sellingPrice).toBe(1499);
    expect(parsed.channel).toBe('amazon_fba');
    expect(parsed.gstMode).toBe('exclusive');
    expect(parsed.overrides?.channelCommissionPct).toBe(8.5);
    expect(parsed.overrides?.feeGstPct).toBe(18);
  });

  it('falls back gracefully on invalid query parameters', () => {
    const parsed = parseQueryToInputs('?p=abc&ch=unknown&gm=bad');
    expect(parsed.sellingPrice).toBe(DEFAULT_INPUTS.sellingPrice);
    expect(parsed.channel).toBe(DEFAULT_INPUTS.channel);
    expect(parsed.gstMode).toBe(DEFAULT_INPUTS.gstMode);
  });
});
