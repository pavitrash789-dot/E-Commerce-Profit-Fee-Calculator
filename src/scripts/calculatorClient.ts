import Chart from 'chart.js/auto';
import { AFFILIATE_CONFIG } from '../config/affiliates';
import { calculateProfit, DEFAULT_INPUTS } from '../lib/calculator';
import { compareProviders } from '../lib/compare';
import { formatINR, formatPercent } from '../lib/format';
import { generateTwelveMonthProjection, projectionToCsv } from '../lib/projection';
import { getChannelById, getGatewayById } from '../lib/providers';
import type { CalculatorInputs, ChannelId, GatewayId, GstMode } from '../lib/types';
import { parseQueryToInputs, serializeInputsToQuery } from '../lib/urlState';

function el<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

function readOptionalNumber(input: HTMLInputElement | null): number | null {
  if (!input || input.value.trim() === '') return null;
  const n = Number(input.value);
  return Number.isFinite(n) ? n : null;
}

function readRequiredNumber(input: HTMLInputElement | null, fallback = 0): number {
  if (!input || input.value.trim() === '') return fallback;
  const n = Number(input.value);
  return Number.isFinite(n) ? n : fallback;
}

let currentGstMode: GstMode = DEFAULT_INPUTS.gstMode;
let chartInstance: Chart | null = null;

function isDarkMode(): boolean {
  return document.documentElement.classList.contains('dark');
}

function getInputsFromDom(): CalculatorInputs {
  const sellingPriceInput = el<HTMLInputElement>('input-selling-price');
  const productCostInput = el<HTMLInputElement>('input-product-cost');
  const unitsInput = el<HTMLInputElement>('input-units');
  const channelSelect = el<HTMLSelectElement>('input-channel');
  const gatewaySelect = el<HTMLSelectElement>('input-gateway');
  const shippingInput = el<HTMLInputElement>('input-shipping');
  const packagingInput = el<HTMLInputElement>('input-packaging');
  const adSpendInput = el<HTMLInputElement>('input-ad-spend');
  const returnRateInput = el<HTMLInputElement>('input-return-rate');
  const gstRateSelect = el<HTMLSelectElement>('input-gst-rate');

  const ovChannelPct = el<HTMLInputElement>('ov-channel-pct');
  const ovChannelFixed = el<HTMLInputElement>('ov-channel-fixed');
  const ovMonthlyFee = el<HTMLInputElement>('ov-monthly-fee');
  const ovGatewayPct = el<HTMLInputElement>('ov-gateway-pct');
  const ovGatewayFixed = el<HTMLInputElement>('ov-gateway-fixed');
  const ovFeeGst = el<HTMLInputElement>('ov-fee-gst');
  const ovReverseShipping = el<HTMLInputElement>('ov-reverse-shipping');

  return {
    sellingPrice: readRequiredNumber(sellingPriceInput, 0),
    productCost: readRequiredNumber(productCostInput, 0),
    unitsPerMonth: readRequiredNumber(unitsInput, 0),
    channel: (channelSelect?.value as ChannelId) || DEFAULT_INPUTS.channel,
    gateway: (gatewaySelect?.value as GatewayId) || DEFAULT_INPUTS.gateway,
    shippingPerOrder: readRequiredNumber(shippingInput, 0),
    packagingPerOrder: readRequiredNumber(packagingInput, 0),
    adSpendPerOrder: readRequiredNumber(adSpendInput, 0),
    returnRatePct: readRequiredNumber(returnRateInput, 0),
    gstRatePct: gstRateSelect ? Number(gstRateSelect.value) : DEFAULT_INPUTS.gstRatePct,
    gstMode: currentGstMode,
    reverseShippingPerReturn: readOptionalNumber(ovReverseShipping),
    overrides: {
      channelCommissionPct: readOptionalNumber(ovChannelPct),
      channelFixedFeePerOrder: readOptionalNumber(ovChannelFixed),
      monthlyPlatformFee: readOptionalNumber(ovMonthlyFee),
      gatewayFeePct: readOptionalNumber(ovGatewayPct),
      gatewayFixedFeePerOrder: readOptionalNumber(ovGatewayFixed),
      feeGstPct: readOptionalNumber(ovFeeGst),
    },
  };
}

