const inrFormatterCache = new Map<number, Intl.NumberFormat>();
const numFormatterCache = new Map<number, Intl.NumberFormat>();

function getInrFormatter(decimals: number): Intl.NumberFormat {
  let fmt = inrFormatterCache.get(decimals);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    inrFormatterCache.set(decimals, fmt);
  }
  return fmt;
}

function getNumberFormatter(decimals: number): Intl.NumberFormat {
  let fmt = numFormatterCache.get(decimals);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    numFormatterCache.set(decimals, fmt);
  }
  return fmt;
}

/**
 * Formats an INR value using Indian digit grouping (e.g., ₹1,23,456).
 * Guards against -0, NaN, and Infinity.
 */
export function formatINR(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) {
    return '₹0';
  }
  const clean = Math.abs(value) < 0.0001 ? 0 : value;
  const formatted = getInrFormatter(decimals).format(clean);
  return formatted;
}

export function formatNumberIN(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  const clean = Math.abs(value) < 0.0001 ? 0 : value;
  return getNumberFormatter(decimals).format(clean);
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) {
    return '0.0%';
  }
  const clean = Math.abs(value) < 0.0001 ? 0 : value;
  return `${clean.toFixed(decimals)}%`;
}
