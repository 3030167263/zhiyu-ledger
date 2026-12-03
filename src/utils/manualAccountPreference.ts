import type { Account } from '../types';

const MANUAL_DEFAULT_ACCOUNT_KEY = 'xiaozhangben.manual-default-account-id';

export function resolveManualDefaultAccountId(accounts: Account[], storedAccountId?: string | null) {
  if(storedAccountId!=null) return accounts.some(a=>!a.archived && a.id===storedAccountId) ? storedAccountId : '';
  return accounts.find(a=>!a.archived)?.id ?? '';
}

export function getManualDefaultAccountId(accounts: Account[]) {
  try {
    return resolveManualDefaultAccountId(accounts, window.localStorage.getItem(MANUAL_DEFAULT_ACCOUNT_KEY));
  } catch {
    return resolveManualDefaultAccountId(accounts);
  }
}

export function setManualDefaultAccountId(accountId: string) {
  try {
    window.localStorage.setItem(MANUAL_DEFAULT_ACCOUNT_KEY, accountId);
  } catch {
    // Storage may be unavailable in a restricted web view; the form still falls back safely.
  }
}
