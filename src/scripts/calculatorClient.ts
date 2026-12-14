import { AFFILIATE_CONFIG } from '../config/affiliates';
import { calculateProfit, DEFAULT_INPUTS } from '../lib/calculator';
import { compareProviders } from '../lib/compare';
import { formatINR, formatPercent } from '../lib/format';
import { generateTwelveMonthProjection, projectionToCsv } from '../lib/projection';
import { getChannelById, getGatewayById } from '../lib/providers';
import { buildSettlementStatement } from '../lib/settlement';
import type {
  CalculatorInputs,
  CalculatorResult,
  ChannelId,
  GatewayId,
  GstMode,
  SettlementMode,
} from '../lib/types';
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
let currentSettlementMode: SettlementMode = 'monthly';

function getInputsFromDom(): CalculatorInputs {
  return {
    sellingPrice: readRequiredNumber(el<HTMLInputElement>('input-selling-price'), 0),
    productCost: readRequiredNumber(el<HTMLInputElement>('input-product-cost'), 0),
    unitsPerMonth: readRequiredNumber(el<HTMLInputElement>('input-units'), 0),
    channel: (el<HTMLSelectElement>('input-channel')?.value as ChannelId) || DEFAULT_INPUTS.channel,
    gateway: (el<HTMLSelectElement>('input-gateway')?.value as GatewayId) || DEFAULT_INPUTS.gateway,
    shippingPerOrder: readRequiredNumber(el<HTMLInputElement>('input-shipping'), 0),
    packagingPerOrder: readRequiredNumber(el<HTMLInputElement>('input-packaging'), 0),
    adSpendPerOrder: readRequiredNumber(el<HTMLInputElement>('input-ad-spend'), 0),
    returnRatePct: readRequiredNumber(el<HTMLInputElement>('input-return-rate'), 0),
    gstRatePct: el<HTMLSelectElement>('input-gst-rate')
      ? Number(el<HTMLSelectElement>('input-gst-rate')!.value)
      : DEFAULT_INPUTS.gstRatePct,
    gstMode: currentGstMode,
    reverseShippingPerReturn: readOptionalNumber(el<HTMLInputElement>('ov-reverse-shipping')),
    overrides: {
      channelCommissionPct: readOptionalNumber(el<HTMLInputElement>('ov-channel-pct')),
      channelFixedFeePerOrder: readOptionalNumber(el<HTMLInputElement>('ov-channel-fixed')),
      monthlyPlatformFee: readOptionalNumber(el<HTMLInputElement>('ov-monthly-fee')),
      gatewayFeePct: readOptionalNumber(el<HTMLInputElement>('ov-gateway-pct')),
      gatewayFixedFeePerOrder: readOptionalNumber(el<HTMLInputElement>('ov-gateway-fixed')),
      feeGstPct: readOptionalNumber(el<HTMLInputElement>('ov-fee-gst')),
      ownWebsiteUpkeepMonthly: readOptionalNumber(el<HTMLInputElement>('ov-own-upkeep')),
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
  setVal('ov-own-upkeep', inputs.overrides?.ownWebsiteUpkeepMonthly);
}

function updateGstModeButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('.gst-mode-btn').forEach((btn) => {
    const isSelected = btn.dataset.gstMode === currentGstMode;
    btn.setAttribute('aria-pressed', String(isSelected));
    btn.className = isSelected
      ? 'gst-mode-btn rounded-[4px] px-3 py-1.5 text-xs font-medium bg-white text-[#1F4FD8] border border-[#D9DEE7] dark:bg-[#151F30] dark:text-[#5B8DEF] dark:border-[#27344D]'
      : 'gst-mode-btn rounded-[4px] px-3 py-1.5 text-xs font-medium text-[#4D5972] hover:text-[#16213A] dark:text-[#9AA7BD] dark:hover:text-[#EDF2F7]';
  });
}

function updateSettlementModeButtons(): void {
  document.querySelectorAll<HTMLButtonElement>('.settlement-mode-btn').forEach((btn) => {
    const isSelected = btn.dataset.settlementMode === currentSettlementMode;
    btn.setAttribute('aria-pressed', String(isSelected));
    btn.className = isSelected
      ? 'settlement-mode-btn rounded-[4px] px-3 py-1 text-xs font-medium bg-white text-[#1F4FD8] border border-[#D9DEE7] dark:bg-[#0F1623] dark:text-[#5B8DEF] dark:border-[#27344D]'
      : 'settlement-mode-btn rounded-[4px] px-3 py-1 text-xs font-medium text-[#4D5972] hover:text-[#16213A] dark:text-[#9AA7BD] dark:hover:text-[#EDF2F7]';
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
  if (gatewaySelect) gatewaySelect.disabled = !channel.requires_gateway;
  if (gatewayNote) gatewayNote.classList.toggle('hidden', channel.requires_gateway);
}

function setText(id: string, value: string): void {
  const node = el(id);
  if (node) node.textContent = value;
}

function profitColorClass(value: number): string {
  const rounded = Math.round(value);
  if (rounded < 0) return 'text-[#B3261E] dark:text-[#F87171]';
  if (rounded > 0) return 'text-[#0F7B4F] dark:text-[#34D399]';
  return 'text-[#16213A] dark:text-[#EDF2F7]';
}

function renderSettlement(result: CalculatorResult): void {
  const container = el('settlement-rows');
  if (!container) return;

  const stmt = buildSettlementStatement(result, currentSettlementMode);
  container.innerHTML = '';

  for (const row of stmt.rows) {
    const isCredit = row.kind === 'credit';
    const isProfit = row.kind === 'profit';
    const isLossRow = row.kind === 'loss';

    const rowEl = document.createElement('div');
    rowEl.className = `grid grid-cols-[minmax(0,1.4fr)_minmax(56px,1fr)_auto] items-center gap-3 py-2.5 text-sm${
      isProfit || isLossRow ? ' pt-3 font-semibold' : ''
    }`;

    const labelCol = document.createElement('div');
    labelCol.className = 'min-w-0';

    const labelText = document.createElement('div');
    labelText.className = 'text-[#16213A] dark:text-[#EDF2F7] leading-snug';
    labelText.textContent = row.label;
    labelCol.appendChild(labelText);

    if (row.sublabel) {
      const subText = document.createElement('div');
      subText.className = 'text-[11px] font-normal text-[#4D5972] dark:text-[#9AA7BD] leading-snug';
      subText.textContent = row.sublabel;
      labelCol.appendChild(subText);
    }

    const barTrack = document.createElement('div');
    barTrack.className = 'h-1.5 w-full bg-[#F1F4F8] dark:bg-[#1B263B] rounded-[2px] overflow-hidden';
    barTrack.setAttribute('aria-hidden', 'true');

    const barFill = document.createElement('div');
    const isTaxOrReturn =
      row.id === 'returned_sales' || row.id === 'gst' || row.id === 'return_costs';
    const isFulfillment =
      row.id === 'product_cost' || row.id === 'shipping_packaging';
    const barColor = isProfit
      ? 'bg-[#0F7B4F] dark:bg-[#34D399]'
      : isLossRow
        ? 'bg-[#B3261E] dark:bg-[#F87171]'
        : isCredit
          ? 'bg-[#16213A] dark:bg-[#CBD5E1]'
          : isTaxOrReturn
            ? 'bg-[#B45309] dark:bg-[#F59E0B]'
            : isFulfillment
              ? 'bg-[#0E7490] dark:bg-[#22D3EE]'
              : 'bg-[#1F4FD8] dark:bg-[#5B8DEF]';
    barFill.className = `h-full rounded-[2px] ${barColor}`;
    barFill.style.width = `${row.pctOfPayment.toFixed(1)}%`;
    barTrack.appendChild(barFill);

    const amountCol = document.createElement('div');
    const amountColor = isProfit
      ? 'text-[#0F7B4F] dark:text-[#34D399]'
      : isLossRow
        ? 'text-[#B3261E] dark:text-[#F87171]'
        : 'text-[#16213A] dark:text-[#EDF2F7]';
    amountCol.className = `text-right whitespace-nowrap font-medium ${amountColor}`;
    const prefix = row.kind === 'deduction' && row.amount > 0 ? '−' : '';
    amountCol.textContent = `${prefix}${formatINR(row.amount)}`;

    rowEl.appendChild(labelCol);
    rowEl.appendChild(barTrack);
    rowEl.appendChild(amountCol);
    container.appendChild(rowEl);
  }
}

function renderComparisonBox(inputs: CalculatorInputs): void {
  const tbody = el('comparison-tbody');
  if (!tbody) return;

  const top3 = compareProviders(inputs, 3);
  tbody.innerHTML = '';

  top3.forEach((item, idx) => {
    const channelAff = AFFILIATE_CONFIG.channels[item.channelId];
    const gwAff = item.gatewayId ? AFFILIATE_CONFIG.gateways[item.gatewayId] : null;
    const primaryAff = gwAff ?? channelAff;

    const savingsLabel =
      item.yearlySavingsVsCurrent === null
        ? 'Add upkeep cost'
        : item.yearlySavingsVsCurrent > 0.5
          ? `${formatINR(item.yearlySavingsVsCurrent)}/yr`
          : item.isCurrentSelection
            ? 'Current'
            : '₹0/yr';

    const tr = document.createElement('tr');

    const tdName = document.createElement('td');
    tdName.className = 'py-2.5 pr-2 text-[#16213A] dark:text-[#EDF2F7]';
    const nameDiv = document.createElement('div');
    nameDiv.className = 'font-medium';
    nameDiv.textContent = `${idx + 1}. ${item.providerLabel}`;
    if (item.isCurrentSelection) {
      const curr = document.createElement('span');
      curr.className = 'ml-1 text-[11px] font-normal text-[#4D5972] dark:text-[#9AA7BD]';
      curr.textContent = '(current)';
      nameDiv.appendChild(curr);
    }
    tdName.appendChild(nameDiv);

    const mobileMeta = document.createElement('div');
    mobileMeta.className = 'sm:hidden mt-0.5 text-[11px] text-[#4D5972] dark:text-[#9AA7BD]';
    mobileMeta.textContent = `Fees ${formatINR(item.monthlyFeesInclGst)} · ${savingsLabel}`;
    tdName.appendChild(mobileMeta);

    const tdFees = document.createElement('td');
    tdFees.className =
      'hidden sm:table-cell py-2.5 px-3 text-right whitespace-nowrap text-[#16213A] dark:text-[#EDF2F7]';
    tdFees.textContent = formatINR(item.monthlyFeesInclGst);

    const tdProfit = document.createElement('td');
    tdProfit.className = `py-2.5 px-2 sm:px-3 text-right whitespace-nowrap font-medium ${profitColorClass(
      item.monthlyNetProfit
    )}`;
    tdProfit.textContent = formatINR(item.monthlyNetProfit);

    const tdSavings = document.createElement('td');
    tdSavings.className =
      'hidden sm:table-cell py-2.5 px-3 text-right whitespace-nowrap text-[#4D5972] dark:text-[#9AA7BD]';
    tdSavings.textContent = savingsLabel;

    const tdLink = document.createElement('td');
    tdLink.className = 'py-2.5 pl-2 sm:pl-3 text-right whitespace-nowrap';
    const a = document.createElement('a');
    a.href = primaryAff.url;
    a.target = '_blank';
    a.rel = primaryAff.isAffiliate ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
    a.className = 'text-xs font-medium text-[#1F4FD8] hover:underline dark:text-[#5B8DEF]';
    a.textContent = primaryAff.isAffiliate ? 'Visit (affiliate)' : 'Visit site';
    tdLink.appendChild(a);

    tr.appendChild(tdName);
    tr.appendChild(tdFees);
    tr.appendChild(tdProfit);
    tr.appendChild(tdSavings);
    tr.appendChild(tdLink);
    tbody.appendChild(tr);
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

  const qs = serializeInputsToQuery(inputs);
  window.history.replaceState(null, '', `${window.location.pathname}?${qs}`);

  // Desktop & Mobile headline profit
  const monthEl = el('out-profit-month');
  if (monthEl) {
    monthEl.textContent = formatINR(result.monthly.netProfit);
    monthEl.className = `mt-1 text-4xl sm:text-5xl font-bold tracking-tight tabular-nums ${profitColorClass(
      result.monthly.netProfit
    )}`;
  }

  const orderEl = el('out-profit-order');
  if (orderEl) {
    orderEl.textContent = formatINR(result.perShippedOrder.netProfit);
    orderEl.className = `mt-1 text-lg font-semibold ${profitColorClass(
      result.perShippedOrder.netProfit
    )}`;
  }

  const mobileProfitEl = el('mobile-bar-profit');
  if (mobileProfitEl) {
    mobileProfitEl.textContent = formatINR(result.monthly.netProfit);
    mobileProfitEl.className = `text-base font-semibold leading-tight ${profitColorClass(
      result.monthly.netProfit
    )}`;
  }
  setText('mobile-bar-order', formatINR(result.perShippedOrder.netProfit));
  setText('mobile-bar-margin', formatPercent(result.marginPct, 1));

  setText('out-margin', formatPercent(result.marginPct, 1));
  setText(
    'out-breakeven-price',
    result.breakEvenSellingPrice !== null ? formatINR(result.breakEvenSellingPrice) : '—'
  );
  setText(
    'out-breakeven-ad',
    result.breakEvenAdSpend !== null ? formatINR(result.breakEvenAdSpend) : '—'
  );

  // Loss warning banner (strictly < 0 only)
  const lossBanner = el('loss-warning-banner');
  const lossDetail = el('loss-warning-detail');
  if (lossBanner) {
    lossBanner.className = result.isLoss
      ? 'block rounded-[6px] border border-[#B3261E] bg-[#FDF3F2] px-4 py-3 text-sm text-[#B3261E] dark:border-[#F87171]/60 dark:bg-[#2A1417] dark:text-[#F87171]'
      : 'hidden';
  }
  if (lossDetail && result.isLoss) {
    if (result.breakEvenSellingPrice !== null) {
      lossDetail.textContent = `Minimum selling price to break even is ${formatINR(
        result.breakEvenSellingPrice
      )} (or reduce ad spend / return rate).`;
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

  renderSettlement(result);
  renderComparisonBox(result.sanitizedInputs);
  renderCsvSummary(result.sanitizedInputs);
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

  document.querySelectorAll<HTMLButtonElement>('.settlement-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.settlementMode as SettlementMode | undefined;
      if (mode === 'order' || mode === 'monthly') {
        currentSettlementMode = mode;
        updateSettlementModeButtons();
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
      'ov-own-upkeep',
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
    anchor.download = 'netprofit-12-month-projection.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  });

  render();
}

init();