function setInputsToDom(inputs: CalculatorInputs): void {
  const setVal = (id: string, val: number | string | null | undefined) => {
    const node = el<HTMLInputElement | HTMLSelectElement>(id);
    if (!node) return;
    node.value = val === null || val === undefined ? '' : String(val);
  };

  setVal('input-selling-price', inputs.sellingPrice);
  setVal('input-product-cost', inputs.productCost);
  setVal('input-units', inputs.unitsPerMonth);
  setVal('input-channel', inputs.channel);
  setVal('input-gateway', inputs.gateway);
  setVal('input-shipping', inputs.shippingPerOrder);
  setVal('input-packaging', inputs.packagingPerOrder);
  setVal('input-ad-spend', inputs.adSpendPerOrder);
  setVal('input-return-rate', inputs.returnRatePct);
  setVal('input-gst-rate', inputs.gstRatePct);

  currentGstMode = inputs.gstMode;
  updateGstModeButtons();

  setVal('ov-reverse-shipping', inputs.reverseShippingPerReturn);
  setVal('ov-channel-pct', inputs.overrides?.channelCommissionPct);
  setVal('ov-channel-fixed', inputs.overrides?.channelFixedFeePerOrder);
  setVal('ov-monthly-fee', inputs.overrides?.monthlyPlatformFee);
  setVal('ov-gateway-pct', inputs.overrides?.gatewayFeePct);
  setVal('ov-gateway-fixed', inputs.overrides?.gatewayFixedFeePerOrder);
  setVal('ov-fee-gst', inputs.overrides?.feeGstPct);
}

function updateGstModeButtons(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>('.gst-mode-btn');
  buttons.forEach((btn) => {
    const isSelected = btn.dataset.gstMode === currentGstMode;
    btn.setAttribute('aria-pressed', String(isSelected));
    if (isSelected) {
      btn.className =
        'gst-mode-btn rounded-md px-3 py-1.5 text-xs font-semibold transition-colors bg-white text-indigo-700 shadow-xs dark:bg-zinc-800 dark:text-indigo-300';
    } else {
      btn.className =
        'gst-mode-btn rounded-md px-3 py-1.5 text-xs font-semibold transition-colors text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100';
    }
  });
}

function updatePlaceholders(inputs: CalculatorInputs): void {
  const channel = getChannelById(inputs.channel);
  const gateway = getGatewayById(inputs.gateway);

  const setPlaceholder = (id: string, val: number) => {
    const node = el<HTMLInputElement>(id);
    if (node) node.placeholder = String(val);
  };

  setPlaceholder('ov-channel-pct', channel.commission_pct.value);
  setPlaceholder('ov-channel-fixed', channel.fixed_fee_per_order.value);
  setPlaceholder('ov-monthly-fee', channel.monthly_fee_inr.value);
  setPlaceholder('ov-gateway-pct', channel.requires_gateway ? gateway.fee_pct.value : 0);
  setPlaceholder('ov-gateway-fixed', channel.requires_gateway ? gateway.fixed_fee_inr.value : 0);
  setPlaceholder('ov-fee-gst', 18);
  setPlaceholder('ov-reverse-shipping', inputs.shippingPerOrder);

  const gatewaySelect = el<HTMLSelectElement>('input-gateway');
  const gatewayNote = el<HTMLParagraphElement>('gateway-disabled-note');
  if (gatewaySelect) {
    gatewaySelect.disabled = !channel.requires_gateway;
  }
  if (gatewayNote) {
    gatewayNote.classList.toggle('hidden', channel.requires_gateway);
  }
}

