import { Banknote, CreditCard, Landmark, MessageCircleMore, WalletCards } from 'lucide-react';
import type { Account } from '../types';
import { getAccountBrand } from '../utils/accountBrand';

export const accountIconOptions = [
  { value: 'wallet', label: '钱包' },
  { value: 'banknote', label: '现金' },
  { value: 'card', label: '银行卡' },
  { value: 'alipay', label: '支付宝' },
  { value: 'wechat', label: '微信' },
] as const;

export function AccountBadge({ account }: { account: Account }) {
  const brand = getAccountBrand(account);
  const Icon = brand.icon === 'alipay' ? Landmark : brand.icon === 'wechat' ? MessageCircleMore : brand.icon === 'banknote' ? Banknote : brand.icon === 'card' ? CreditCard : WalletCards;

  return (
    <span className={'account-badge ' + brand.kind} aria-label={brand.label}>
      <Icon size={15} strokeWidth={2.1} aria-hidden="true" />
    </span>
  );
}
