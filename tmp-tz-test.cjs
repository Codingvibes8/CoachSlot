const { fromZonedTime, formatInTimeZone } = require('date-fns-tz');
const tz = 'America/New_York';
const cases = [
  ['normal', '2026-06-10T09:00:00'],
  ['winter', '2026-01-14T09:00:00'],
  ['spring-forward 03:00', '2026-03-08T03:00:00'],
  ['spring gap 02:30', '2026-03-08T02:30:00'],
  ['fall 01:30', '2026-11-01T01:30:00'],
  ['midnight', '2026-12-14T00:00:00'],
  ['next midnight', '2026-12-15T00:00:00'],
];
for (const [label, s] of cases) {
  const d = fromZonedTime(s, tz);
  console.log(label.padEnd(22), d.toISOString(), '=>', formatInTimeZone(d, tz, 'yyyy-MM-dd HH:mm zzz'));
}
