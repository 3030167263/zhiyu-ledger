
export function todayString() {
  return toDateString(new Date());
}

export function currentMonthString() {
  return todayString().slice(0, 7);
}

export function currentYearString() {
  return todayString().slice(0, 4);
}

export function toDateString(date: Date) {
  const year = String(date.getFullYear()).padStart(4,'0');
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function calendarDate(year:number,monthIndex:number,day:number) {
  const date=new Date(2000,0,1);
  date.setFullYear(year,monthIndex,day);
  return date;
}

export function parseDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return calendarDate(year, month - 1, day);
}

export function getWeekRange(anchor = new Date()) {
  const date = new Date(anchor);
  const day = date.getDay() || 7;
  const start = new Date(date);
  start.setDate(date.getDate() - day + 1);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start: toDateString(start), end: toDateString(end) };
}

export function getMonthRange(month = currentMonthString()) {
  const [year, monthIndex] = month.split('-').map(Number);
  const start = calendarDate(year, monthIndex - 1, 1);
  const end = calendarDate(year, monthIndex, 0);
  return { start: toDateString(start), end: toDateString(end) };
}

export function shiftWeek(dateString: string, offset: number) {
  const date = parseDate(dateString);
  date.setDate(date.getDate() + offset * 7);
  return toDateString(date);
}

export function shiftMonth(month: string, offset: number) {
  const [year, monthIndex] = month.split('-').map(Number);
  const date = calendarDate(year, monthIndex - 1 + offset, 1);
  return toDateString(date).slice(0, 7);
}

export function shiftYear(year: string, offset: number) {
  return String(Number(year)+offset).padStart(4,'0');
}

export function shiftDate(dateString: string, offset: number) {
  const date = parseDate(dateString);
  date.setDate(date.getDate() + offset);
  return toDateString(date);
}

export function getYearRange(year = currentYearString()) {
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
  };
}

export function eachDay(start: string, end: string) {
  const days: string[] = [];
  const cursor = parseDate(start);
  const last = parseDate(end);
  while (cursor.getTime() <= last.getTime()) {
    days.push(toDateString(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export function weekdayLabel(value: string) {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][parseDate(value).getDay()];
}