function renderChart(
  cogs: number,
  fees: number,
  keptShipPack: number,
  keptAds: number,
  returnCost: number,
  netProfit: number
): void {
  const canvas = el<HTMLCanvasElement>('cost-breakdown-chart');
  if (!canvas) return;

  const dark = isDarkMode();
  const labels = [
    'Product Cost (COGS)',
    'Platform & PG Fees',
    'Shipping & Packaging',
    'Ad Spend',
    'Return Cost',
  ];
  const values = [
    Math.max(0, cogs),
    Math.max(0, fees),
    Math.max(0, keptShipPack),
    Math.max(0, keptAds),
    Math.max(0, returnCost),
  ];
  const colors = ['#64748b', '#4338ca', '#0284c7', '#d97706', '#e11d48'];

  if (netProfit > 0) {
    labels.push('Net Profit');
    values.push(netProfit);
    colors.push('#059669');
  }

  const total = values.reduce((acc, v) => acc + v, 0);
  const safeValues = total > 0 ? values : [1, 0, 0, 0, 0];

  const textColor = dark ? '#e4e4e7' : '#334155';
  const borderColor = dark ? '#18181b' : '#ffffff';

  if (chartInstance) {
    chartInstance.data.labels = labels;
    chartInstance.data.datasets[0]!.data = safeValues;
    chartInstance.data.datasets[0]!.backgroundColor = colors;
    chartInstance.data.datasets[0]!.borderColor = borderColor;
    if (chartInstance.options.plugins?.legend?.labels) {
      chartInstance.options.plugins.legend.labels.color = textColor;
    }
    chartInstance.update('none');
    return;
  }

  chartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [
        {
          data: safeValues,
          backgroundColor: colors,
          borderColor,
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            color: textColor,
            boxWidth: 10,
            padding: 12,
            font: { size: 11 },
          },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const rawVal = Number(ctx.raw || 0);
              return ` ${ctx.label}: ${formatINR(total > 0 ? rawVal : 0)}`;
            },
          },
        },
      },
    },
  });
}

function setText(id: string, value: string): void {
  const node = el(id);
  if (node) node.textContent = value;
}

function renderComparisonBox(inputs: CalculatorInputs): void {
  const container = el('comparison-list');
  if (!container) return;

  const top3 = compareProviders(inputs, 3);
  container.innerHTML = '';

  top3.forEach((item, idx) => {
    const channelAff = AFFILIATE_CONFIG.channels[item.channelId];
    const gwAff = item.gatewayId ? AFFILIATE_CONFIG.gateways[item.gatewayId] : null;
    const primaryAff = gwAff ?? channelAff;

    const row = document.createElement('div');
    row.className =
      'flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 dark:border-zinc-800 dark:bg-zinc-950/60';

    const left = document.createElement('div');
    left.className = 'min-w-0';

    const titleRow = document.createElement('div');
    titleRow.className = 'flex flex-wrap items-center gap-1.5';

    const rankBadge = document.createElement('span');
    rankBadge.className =
      'inline-flex h-5 w-5 items-center justify-center rounded-full bg-indigo-100 text-[11px] font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300';
    rankBadge.textContent = String(idx + 1);
    titleRow.appendChild(rankBadge);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'text-sm font-semibold text-slate-900 dark:text-zinc-100';
    nameSpan.textContent = item.providerLabel;
    titleRow.appendChild(nameSpan);

    if (item.isCurrentSelection) {
      const currBadge = document.createElement('span');
      currBadge.className =
        'rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-zinc-800 dark:text-zinc-300';
      currBadge.textContent = 'Current';
      titleRow.appendChild(currBadge);
    }

    if (item.hasUnverifiedRates) {
      const unvBadge = document.createElement('span');
      unvBadge.className =
        'rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300';
      unvBadge.textContent = 'UNVERIFIED';
      titleRow.appendChild(unvBadge);
    }

    const subText = document.createElement('p');
    subText.className = 'mt-1 text-xs text-slate-600 dark:text-zinc-400 tabular-nums';
    subText.textContent = `Monthly fees: ${formatINR(item.monthlyFeesInclGst)} · Net profit: ${formatINR(item.monthlyNetProfit)}/mo`;

    left.appendChild(titleRow);
    left.appendChild(subText);

    const right = document.createElement('div');
    right.className = 'flex items-center justify-between sm:justify-end gap-3 shrink-0';

    const savingsSpan = document.createElement('span');
    if (item.yearlySavingsVsCurrent > 0.5) {
      savingsSpan.className =
        'rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300';
      savingsSpan.textContent = `Save ${formatINR(item.yearlySavingsVsCurrent)}/yr`;
    } else {
      savingsSpan.className = 'text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums';
      savingsSpan.textContent = item.isCurrentSelection ? 'Current setup' : '₹0/yr savings';
    }

    const link = document.createElement('a');
    link.href = primaryAff.url;
    link.target = '_blank';
    link.rel = primaryAff.isAffiliate
      ? 'noopener noreferrer sponsored'
      : 'noopener noreferrer';
    link.className =
      'inline-flex flex-col items-end text-xs font-medium text-indigo-700 hover:underline dark:text-indigo-400';

    const ctaLine = document.createElement('span');
    ctaLine.textContent = `${primaryAff.ctaText} →`;
    const labelLine = document.createElement('span');
    labelLine.className = 'text-[10px] font-normal text-slate-500 dark:text-zinc-400';
    labelLine.textContent = primaryAff.label;

    link.appendChild(ctaLine);
    link.appendChild(labelLine);

    right.appendChild(savingsSpan);
    right.appendChild(link);

    row.appendChild(left);
    row.appendChild(right);
    container.appendChild(row);
  });
}

