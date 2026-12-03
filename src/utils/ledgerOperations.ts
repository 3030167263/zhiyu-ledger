// Serialize writes and an entire recovery-point/restore workflow. No schema changes.
let tail: Promise<unknown> = Promise.resolve();
export function runLedgerOperation<T>(action: () => Promise<T>): Promise<T> {
  const run=()=>globalThis.navigator?.locks
    ? navigator.locks.request('zhiyu-ledger-write',action)
    : action();
  const result=tail.then(run,run);
  tail=result.catch(()=>undefined);
  return result;
}
