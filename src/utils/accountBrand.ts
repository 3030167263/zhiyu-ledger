import type { Account } from '../types';

export type AccountBrandKind = 'alipay' | 'wechat' | 'banknote' | 'card' | 'wallet';

export interface AccountBrand {
  kind: AccountBrandKind;
  icon: AccountBrandKind;
  label: string;
}

export function getAccountBrand(account: Pick<Account, 'name' | 'icon'>): AccountBrand {
  if (account.name === '支付宝' || account.icon === 'alipay') {
    return { kind: 'alipay', icon: 'alipay', label: account.name };
  }
  if (account.name === '微信' || account.icon === 'wechat') {
    return { kind: 'wechat', icon: 'wechat', label: account.name };
  }
  if (account.icon === 'banknote' || account.icon === '💵') return { kind: 'banknote', icon: 'banknote', label: account.name };
  if (account.icon === 'card' || account.icon === '💳') return { kind: 'card', icon: 'card', label: account.name };
  return { kind: 'wallet', icon: 'wallet', label: account.name };
}

export function accountDisplayText(account: Pick<Account, 'name' | 'icon'>) {
  return account.name;
}