function renderCsvSummary(inputs: CalculatorInputs): void {
  const rows = generateTwelveMonthProjection(inputs);
  const yearProfit = rows[rows.length - 1]?.cumulativeProfitInr ?? 0;
  const yearRev = rows.reduce((sum, r) => sum + r.netRevenueExGstInr, 0);
  setText('csv-year-rev', formatINR(yearRev));
  setText('csv-year-profit', formatINR(yearProfit));
}

function render(): void {
  const inputs = getInputsFromDom();
  updatePlaceholders(inputs);
  const result = calculateProfit(inputs);

  // Sync URL query parameters without pushing browser history entries
  const qs = serializeInputsToQuery(inputs);
  const nextUrl = `${window.location.pathname}?${qs}`;
  window.history.replaceState(null, '', nextUrl);

  // Headline numbers
  const monthEl = el('out-profit-month');
  if (monthEl) {
    monthEl.textContent = formatINR(result.monthly.netProfit);
    monthEl.className = `mt-1 text-3xl sm:text-4xl font-bold tracking-tight tabular-nums ${
      result.isLoss
        ? 'text-rose-700 dark:text-rose-400'
        : 'text-emerald-700 dark:text-emerald-400'
    }`;
  }

  const orderEl = el('out-profit-order');
  if (orderEl) {
    orderEl.textContent = formatINR(result.perShippedOrder.netProfit);
    orderEl.className = `mt-1 text-3xl sm:text-4xl font-bold tracking-tight tabular-nums ${
      result.perShippedOrder.netProfit < 0
        ? 'text-rose-700 dark:text-rose-400'
        : 'text-slate-900 dark:text-zinc-50'
    }`;
  }

  setText('out-margin', formatPercent(result.marginPct, 1));
  setText(
    'out-breakeven-price',
    result.breakEvenSellingPrice !== null ? formatINR(result.breakEvenSellingPrice) : '—'
  );
  setText(
    'out-breakeven-ad',
    result.breakEvenAdSpend !== null ? formatINR(result.breakEvenAdSpend) : '—'
  );

  // Loss warning banner
  const lossBanner = el('loss-warning-banner');
  const lossDetail = el('loss-warning-detail');
  if (lossBanner) {
    lossBanner.className = result.isLoss
      ? 'flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-200'
      : 'hidden';
  }
  if (lossDetail && result.isLoss) {
    if (result.breakEvenSellingPrice !== null) {
      lossDetail.textContent = `Minimum selling price to break even is ${formatINR(
        result.breakEvenSellingPrice
      )} (or reduce ad spend/returns).`;
    } else {
      lossDetail.textContent =
        'Current fee % and return rate exceed 100% of retained revenue. Adjust return rate or fees.';
    }
  }

  // Input / edge-case warnings
  const warnBox = el('input-warnings-box');
  const warnList = el('input-warnings-list');
  if (warnBox && warnList) {
    if (result.warnings.length > 0) {
      warnList.innerHTML = '';
      for (const w of result.warnings) {
        const li = document.createElement('li');
        li.textContent = w;
        warnList.appendChild(li);
      }
      warnBox.classList.remove('hidden');
    } else {
      warnBox.classList.add('hidden');
    }
  }

  // Unverified indicator
  const unverifiedBadge = el('unverified-badge');
  const unverifiedTag = el('out-unverified-tag');
  if (unverifiedBadge) {
    unverifiedBadge.classList.toggle('hidden', !result.effectiveRates.hasUnverifiedDefaults);
  }
  if (unverifiedTag) {
    unverifiedTag.classList.toggle('hidden', !result.effectiveRates.hasUnverifiedDefaults);
  }

  // Breakdown table
  setText('row-rev-order', formatINR(result.perShippedOrder.retainedRevenueExGst));
  setText('row-rev-month', formatINR(result.monthly.retainedRevenueExGst));
  setText('row-cogs-order', formatINR(result.perShippedOrder.productCost));
  setText('row-cogs-month', formatINR(result.monthly.productCost));
  setText('row-fees-order', formatINR(result.perShippedOrder.totalFeesInclGst));
  setText('row-fees-month', formatINR(result.monthly.totalFeesInclGst));
  setText('row-feegst-order', formatINR(result.perShippedOrder.feeGst));
  setText('row-feegst-month', formatINR(result.monthly.feeGst));
  setText('row-ship-order', formatINR(result.perShippedOrder.keptShippingAndPackaging));
  setText('row-ship-month', formatINR(result.monthly.keptShippingAndPackaging));
  setText('row-ad-order', formatINR(result.perShippedOrder.keptAdSpend));
  setText('row-ad-month', formatINR(result.monthly.keptAdSpend));
  setText('row-ret-order', formatINR(result.perShippedOrder.returnCost));
  setText('row-ret-month', formatINR(result.monthly.returnCost));
  setText('row-net-order', formatINR(result.perShippedOrder.netProfit));
  setText('row-net-month', formatINR(result.monthly.netProfit));
  setText(
    'row-gst-order',
    formatINR(result.outputGstPerRetainedOrder * result.retainedShare)
  );
  setText('row-gst-month', formatINR(result.monthly.outputGstRemitted));

  const n = result.sanitizedInputs.unitsPerMonth;
  const chartScale = n > 0 ? n : 1;
  renderChart(
    result.perShippedOrder.productCost * chartScale,
    result.perShippedOrder.totalFeesInclGst * chartScale,
    result.perShippedOrder.keptShippingAndPackaging * chartScale,
    result.perShippedOrder.keptAdSpend * chartScale,
    result.perShippedOrder.returnCost * chartScale,
    result.perShippedOrder.netProfit * chartScale
  );

  renderComparisonBox(result.sanitizedInputs);
  renderCsvSummary(result.sanitizedInputs);

  // Dispatch event for any external listeners
  window.dispatchEvent(
    new CustomEvent('calculator:updated', {
      detail: { inputs: result.sanitizedInputs, result },
    })
  );
}

