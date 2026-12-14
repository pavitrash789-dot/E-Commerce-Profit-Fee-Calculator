import { FEE_GST_DEFAULT_PCT, getChannelById, getGatewayById } from './providers';
import type {
  CalculatorInputs,
  CalculatorResult,
  EffectiveFeeRates,
} from './types';

export const DEFAULT_INPUTS: CalculatorInputs = {
  sellingPrice: 999,
  productCost: 300,
  unitsPerMonth: 150,
  channel: 'shopify_basic',
  gateway: 'razorpay',
  shippingPerOrder: 60,
  packagingPerOrder: 15,
  adSpendPerOrder: 120,
  returnRatePct: 12,
  gstRatePct: 18,
  gstMode: 'inclusive',
  reverseShippingPerReturn: null,
  overrides: {},
};

const MAX_MONETARY_VALUE = 1_000_000_000;

function finiteOrZero(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return 0;
  }
  return val;
}

function clampNonNegative(
  raw: number,
  label: string,
  warnings: string[],
  max = MAX_MONETARY_VALUE
): number {
  const val = finiteOrZero(raw);
  if (val < 0) {
    warnings.push(`${label} cannot be negative; treated as 0.`);
    return 0;
  }
  if (val > max) {
    warnings.push(`${label} capped at ${max.toLocaleString('en-IN')}.`);
    return max;
  }
  return val;
}

function resolveOverride(
  overrideVal: number | null | undefined,
  defaultVal: number,
  label: string,
  warnings: string[],
  max = MAX_MONETARY_VALUE
): { value: number; isOverridden: boolean } {
  if (overrideVal === null || overrideVal === undefined || !Number.isFinite(overrideVal)) {
    return { value: defaultVal, isOverridden: false };
  }
  return {
    value: clampNonNegative(overrideVal, label, warnings, max),
    isOverridden: true,
  };
}

export function resolveEffectiveFeeRates(
  inputs: CalculatorInputs,
  warnings: string[] = []
): EffectiveFeeRates {
  const channel = getChannelById(inputs.channel);
  const gateway = getGatewayById(inputs.gateway);

  const channelCommission = resolveOverride(
    inputs.overrides?.channelCommissionPct,
    channel.commission_pct.value,
    'Channel commission %',
    warnings,
    100
  );
  const channelFixed = resolveOverride(
    inputs.overrides?.channelFixedFeePerOrder,
    channel.fixed_fee_per_order.value,
    'Channel fixed fee',
    warnings
  );
  const defaultMonthlyFee =
    inputs.channel === 'own_website' &&
    inputs.overrides?.ownWebsiteUpkeepMonthly !== null &&
    inputs.overrides?.ownWebsiteUpkeepMonthly !== undefined &&
    Number.isFinite(inputs.overrides.ownWebsiteUpkeepMonthly)
      ? clampNonNegative(
          inputs.overrides.ownWebsiteUpkeepMonthly,
          'Own website hosting & upkeep',
          warnings
        )
      : channel.monthly_fee_inr.value;

  const hasCustomOwnUpkeep =
    inputs.channel === 'own_website' &&
    inputs.overrides?.ownWebsiteUpkeepMonthly !== null &&
    inputs.overrides?.ownWebsiteUpkeepMonthly !== undefined &&
    Number.isFinite(inputs.overrides.ownWebsiteUpkeepMonthly);

  const monthlyFee = resolveOverride(
    inputs.overrides?.monthlyPlatformFee,
    defaultMonthlyFee,
    'Monthly platform fee',
    warnings
  );

  const defaultGwPct = channel.requires_gateway ? gateway.fee_pct.value : 0;
  const defaultGwFixed = channel.requires_gateway ? gateway.fixed_fee_inr.value : 0;

  const gatewayPct = channel.requires_gateway
    ? resolveOverride(
        inputs.overrides?.gatewayFeePct,
        defaultGwPct,
        'Payment gateway %',
        warnings,
        100
      )
    : { value: 0, isOverridden: false };

  const gatewayFixed = channel.requires_gateway
    ? resolveOverride(
        inputs.overrides?.gatewayFixedFeePerOrder,
        defaultGwFixed,
        'Payment gateway fixed fee',
        warnings
      )
    : { value: 0, isOverridden: false };

  const feeGst = resolveOverride(
    inputs.overrides?.feeGstPct,
    FEE_GST_DEFAULT_PCT,
    'GST on fees %',
    warnings,
    100
  );

  const unverifiedChannelUsed =
    (!channelCommission.isOverridden &&
      channel.commission_pct.verification_status === 'UNVERIFIED') ||
    (!channelFixed.isOverridden &&
      channel.fixed_fee_per_order.verification_status === 'UNVERIFIED') ||
    (!monthlyFee.isOverridden &&
      !hasCustomOwnUpkeep &&
      channel.monthly_fee_inr.verification_status === 'UNVERIFIED');

  const unverifiedGatewayUsed =
    channel.requires_gateway &&
    ((!gatewayPct.isOverridden && gateway.fee_pct.verification_status === 'UNVERIFIED') ||
      (!gatewayFixed.isOverridden && gateway.fixed_fee_inr.verification_status === 'UNVERIFIED'));

  return {
    channelCommissionPct: channelCommission.value,
    channelFixedFeePerOrder: channelFixed.value,
    monthlyPlatformFee: monthlyFee.value,
    gatewayFeePct: gatewayPct.value,
    gatewayFixedFeePerOrder: gatewayFixed.value,
    feeGstPct: feeGst.value,
    hasUnverifiedDefaults: unverifiedChannelUsed || unverifiedGatewayUsed,
  };
}

