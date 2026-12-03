import { Capacitor } from '@capacitor/core';
import { createReminderController, defaultReminder, REMINDER_ID, REMINDER_KEY, validateReminder, type DailyReminder } from '../utils/dailyReminder';

export const supportsReminder = () => Capacitor.getPlatform() === 'android';
// Capacitor's proxy synthesizes any property, including `then`; never return it
// directly from an async function, where Promise resolution would invoke it.
const plugin = async () => ({ notifications: (await import('@capacitor/local-notifications')).LocalNotifications });
export function readDailyReminder(): DailyReminder {
  const value = localStorage.getItem(REMINDER_KEY);
  return value === null ? defaultReminder() : validateReminder(JSON.parse(value));
}
async function permitted(request: boolean) {
  const { notifications } = await plugin();
  let status = await notifications.checkPermissions();
  if (request && status.display !== 'granted') status = await notifications.requestPermissions();
  if (status.display !== 'granted') return false;
  const { channels } = await notifications.listChannels();
  return !channels.some(channel => channel.id === 'bookkeeping-reminders' && channel.importance === 0);
}
const controller = createReminderController({
  read: readDailyReminder,
  write: value => localStorage.setItem(REMINDER_KEY, JSON.stringify(value)),
  permission: permitted,
  async schedule(time) {
    const { notifications } = await plugin();
    await notifications.createChannel({ id: 'bookkeeping-reminders', name: '每日记账提醒', description: '在你设置的时间提醒记账', importance: 3, vibration: false });
    const [hour, minute] = time.split(':').map(Number);
    await notifications.schedule({ notifications: [{
      id: REMINDER_ID, title: '知余 · 记账提醒', body: '今天的收支，花一分钟记下来吧。',
      channelId: 'bookkeeping-reminders', smallIcon: 'ic_stat_ledger', iconColor: '#7465D8',
      autoCancel: true, isExactNotification: false,
      schedule: { on: { hour, minute, second: 0 }, allowWhileIdle: true },
      extra: { destination: '/bills', reminder: 'daily' }
    }] });
    const { notifications: pending } = await notifications.getPending();
    if (!pending.some(item => item.id === REMINDER_ID && item.schedule?.on?.hour === hour && item.schedule?.on?.minute === minute))
      throw new Error('手机未能保存提醒，请重试');
  },
  async cancel() {
    const { notifications } = await plugin();
    await notifications.cancel({ notifications: [{ id: REMINDER_ID }] });
    if ((await notifications.getPending()).notifications.some(item => item.id === REMINDER_ID))
      throw new Error('提醒尚未取消，请重试');
  }
});
export async function saveDailyReminder(value: DailyReminder) {
  if (!supportsReminder()) throw new Error('记账提醒仅在安卓安装版中可用');
  return controller.save(value);
}
export async function reminderPermissionGranted() {
  return supportsReminder() && await permitted(false);
}
export async function reconcileDailyReminder() {
  if (supportsReminder()) await controller.reconcile();
}
export async function listenReminder(onTap: () => void) {
  if (!supportsReminder()) return;
  return (await plugin()).notifications.addListener('localNotificationActionPerformed', ({ notification }) => {
    if (notification.id === REMINDER_ID && notification.extra?.reminder === 'daily') onTap();
  });
}