function init(): void {
  const form = el<HTMLFormElement>('calculator-form');
  if (!form) return;

  if (window.location.search) {
    const fromQuery = parseQueryToInputs(window.location.search);
    setInputsToDom(fromQuery);
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);

  document.querySelectorAll<HTMLButtonElement>('.gst-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.gstMode as GstMode | undefined;
      if (mode === 'inclusive' || mode === 'exclusive') {
        currentGstMode = mode;
        updateGstModeButtons();
        render();
      }
    });
  });

  el('reset-overrides-btn')?.addEventListener('click', () => {
    [
      'ov-channel-pct',
      'ov-channel-fixed',
      'ov-monthly-fee',
      'ov-gateway-pct',
      'ov-gateway-fixed',
      'ov-fee-gst',
      'ov-reverse-shipping',
    ].forEach((id) => {
      const node = el<HTMLInputElement>(id);
      if (node) node.value = '';
    });
    render();
  });

  el('reset-all-btn')?.addEventListener('click', () => {
    setInputsToDom(DEFAULT_INPUTS);
    render();
  });

  el('copy-link-btn')?.addEventListener('click', async () => {
    const label = el('copy-link-label');
    try {
      await navigator.clipboard.writeText(window.location.href);
      if (label) {
        label.textContent = 'Copied!';
        setTimeout(() => {
          label.textContent = 'Copy link';
        }, 1800);
      }
    } catch {
      if (label) {
        label.textContent = 'Copy from address bar';
        setTimeout(() => {
          label.textContent = 'Copy link';
        }, 2200);
      }
    }
  });

  el('download-csv-btn')?.addEventListener('click', () => {
    const inputs = getInputsFromDom();
    const rows = generateTwelveMonthProjection(inputs);
    const csv = projectionToCsv(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'india-ecom-12-month-projection.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  });

  window.addEventListener('themechange', () => {
    render();
  });

  render();
}

init();
