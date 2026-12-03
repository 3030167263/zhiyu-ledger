/** Calendar amounts are rounded display labels; full precision remains in details. */
export function formatCalendarAmount(cents: number) {
  const yuan = Math.abs(cents) / 100;
  const sign = cents > 0 ? '+' : cents < 0 ? '-' : '';
  if (yuan < 1000) return `${sign}¥${Math.min(999, Math.round(yuan))}`;
  const units: Array<[number, string]> = [[1e12, '万亿'], [1e8, '亿'], [1e6, 'M'], [1000, 'K']];
  const [scale, unit] = units.find(([scale]) => yuan >= scale || (scale === 1e6 && Math.round(yuan / 1000) >= 1000))!;
  const value = yuan / scale;
  return `${sign}¥${Number(value.toFixed(value < 10 ? 1 : 0))}${unit}`;
}
