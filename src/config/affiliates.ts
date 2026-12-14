import type { ChannelId, GatewayId } from '../lib/types';

export interface AffiliateLinkConfig {
  url: string;
  isAffiliate: boolean;
  label: string;
  ctaText: string;
}

/**
 * Central affiliate & ad-slot configuration.
 * Ranking in compareProviders() is strictly by lowest cost to the seller,
 * never by affiliate status or commission.
 */
export const AFFILIATE_CONFIG = {
  disclosureShort: 'Affiliate link (may earn a commission at no extra cost to you)',
  disclosurePagePath: '/affiliate-disclosure',
  adSlots: {
    enabled: false, // Off by default per project specification
    belowCalculatorId: 'slot-below-calculator',
  },
  channels: {
    own_website: {
      url: 'https://woocommerce.com/',
      isAffiliate: false,
      label: 'Official site',
      ctaText: 'Visit WooCommerce',
    },
    shopify_basic: {
      url: 'https://www.shopify.com/in/pricing',
      isAffiliate: true,
      label: 'Affiliate link',
      ctaText: 'View Shopify Basic',
    },
    shopify_grow: {
      url: 'https://www.shopify.com/in/pricing',
      isAffiliate: true,
      label: 'Affiliate link',
      ctaText: 'View Shopify Grow',
    },
    shopify_advanced: {
      url: 'https://www.shopify.com/in/pricing',
      isAffiliate: true,
      label: 'Affiliate link',
      ctaText: 'View Shopify Advanced',
    },
    amazon_easy_ship: {
      url: 'https://sell.amazon.in/',
      isAffiliate: false,
      label: 'Official site',
      ctaText: 'Sell on Amazon India',
    },
    amazon_fba: {
      url: 'https://sell.amazon.in/fulfillment-by-amazon',
      isAffiliate: false,
      label: 'Official site',
      ctaText: 'Explore Amazon FBA',
    },
  } satisfies Record<ChannelId, AffiliateLinkConfig>,
  gateways: {
    razorpay: {
      url: 'https://razorpay.com/pricing/',
      isAffiliate: true,
      label: 'Affiliate link',
      ctaText: 'Check Razorpay',
    },
    cashfree: {
      url: 'https://www.cashfree.com/payment-gateway-charges',
      isAffiliate: true,
      label: 'Affiliate link',
      ctaText: 'Check Cashfree',
    },
    payu: {
      url: 'https://payu.in/pricing/',
      isAffiliate: false,
      label: 'Official site',
      ctaText: 'Check PayU India',
    },
    phonepe: {
      url: 'https://business.phonepe.com/payment-gateway/pricing',
      isAffiliate: false,
      label: 'Official site',
      ctaText: 'Check PhonePe PG',
    },
  } satisfies Record<GatewayId, AffiliateLinkConfig>,
};
