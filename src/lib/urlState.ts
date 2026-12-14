import { DEFAULT_INPUTS } from './calculator';
import { CHANNELS, GATEWAYS } from './providers';
import type { CalculatorInputs, ChannelId, GatewayId, GstMode } from './types';

const VALID_CHANNELS = new Set<string>(CHANNELS.map((c) => c.id));
const VALID_GATEWAYS = new Set<string>(GATEWAYS.map((g) => g.id));

function parseNum(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function serializeInputsToQuery(inputs: CalculatorInputs): string {
  const params = new URLSearchParams();
  params.set('p', String(inputs.sellingPrice));
  params.set('c', String(inputs.productCost));
  params.set('u', String(inputs.unitsPerMonth));
  params.set('ch', inputs.channel);
  params.set('gw', inputs.gateway);
  params.set('sh', String(inputs.shippingPerOrder));
  params.set('pk', String(inputs.packagingPerOrder));
  params.set('ad', String(inputs.adSpendPerOrder));
  params.set('rr', String(inputs.returnRatePct));
  params.set('gst', String(inputs.gstRatePct));
  params.set('gm', inputs.gstMode);

  if (
    inputs.reverseShippingPerReturn !== null &&
    inputs.reverseShippingPerReturn !== undefined
  ) {
    params.set('rs', String(inputs.reverseShippingPerReturn));
  }

  const ov = inputs.overrides;
  if (ov) {
    if (ov.channelCommissionPct !== null && ov.channelCommissionPct !== undefined) {
      params.set('ocp', String(ov.channelCommissionPct));
    }
    if (ov.channelFixedFeePerOrder !== null && ov.channelFixedFeePerOrder !== undefined) {
      params.set('ocf', String(ov.channelFixedFeePerOrder));
    }
    if (ov.monthlyPlatformFee !== null && ov.monthlyPlatformFee !== undefined) {
      params.set('omf', String(ov.monthlyPlatformFee));
    }
    if (ov.gatewayFeePct !== null && ov.gatewayFeePct !== undefined) {
      params.set('ogp', String(ov.gatewayFeePct));
    }
    if (ov.gatewayFixedFeePerOrder !== null && ov.gatewayFixedFeePerOrder !== undefined) {
      params.set('ogf', String(ov.gatewayFixedFeePerOrder));
    }
    if (ov.feeGstPct !== null && ov.feeGstPct !== undefined) {
      params.set('ofg', String(ov.feeGstPct));
    }
    if (ov.ownWebsiteUpkeepMonthly !== null && ov.ownWebsiteUpkeepMonthly !== undefined) {
      params.set('ou', String(ov.ownWebsiteUpkeepMonthly));
    }
  }

  return params.toString();
}

export function parseQueryToInputs(search: string): CalculatorInputs {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  const chRaw = params.get('ch');
  const channel: ChannelId =
    chRaw && VALID_CHANNELS.has(chRaw) ? (chRaw as ChannelId) : DEFAULT_INPUTS.channel;

  const gwRaw = params.get('gw');
  const gateway: GatewayId =
    gwRaw && VALID_GATEWAYS.has(gwRaw) ? (gwRaw as GatewayId) : DEFAULT_INPUTS.gateway;

  const gmRaw = params.get('gm');
  const gstMode: GstMode =
    gmRaw === 'exclusive' || gmRaw === 'inclusive' ? gmRaw : DEFAULT_INPUTS.gstMode;

  return {
    sellingPrice: parseNum(params.get('p')) ?? DEFAULT_INPUTS.sellingPrice,
    productCost: parseNum(params.get('c')) ?? DEFAULT_INPUTS.productCost,
    unitsPerMonth: parseNum(params.get('u')) ?? DEFAULT_INPUTS.unitsPerMonth,
    channel,
    gateway,
    shippingPerOrder: parseNum(params.get('sh')) ?? DEFAULT_INPUTS.shippingPerOrder,
    packagingPerOrder: parseNum(params.get('pk')) ?? DEFAULT_INPUTS.packagingPerOrder,
    adSpendPerOrder: parseNum(params.get('ad')) ?? DEFAULT_INPUTS.adSpendPerOrder,
    returnRatePct: parseNum(params.get('rr')) ?? DEFAULT_INPUTS.returnRatePct,
    gstRatePct: parseNum(params.get('gst')) ?? DEFAULT_INPUTS.gstRatePct,
    gstMode,
    reverseShippingPerReturn: parseNum(params.get('rs')),
    overrides: {
      channelCommissionPct: parseNum(params.get('ocp')),
      channelFixedFeePerOrder: parseNum(params.get('ocf')),
      monthlyPlatformFee: parseNum(params.get('omf')),
      gatewayFeePct: parseNum(params.get('ogp')),
      gatewayFixedFeePerOrder: parseNum(params.get('ogf')),
      feeGstPct: parseNum(params.get('ofg')),
      ownWebsiteUpkeepMonthly: parseNum(params.get('ou')),
    },
  };
}
