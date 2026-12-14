import { calculateProfit } from './calculator';
import { CHANNELS, GATEWAYS } from './providers';
import type {
  CalculatorInputs,
  GatewayId,
  ProviderComparisonItem,
} from './types';

/**
 * Evaluates all suitable channel + payment gateway combinations using catalog rates
 * and ranks them strictly by lowest total monthly cost to the seller (never by affiliate commission).
 */
export function compareProviders(
  inputs: CalculatorInputs,
  limit = 3
): ProviderComparisonItem[] {
  const currentResult = calculateProfit(inputs);
  const candidates: ProviderComparisonItem[] = [];

  for (const channel of CHANNELS) {
    if (channel.requires_gateway) {
      for (const gateway of GATEWAYS) {
        const candidateInputs: CalculatorInputs = {
          ...inputs,
          channel: channel.id,
          gateway: gateway.id,
          overrides: {},
        };
        const res = calculateProfit(candidateInputs);
        const isCurrent =
          inputs.channel === channel.id && inputs.gateway === gateway.id;

        candidates.push({
          channelId: channel.id,
          channelName: channel.short_name,
          gatewayId: gateway.id,
          gatewayName: gateway.short_name,
          providerLabel: `${channel.short_name} + ${gateway.short_name}`,
          monthlyFeesInclGst: res.monthly.totalFeesInclGst,
          monthlyTotalCost: res.monthly.totalCosts,
          monthlyNetProfit: res.monthly.netProfit,
          yearlySavingsVsCurrent:
            (currentResult.monthly.totalCosts - res.monthly.totalCosts) * 12,
          hasUnverifiedRates: res.effectiveRates.hasUnverifiedDefaults,
          isCurrentSelection: isCurrent,
        });
      }
    } else {
      const candidateInputs: CalculatorInputs = {
        ...inputs,
        channel: channel.id,
        gateway: inputs.gateway as GatewayId,
        overrides: {},
      };
      const res = calculateProfit(candidateInputs);
      const isCurrent = inputs.channel === channel.id;

      candidates.push({
        channelId: channel.id,
        channelName: channel.short_name,
        gatewayId: null,
        gatewayName: 'Built-in',
        providerLabel: channel.short_name,
        monthlyFeesInclGst: res.monthly.totalFeesInclGst,
        monthlyTotalCost: res.monthly.totalCosts,
        monthlyNetProfit: res.monthly.netProfit,
        yearlySavingsVsCurrent:
          (currentResult.monthly.totalCosts - res.monthly.totalCosts) * 12,
        hasUnverifiedRates: res.effectiveRates.hasUnverifiedDefaults,
        isCurrentSelection: isCurrent,
      });
    }
  }

  candidates.sort((a, b) => {
    if (Math.abs(a.monthlyTotalCost - b.monthlyTotalCost) > 0.001) {
      return a.monthlyTotalCost - b.monthlyTotalCost;
    }
    return a.providerLabel.localeCompare(b.providerLabel);
  });

  return candidates.slice(0, Math.max(0, limit));
}
