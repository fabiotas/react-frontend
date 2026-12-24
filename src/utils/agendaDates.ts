export function localDay() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export function displayDay(day: string) {
  return day.split('-').reverse().join('/');
}

export function calendarMonth(prefix: string, offset = 0) {
  const [year, month] = prefix.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1));
}

export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}
