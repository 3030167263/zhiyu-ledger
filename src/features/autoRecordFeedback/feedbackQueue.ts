/** UI presentation queue only. Financial idempotency belongs to the repository. */
export interface CommittedRecordEvent {
  kind: 'transaction-committed';
  origin: 'auto-recognition';
  eventId: string;
  recordId: string;
  committedAt: number;
}
export interface PillItem extends CommittedRecordEvent { count: number }
export interface PillSnapshot {
  active: PillItem | null;
  phase: 'entering' | 'visible' | 'exiting';
  waiting: number;
  paused: boolean;
}
export interface FeedbackClock {
  now(): number;
  set(callback: () => void, delay: number): unknown;
  clear(handle: unknown): void;
}
const browserClock: FeedbackClock = {
  now: () => performance.now(),
  set: (callback, delay) => setTimeout(callback, delay),
  clear: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
};
export class RecordFeedbackQueue {
  private clock: FeedbackClock;
  private pending: PillItem[] = [];
  private seen = new Set<string>();
  private listeners = new Set<() => void>();
  private timers: unknown[] = [];
  private reasons = new Set<string>();
  private mounted = false;
  private foreground = true;
  private elapsed = 0;
  private started = 0;
  private snapshot: PillSnapshot = { active: null, phase: 'entering', waiting: 0, paused: false };
  constructor(clock: FeedbackClock = browserClock) { this.clock = clock; }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private publish(active = this.snapshot.active, phase = this.snapshot.phase) {
    this.snapshot = { active, phase, waiting: this.pending.length, paused: this.reasons.size > 0 };
    this.listeners.forEach(listener => listener());
  }
  private clearTimers() { this.timers.forEach(handle => this.clock.clear(handle)); this.timers = []; }
  private remember(key: string) {
    this.seen.add(key);
    while (this.seen.size > 1024) this.seen.delete(this.seen.values().next().value!);
  }
  enqueue(event: CommittedRecordEvent): boolean {
    if (event.kind !== 'transaction-committed' || event.origin !== 'auto-recognition' || !event.eventId?.trim() || !event.recordId?.trim() || !Number.isFinite(event.committedAt)) return false;
    if (this.seen.has(`e:${event.eventId}`) || this.seen.has(`r:${event.recordId}`)) return false;
    this.remember(`e:${event.eventId}`); this.remember(`r:${event.recordId}`);
    // Hidden/background receipts are not replayed as foreground success on resume.
    if (!this.foreground) return false;
    const item = { ...event, count: 1 };
    if (this.pending.length < 5) {
      this.pending.push(item);
      this.pending.sort((a, b) => a.committedAt - b.committedAt);
    } else {
      // Bounded overflow: aggregate only actual commits; deep link to latest commit.
      const last = this.pending[this.pending.length - 1];
      const latest = event.committedAt >= last.committedAt ? event : last;
      this.pending[this.pending.length - 1] = { ...latest, count: last.count + 1 };
    }
    this.publish(); this.advance(); return true;
  }
  attach() { this.mounted = true; this.advance(); }
  detach() {
    this.mounted = false; this.clearTimers(); this.pending = []; this.reasons.clear();
    this.elapsed = 0; this.publish(null, 'entering');
  }
  setForeground(value: boolean) {
    this.foreground = value;
    if (!value) { this.clearTimers(); this.pending = []; this.elapsed = 0; this.publish(null, 'entering'); }
    else this.advance();
  }
  setPaused(reason: string, paused: boolean) {
    if (this.reasons.has(reason) === paused) return;
    const wasPaused = this.reasons.size > 0;
    if (paused) this.reasons.add(reason); else this.reasons.delete(reason);
    if (!wasPaused && this.reasons.size && this.snapshot.active) {
      this.elapsed += this.clock.now() - this.started; this.clearTimers();
    } else if (wasPaused && !this.reasons.size) {
      if (this.snapshot.active) this.schedule(); else this.advance();
    }
    this.publish();
  }
  private advance() {
    if (!this.mounted || !this.foreground || this.reasons.size || this.snapshot.active || !this.pending.length) return;
    const next = this.pending.shift()!; this.elapsed = 0; this.publish(next, 'entering'); this.schedule();
  }
  private schedule() {
    this.clearTimers(); this.started = this.clock.now();
    for (const [at, phase] of [[600, 'visible'], [2800, 'exiting']] as const) {
      if (at > this.elapsed) this.timers.push(this.clock.set(() => this.publish(this.snapshot.active, phase), at - this.elapsed));
    }
    this.timers.push(this.clock.set(() => { this.clearTimers(); this.elapsed = 0; this.publish(null, 'entering'); this.advance(); }, Math.max(0, 3100 - this.elapsed)));
  }
  takeActive(): PillItem | null {
    const item = this.snapshot.active;
    if (!item) return null;
    this.clearTimers(); this.elapsed = 0; this.publish(null, 'entering');
    return item;
  }
  dismiss() { this.takeActive(); this.advance(); }
}
