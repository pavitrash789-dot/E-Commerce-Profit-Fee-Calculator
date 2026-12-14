const envSiteUrl =
  (typeof import.meta !== 'undefined' && import.meta.env?.SITE_URL) ||
  (typeof process !== 'undefined' && process.env?.SITE_URL) ||
  'https://e-commerce-profit-fee-calculator-khaki.vercel.app';

export const SITE_URL = envSiteUrl.replace(/\/$/, '');
export const SITE_NAME = 'NetProfit Calculator';
