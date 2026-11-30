import { describe, expect, it } from 'vitest';
import fixture from './fixtures/openmeteo-sydney.json';
import { describe as wx, hourAt, parseForecast, windFrom } from './weather.js';

describe('weather', () => {
  it('names WMO codes and picks the map effect', () => {
    expect(wx(0, 1)).toMatchObject({ label: 'Clear sky', fx: 'clear' });
    expect(wx(0, 0).icon).toBe('🌙');
    expect(wx(63).fx).toBe('rain');
    expect(wx(75).fx).toBe('snow');
    expect(wx(45).fx).toBe('fog');
    expect(wx(95).fx).toBe('storm');
  });
  it('parses a real Open-Meteo answer for Sydney', () => {
    const r = parseForecast(fixture);
    expect(r.tz).toBe('Australia/Sydney');
    expect(typeof r.now.temp).toBe('number');
    expect(r.now.label).toBeTruthy();
    expect(r.next24.length).toBe(24);
    expect(r.next24[0].time.slice(0, 13)).toBe(r.now.time.slice(0, 13));
    expect(r.today.sunrise).toMatch(/^\d\d:\d\d$/);
    const noon = hourAt(r, 12 * 60 + 30);
    expect(noon.hour).toBe(12);
    expect(noon.date).toBe(r.now.time.slice(0, 10));
  });
  it('wind direction words', () => {
    expect(windFrom(0)).toBe('N');
    expect(windFrom(225)).toBe('SW');
  });
});
