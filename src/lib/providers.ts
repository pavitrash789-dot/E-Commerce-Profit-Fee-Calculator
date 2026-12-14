import channelsJson from '../data/channels.json';
import gatewaysJson from '../data/gateways.json';
import gstJson from '../data/gst.json';
import shippingJson from '../data/shipping.json';
import type { ChannelData, ChannelId, GatewayData, GatewayId } from './types';

export const CHANNELS = channelsJson.channels as ChannelData[];
export const GATEWAYS = gatewaysJson.gateways as GatewayData[];
export const GST_DATA = gstJson;
export const SHIPPING_DATA = shippingJson;

export const FEE_GST_DEFAULT_PCT = gstJson.fee_gst_rate.rate_pct;

export function getChannelById(id: ChannelId): ChannelData {
  const found = CHANNELS.find((c) => c.id === id);
  if (!found) {
    return CHANNELS[0]!;
  }
  return found;
}

export function getGatewayById(id: GatewayId): GatewayData {
  const found = GATEWAYS.find((g) => g.id === id);
  if (!found) {
    return GATEWAYS[0]!;
  }
  return found;
}