/**
 * Pure profit, GST, fee, return-cost, and break-even calculation engine
 * for Indian e-commerce sellers.
 */
export function calculateProfit(rawInputs: CalculatorInputs): CalculatorResult {
  const warnings: string[] = [];

  const sellingPrice = clampNonNegative(rawInputs.sellingPrice, 'Selling price', warnings);
  const productCost = clampNonNegative(rawInputs.productCost, 'Product cost', warnings);
  const unitsPerMonth = clampNonNegative(rawInputs.unitsPerMonth, 'Units per month', warnings, 10_000_000);
  const shippingPerOrder = clampNonNegative(rawInputs.shippingPerOrder, 'Shipping cost', warnings);
  const packagingPerOrder = clampNonNegative(rawInputs.packagingPerOrder, 'Packaging cost', warnings);
  const adSpendPerOrder = clampNonNegative(rawInputs.adSpendPerOrder, 'Ad spend per order', warnings);

  let returnRatePct = clampNonNegative(rawInputs.returnRatePct, 'Return rate %', warnings, 100);
  if (returnRatePct >= 100) {
    warnings.push('Return rate is 100%; no orders are retained, so revenue is ₹0.');
    returnRatePct = 100;
  }

  const gstRatePct = clampNonNegative(rawInputs.gstRatePct, 'Product GST %', warnings, 100);

  const reverseShippingPerReturn =
    rawInputs.reverseShippingPerReturn !== null &&
    rawInputs.reverseShippingPerReturn !== undefined &&
    Number.isFinite(rawInputs.reverseShippingPerReturn)
      ? clampNonNegative(rawInputs.reverseShippingPerReturn, 'Reverse shipping cost', warnings)
      : shippingPerOrder;

  const sanitizedInputs: CalculatorInputs = {
    ...rawInputs,
    sellingPrice,
    productCost,
    unitsPerMonth,
    shippingPerOrder,
    packagingPerOrder,
    adSpendPerOrder,
    returnRatePct,
    gstRatePct,
    reverseShippingPerReturn,
  };

  if (unitsPerMonth === 0) {
    warnings.push(
      'Units per month is 0; fixed monthly platform fees cannot be divided across orders, while monthly net profit still reflects any fixed subscription cost.'
    );
  }

  const effectiveRates = resolveEffectiveFeeRates(sanitizedInputs, warnings);

  // 1. Product GST & checkout gross amount
  const gstDecimal = gstRatePct / 100;
  const grossSellingPricePerOrder =
    sanitizedInputs.gstMode === 'inclusive'
      ? sellingPrice
      : sellingPrice * (1 + gstDecimal);
  const netRevenueExGstPerRetainedOrder =
    sanitizedInputs.gstMode === 'inclusive'
      ? sellingPrice / (1 + gstDecimal)
      : sellingPrice;
  const outputGstPerRetainedOrder =
    grossSellingPricePerOrder - netRevenueExGstPerRetainedOrder;

  // 2. Variable and monthly platform/gateway fees + 18% GST on fees
  const feeGstMultiplier = 1 + effectiveRates.feeGstPct / 100;
  const channelVariableBase =
    (effectiveRates.channelCommissionPct / 100) * grossSellingPricePerOrder +
    effectiveRates.channelFixedFeePerOrder;
  const gatewayVariableBase =
    (effectiveRates.gatewayFeePct / 100) * grossSellingPricePerOrder +
    effectiveRates.gatewayFixedFeePerOrder;

  const variableFeeBasePerRetainedOrder = channelVariableBase + gatewayVariableBase;
  const monthlyFeeBasePerShippedOrder =
    unitsPerMonth > 0 ? effectiveRates.monthlyPlatformFee / unitsPerMonth : 0;

  // 3. Return rate split across shipped orders
  const returnRate = returnRatePct / 100;
  const retainedShare = 1 - returnRate;

  const retainedRevenueExGst = retainedShare * netRevenueExGstPerRetainedOrder;
  const retainedProductCost = retainedShare * productCost;

  const channelAndGatewayFeesBase =
    retainedShare * variableFeeBasePerRetainedOrder + monthlyFeeBasePerShippedOrder;
  const feeGst = channelAndGatewayFeesBase * (effectiveRates.feeGstPct / 100);
  const totalFeesInclGst = channelAndGatewayFeesBase + feeGst;

  const keptShippingAndPackaging =
    retainedShare * (shippingPerOrder + packagingPerOrder);
  const keptAdSpend = retainedShare * adSpendPerOrder;

  // Cost of returns: forward shipping, packaging, ad spend wasted on returned orders + reverse shipping
  const returnCost =
    returnRate *
    (shippingPerOrder + packagingPerOrder + adSpendPerOrder + reverseShippingPerReturn);

  const totalCostsPerOrder =
    retainedProductCost +
    totalFeesInclGst +
    keptShippingAndPackaging +
    keptAdSpend +
    returnCost;

  const netProfitPerOrder = retainedRevenueExGst - totalCostsPerOrder;

  // 4. Monthly totals
  const monthlyRetainedOrders = unitsPerMonth * retainedShare;
  const monthlyGrossCheckoutVolume = monthlyRetainedOrders * grossSellingPricePerOrder;
  const monthlyRetainedRevenueExGst = unitsPerMonth * retainedRevenueExGst;
  const monthlyOutputGstRemitted = monthlyRetainedOrders * outputGstPerRetainedOrder;
  const monthlyProductCost = unitsPerMonth * retainedProductCost;
  const monthlyFeesBase =
    monthlyRetainedOrders * variableFeeBasePerRetainedOrder +
    effectiveRates.monthlyPlatformFee;
  const monthlyFeeGst = monthlyFeesBase * (effectiveRates.feeGstPct / 100);
  const monthlyFeesInclGst = monthlyFeesBase + monthlyFeeGst;
  const monthlyForwardShippingAndPackaging =
    unitsPerMonth * (shippingPerOrder + packagingPerOrder);
  const monthlyKeptShippingAndPackaging = unitsPerMonth * keptShippingAndPackaging;
  const monthlyAdSpend = unitsPerMonth * adSpendPerOrder;
  const monthlyKeptAdSpend = unitsPerMonth * keptAdSpend;
  const monthlyReturnCost = unitsPerMonth * returnCost;
  const monthlyTotalCosts =
    monthlyProductCost +
    monthlyFeesInclGst +
    monthlyForwardShippingAndPackaging +
    (unitsPerMonth * returnRate * reverseShippingPerReturn) +
    monthlyAdSpend;
  const monthlyNetProfit = monthlyRetainedRevenueExGst - monthlyTotalCosts;

  const marginPct =
    monthlyRetainedRevenueExGst > 0
      ? (monthlyNetProfit / monthlyRetainedRevenueExGst) * 100
      : 0;

  // 5. Break-even calculations
  const kRev = sanitizedInputs.gstMode === 'inclusive' ? 1 / (1 + gstDecimal) : 1;
  const kGross = sanitizedInputs.gstMode === 'inclusive' ? 1 : 1 + gstDecimal;
  const totalVarFeePct =
    ((effectiveRates.channelCommissionPct + effectiveRates.gatewayFeePct) / 100) *
    feeGstMultiplier;
  const totalVarFixedFeesInclGst =
    (effectiveRates.channelFixedFeePerOrder + effectiveRates.gatewayFixedFeePerOrder) *
    feeGstMultiplier;
  const monthlyFeeInclGstPerOrder = monthlyFeeBasePerShippedOrder * feeGstMultiplier;

  const priceDenominator = retainedShare * (kRev - kGross * totalVarFeePct);
  let breakEvenSellingPrice: number | null = null;
  if (priceDenominator > 1e-9) {
    const numerator =
      retainedShare * (productCost + totalVarFixedFeesInclGst) +
      shippingPerOrder +
      packagingPerOrder +
      adSpendPerOrder +
      returnRate * reverseShippingPerReturn +
      monthlyFeeInclGstPerOrder;
    breakEvenSellingPrice = Math.max(0, numerator / priceDenominator);
  }

  // Raising ad spend by ₹1 reduces per-shipped-order net profit by exactly ₹1
  const breakEvenAdSpend =
    retainedShare > 0 ? Math.max(0, netProfitPerOrder + adSpendPerOrder) : null;

  const isLoss =
    unitsPerMonth > 0
      ? Math.round(monthlyNetProfit) < 0
      : Math.round(netProfitPerOrder) < 0;

  return {
    sanitizedInputs,
    warnings,
    isLoss,
    retainedShare,
    returnRate,
    grossSellingPricePerOrder,
    netRevenueExGstPerRetainedOrder,
    outputGstPerRetainedOrder,
    effectiveRates,
    perShippedOrder: {
      retainedRevenueExGst,
      productCost: retainedProductCost,
      channelAndGatewayFeesBase,
      feeGst,
      totalFeesInclGst,
      keptShippingAndPackaging,
      keptAdSpend,
      returnCost,
      totalCosts: totalCostsPerOrder,
      netProfit: netProfitPerOrder,
    },
    monthly: {
      grossCheckoutVolume: monthlyGrossCheckoutVolume,
      retainedRevenueExGst: monthlyRetainedRevenueExGst,
      outputGstRemitted: monthlyOutputGstRemitted,
      productCost: monthlyProductCost,
      totalFeesInclGst: monthlyFeesInclGst,
      feeGst: monthlyFeeGst,
      forwardShippingAndPackaging: monthlyForwardShippingAndPackaging,
      keptShippingAndPackaging: monthlyKeptShippingAndPackaging,
      adSpend: monthlyAdSpend,
      keptAdSpend: monthlyKeptAdSpend,
      returnCost: monthlyReturnCost,
      totalCosts: monthlyTotalCosts,
      netProfit: monthlyNetProfit,
    },
    marginPct,
    breakEvenSellingPrice,
    breakEvenAdSpend,
  };
}
