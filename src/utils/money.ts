export function yuanToCents(value: string | number) {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.round(numeric * 100);
}

export function centsToYuan(value: number) {
  return value / 100;
}

export function formatMoney(value: number, options: { signed?: boolean } = {}) {
  const prefix = value < 0 ? '-' : options.signed && value > 0 ? '+' : '';
  return `${prefix}¥${Math.abs(value / 100).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatInputMoney(value: number) {
  return (value / 100).toFixed(2);
}
