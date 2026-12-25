import test from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, fromLocalField, instant, offset, validZone, when } from '../src/lib/time.ts';
import { choices, freeTimes, openTimes, choiceName } from '../src/lib/slots.ts';
import { full } from './helpers.ts';
import { settings } from '../src/settings.ts';

const iso = (t: number | null) => (t === null ? null : new Date(t).toISOString());
const booking = { windowDays: 3, noticeHours: 12, stepMinutes: 30, gapMinutes: 0 };

test('wall-clock time to an instant, in half-hour and moving zones', () => {
  assert.equal(iso(instant('Asia/Kolkata', 2026, 12, 23, 9, 0)), '2026-12-23T03:30:00.000Z');
  assert.equal(iso(instant('Europe/Lisbon', 2027, 7, 1, 9, 0)), '2027-07-01T08:00:00.000Z');
  assert.equal(iso(instant('Europe/Madrid', 2027, 1, 10, 9, 0)), '2027-01-10T08:00:00.000Z');
  assert.equal(offset('Asia/Kolkata', 0), 5.5 * 36e5);
});

test('clock changes: a skipped time does not exist, a repeated one is the first', () => {
  assert.equal(instant('Europe/Madrid', 2027, 3, 28, 2, 30), null);
  assert.equal(iso(instant('Europe/Madrid', 2027, 3, 28, 3, 0)), '2027-03-28T01:00:00.000Z');
  assert.equal(iso(instant('Europe/Madrid', 2026, 10, 25, 2, 30)), '2026-10-25T00:30:00.000Z');
});

test('dates and field values are checked', () => {
  assert.equal(dayKey('Asia/Kolkata', Date.parse('2026-12-23T19:00:00Z')), '2026-12-24');
  assert.equal(iso(fromLocalField('Asia/Kolkata', '2026-12-24T10:00')), '2026-12-24T04:30:00.000Z');
  for (const bad of ['', '2026-13-01T10:00', '2026-02-30T10:00', '2026-12-24T25:00', 'null']) assert.equal(fromLocalField('UTC', bad), null);
  assert.ok(validZone('Europe/Athens') && !validZone('Nowhere/Else'));
  assert.equal(when(Date.parse('2026-12-24T04:30:00Z'), 'Asia/Kolkata'), 'Thursday 24 December, 10:00');
});

test('open times keep Kris’s hours, the notice and the length of the session', () => {
  const now = Date.parse('2026-12-21T06:00:00Z'); // a Monday
  const o = { hours: full.hours, timezone: 'Europe/Lisbon', booking };
  const t = openTimes(o, 60, now).map(iso);
  assert.equal(t[0], '2026-12-22T08:00:00.000Z'); // Monday is inside the 12 hours
  assert.equal(t.filter((x) => x!.startsWith('2026-12-22')).at(-1), '2026-12-22T11:00:00.000Z');
  assert.equal(t.length, 14);
  assert.equal(openTimes(o, 90, now).filter((x) => x < Date.parse('2026-12-23')).length, 6);
  assert.deepEqual(openTimes({ ...o, hours: null }, 60, now), []);
  assert.deepEqual(openTimes(o, null, now), []);
});

test('hours stay at the same clock time across a clock change', () => {
  const o = { hours: full.hours, timezone: 'Europe/Madrid', booking: { ...booking, windowDays: 5 } };
  const t = openTimes(o, 60, Date.parse('2027-03-25T12:00:00Z')).map(iso);
  assert.ok(t.includes('2027-03-26T07:00:00.000Z')); // 08:00, winter
  assert.ok(t.includes('2027-03-29T06:00:00.000Z')); // 08:00, summer
  // Sunday 28 March, 01:00 to 04:00: 02:00 and 02:30 don't exist
  assert.deepEqual(t.filter((x) => x!.startsWith('2027-03-28')), ['2027-03-28T00:00:00.000Z', '2027-03-28T00:30:00.000Z', '2027-03-28T01:00:00.000Z']);
});

test('taken times go, group classes share, the gap is kept around bookings only', () => {
  const [priv, group] = choices(full.services);
  const H = 36e5, t = [8, 8.5, 9, 9.5, 10, 10.5, 11].map((h) => h * H);
  const booked = { start: 9 * H, end: 10 * H, offer: 'yoga-private', format: 'online' };
  assert.deepEqual(freeTimes(t, priv, [booked], 0), [8, 10, 10.5, 11].map((h) => h * H));
  assert.deepEqual(freeTimes(t, priv, [booked], 30), [10.5, 11].map((h) => h * H));
  assert.deepEqual(freeTimes(t, priv, [{ ...booked, offer: null, format: null }], 30), [8, 10, 10.5, 11].map((h) => h * H));
  const g = { start: 9 * H, end: 10 * H, offer: 'yoga-group', format: 'online' };
  assert.deepEqual(freeTimes(t, group, [g], 0), [8, 9, 10, 10.5, 11].map((h) => h * H));
  assert.deepEqual(freeTimes(t, group, [g, g], 0), [8, 10, 10.5, 11].map((h) => h * H));
});

test('without confirmed offers the service itself can be booked', () => {
  const c = choices(settings.services);
  assert.deepEqual(c.map((x) => [x.id, x.minutes, x.price]), [['yoga', null, null], ['massage', null, null]]);
  assert.equal(choiceName(c[0]), 'Yoga');
  assert.equal(choiceName(choices(full.services)[0]), 'Yoga, private class');
});
