// Presentation preference only; never part of a ledger migration or restore.
export const ONBOARDING_KEY = 'xiaozhangben.onboarding-v17';
export function needsOnboarding() {
  try { return localStorage.getItem(ONBOARDING_KEY) !== 'complete'; }
  catch { return true; }
}
export function completeOnboarding() {
  // Let the caller keep the guide open and explain a storage failure.
  localStorage.setItem(ONBOARDING_KEY, 'complete');
}
