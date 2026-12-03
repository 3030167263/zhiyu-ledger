// Independent reminder preference; never reads or writes the ledger or backup.
export const REMINDER_KEY = 'xiaozhangben.daily-reminder';
export const REMINDER_ID = 161001;
export type DailyReminder = { enabled: boolean; time: string };
export const defaultReminder = (): DailyReminder => ({ enabled: false, time: '20:00' });
export function validateReminder(value: DailyReminder): DailyReminder {
  if (typeof value.enabled !== 'boolean' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.time))
    throw new Error('请选择有效的提醒时间');
  return { enabled: value.enabled, time: value.time };
}
export interface ReminderPort {
  read(): DailyReminder;
  write(value: DailyReminder): void;
  permission(request: boolean): Promise<boolean>;
  schedule(time: string): Promise<void>;
  cancel(): Promise<void>;
}
export function createReminderController(port: ReminderPort) {
  // Serialize resume reconciliation and user saves so an old time cannot win.
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(operation: () => Promise<T>): Promise<T> {
    const result = queue.then(operation);
    queue = result.catch(() => undefined);
    return result;
  }
  return {
    save(value: DailyReminder) {
      return serial(async () => {
        const next = validateReminder(value), previous = port.read();
        if (next.enabled && !await port.permission(true))
          throw new Error('未获得通知权限。请在手机系统设置 → 知余 → 通知中允许，再保存提醒。');
        try {
          if (next.enabled) await port.schedule(next.time);
          else await port.cancel();
          port.write(next);
        } catch (cause) {
          // A failed scheduling call can already have replaced the old alarm.
          try {
            if (previous.enabled && await port.permission(false)) await port.schedule(previous.time);
            else await port.cancel();
          } catch {
            throw new Error('提醒保存失败，原提醒也未能恢复。请检查系统通知设置并重新保存。');
          }
          throw cause;
        }
        return next;
      });
    },
    reconcile() {
      return serial(async () => {
        const preference = port.read();
        // Never prompts, creates preferences or schedules anything on first run.
        if (!preference.enabled) return;
        if (await port.permission(false)) await port.schedule(preference.time);
      });
    }
  };
}
