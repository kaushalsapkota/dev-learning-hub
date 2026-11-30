import { describe, expect, it } from 'vitest';
import { localTimeToday, sunPosition, tzOffsetMinutes } from './sun.js';

describe('sun', () => {
  it('Sydney summer solstice noon: high in the north', () => {
    const s = sunPosition(new Date('2026-12-21T02:00:00Z'), -33.87, 151.21); // 13:00 AEDT = solar noon-ish
    expect(s.alt).toBeGreaterThan(77);
    expect(s.alt).toBeLessThan(81);
    expect(Math.min(s.az, 360 - s.az)).toBeLessThan(25); // close to due north
  });
  it('Sydney winter noon: low in the north', () => {
    const s = sunPosition(new Date('2026-06-21T02:00:00Z'), -33.87, 151.21);
    expect(s.alt).toBeGreaterThan(30);
    expect(s.alt).toBeLessThan(34);
  });
  it('Kathmandu: sunrise in the east-south-east, below the horizon at 6 pm in November', () => {
    const am = sunPosition(new Date('2026-11-30T01:00:00Z'), 27.7, 85.33); // 06:45 NPT
    expect(am.alt).toBeGreaterThan(-3);
    expect(am.alt).toBeLessThan(6);
    expect(am.az).toBeGreaterThan(105);
    expect(am.az).toBeLessThan(125);
    const pm = sunPosition(new Date('2026-11-30T12:15:00Z'), 27.7, 85.33); // 18:00 NPT
    expect(pm.alt).toBeLessThan(-5);
    expect(pm.az).toBeGreaterThan(230);
  });
  it('time zones, including Nepal +5:45 and Sydney daylight saving', () => {
    expect(tzOffsetMinutes('Asia/Kathmandu', new Date('2026-11-30T00:00:00Z'))).toBe(345);
    expect(tzOffsetMinutes('Australia/Sydney', new Date('2026-12-01T00:00:00Z'))).toBe(660);
    expect(tzOffsetMinutes('Australia/Sydney', new Date('2026-07-01T00:00:00Z'))).toBe(600);
    const t = localTimeToday('Asia/Kathmandu', 12 * 60, new Date('2026-11-30T03:00:00Z'));
    expect(t.toISOString()).toBe('2026-11-30T06:15:00.000Z');
  });
});
