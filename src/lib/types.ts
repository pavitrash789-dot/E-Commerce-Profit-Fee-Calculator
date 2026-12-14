export type ChannelId =
  | 'own_website'
  | 'shopify_basic'
  | 'shopify_grow'
  | 'shopify_advanced'
  | 'amazon_easy_ship'
  | 'amazon_fba';

export type GatewayId = 'razorpay' | 'cashfree' | 'payu' | 'phonepe';

export type GstMode = 'inclusive' | 'exclusive';

export type VerificationStatus = 'VERIFIED' | 'UNVERIFIED';

export interface SourcedFigure {
  value: number;
  verification_status: VerificationStatus;
  source_url: string;
  last_verified: string;
  note?: string;
}

export interface ChannelData {
  id: ChannelId;
  name: string;
  short_name: string;
  category: 'd2c' | 'marketplace';
  requires_gateway: boolean;
  commission_pct: SourcedFigure;
  fixed_fee_per_order: SourcedFigure;
  monthly_fee_inr: SourcedFigure;
  default_shipping_inr: SourcedFigure;
}

export interface GatewayData {
  id: GatewayId;
  name: string;
  short_name: string;
  fee_pct: SourcedFigure;
  fixed_fee_inr: SourcedFigure;
}

export interface FeeOverrides {
  channelCommissionPct?: number | null;
  channelFixedFeePerOrder?: number | null;
  monthlyPlatformFee?: number | null;
  gatewayFeePct?: number | null;
  gatewayFixedFeePerOrder?: number | null;
  feeGstPct?: number | null;
}

export interface CalculatorInputs {
  sellingPrice: number;
  productCost: number;
  unitsPerMonth: number;
  channel: ChannelId;
  gateway: GatewayId;
  shippingPerOrder: number;
  packagingPerOrder: number;
  adSpendPerOrder: number;
  returnRatePct: number;
  gstRatePct: number;
  gstMode: GstMode;
  reverseShippingPerReturn?: number | null;
  overrides?: FeeOverrides;
}

export interface EffectiveFeeRates {
  channelCommissionPct: number;
  channelFixedFeePerOrder: number;
  monthlyPlatformFee: number;
  gatewayFeePct: number;
  gatewayFixedFeePerOrder: number;
  feeGstPct: number;
  hasUnverifiedDefaults: boolean;
}

export interface OrderBreakdown {
  retainedRevenueExGst: number;
  productCost: number;
  channelAndGatewayFeesBase: number;
  feeGst: number;
  totalFeesInclGst: number;
  keptShippingAndPackaging: number;
  keptAdSpend: number;
  returnCost: number;
  totalCosts: number;
  netProfit: number;
}

export interface MonthlyBreakdown {
  grossCheckoutVolume: number;
  retainedRevenueExGst: number;
  outputGstRemitted: number;
  productCost: number;
  totalFeesInclGst: number;
  feeGst: number;
  forwardShippingAndPackaging: number;
  keptShippingAndPackaging: number;
  adSpend: number;
  keptAdSpend: number;
  returnCost: number;
  totalCosts: number;
  netProfit: number;
}

export interface CalculatorResult {
  sanitizedInputs: CalculatorInputs;
  warnings: string[];
  isLoss: boolean;
  retainedShare: number;
  returnRate: number;
  grossSellingPricePerOrder: number;
  netRevenueExGstPerRetainedOrder: number;
  outputGstPerRetainedOrder: number;
  effectiveRates: EffectiveFeeRates;
  perShippedOrder: OrderBreakdown;
  monthly: MonthlyBreakdown;
  marginPct: number;
  breakEvenSellingPrice: number | null;
  breakEvenAdSpend: number | null;
}

export interface ProviderComparisonItem {
  channelId: ChannelId;
  channelName: string;
  gatewayId: GatewayId | null;
  gatewayName: string;
  providerLabel: string;
  monthlyFeesInclGst: number;
  monthlyTotalCost: number;
  monthlyNetProfit: number;
  yearlySavingsVsCurrent: number;
  hasUnverifiedRates: boolean;
  isCurrentSelection: boolean;
}

export interface ProjectionRow {
  month: number;
  monthLabel: string;
  unitsShipped: number;
  retainedUnits: number;
  grossSalesInr: number;
  netRevenueExGstInr: number;
  outputGstInr: number;
  cogsInr: number;
  feesInclGstInr: number;
  shippingAndPackagingInr: number;
  adSpendInr: number;
  returnCostInr: number;
  netProfitInr: number;
  cumulativeProfitInr: number;
}
