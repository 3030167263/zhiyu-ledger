import { RecordFeedbackQueue } from './feedbackQueue';

export interface CommitReceipt {
  status: 'committed' | 'candidate' | 'failed' | 'existing';
  origin: 'auto-recognition' | 'manual' | 'import';
  newlyCreated: boolean;
  eventId: string;
  recordId: string;
  committedAt: number;
}
/** Production wiring boundary. Invoke only AFTER the formal repository transaction commits.
 * resolvePersistedRecord must read durable storage, not a candidate or UI optimistic state.
 * The payment runtime calls this after its durable, idempotent repository receipt.
 */
export function createCommitFeedback(dependencies: {
  queue: RecordFeedbackQueue;
  resolvePersistedRecord: (id: string) => Promise<{ id: string } | null>;
  isForeground: () => boolean;
}) {
  const delivered = new Set<string>();
  return async (receipt: CommitReceipt): Promise<'shown-or-queued' | 'ignored' | 'unavailable'> => {
    if (receipt.status !== 'committed' || receipt.origin !== 'auto-recognition' || !receipt.newlyCreated || !receipt.recordId?.trim() || !receipt.eventId?.trim() || !Number.isFinite(receipt.committedAt)) return 'ignored';
    const eventKey = 'e:' + receipt.eventId, recordKey = 'r:' + receipt.recordId;
    if (delivered.has(eventKey) || delivered.has(recordKey)) return 'ignored';
    try {
      const record = await dependencies.resolvePersistedRecord(receipt.recordId);
      if (record?.id !== receipt.recordId) return 'ignored';
      if (delivered.has(eventKey) || delivered.has(recordKey)) return 'ignored';
      delivered.add(eventKey); delivered.add(recordKey);
      while (delivered.size > 1024) delivered.delete(delivered.values().next().value!);
      // A future authorized system notification must be implemented separately.
      // Never fall back to an accessibility overlay for formal-record success.
      if (!dependencies.isForeground()) return 'unavailable';
      return dependencies.queue.enqueue({ kind: 'transaction-committed', origin: 'auto-recognition', eventId: receipt.eventId, recordId: receipt.recordId, committedAt: receipt.committedAt }) ? 'shown-or-queued' : 'ignored';
    } catch { return 'unavailable'; }
  };
}
