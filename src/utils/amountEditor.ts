export function editAmount(value: string, key: string): string {
  if (key === 'clear') return '';
  if (key === 'backspace') return value.slice(0, -1);
  if (key === '.') return value.includes('.') ? value : (value || '0') + '.';
  if (!/^\d$/.test(key) || value.length >= 12) return value;
  return value + key;
}

export function validateAmount(value: string): { cents?: number; error?: string } {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return { error: '请输入大于零的金额，最多两位小数。' };
  const [whole, fraction = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents <= 0) return { error: '金额必须大于零且在有效范围内。' };
  return { cents };
}
