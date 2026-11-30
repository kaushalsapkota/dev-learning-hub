import { describe, expect, it } from 'vitest';
import { NEEDS, WALK_M, classify, overpassQuery, summarise } from './explore.js';

const el = (id, lat, lon, tags) => ({ type: 'node', id, lat, lon, tags });
// a point in Thamel, Kathmandu; ~0.001 degree of latitude is ~111 m
const LAT = 27.7154, LNG = 85.3123;

describe('explore anywhere', () => {
  it('builds one Overpass query around the point', () => {
    const q = overpassQuery(LAT, LNG);
    expect(q).toContain(`around:${WALK_M},27.715400,85.312300`);
    expect(q).toContain('out center tags');
  });

  it('classifies everyday places into needs', () => {
    expect(classify({ shop: 'supermarket' }).need).toBe('food_shop');
    expect(classify({ highway: 'bus_stop' }).need).toBe('transit');
    expect(classify({ railway: 'tram_stop' }).kind).toBe('light_rail');
    expect(classify({ amenity: 'doctors' }).need).toBe('health');
    expect(classify({ leisure: 'playground' }).need).toBe('park');
    expect(classify({ amenity: 'atm' }).need).toBe('bank');
    expect(classify({ amenity: 'place_of_worship' }).need).toBeNull();
    expect(classify({ building: 'yes' })).toBeNull();
  });

  it('summarises nearest, counts within a 10-minute walk, and needs met', () => {
    const els = [
      el(1, LAT + 0.001, LNG, { shop: 'supermarket', name: 'Bhatbhateni' }),   // ~111 m
      el(2, LAT + 0.002, LNG, { amenity: 'cafe', name: 'Himalayan Java' }),    // ~222 m
      el(3, LAT + 0.003, LNG, { amenity: 'restaurant' }),                       // ~333 m
      el(4, LAT + 0.02, LNG, { amenity: 'hospital', name: 'Far Hospital' }),    // ~2.2 km: nearest, but outside the walk
      el(5, LAT + 0.0005, LNG, { highway: 'bus_stop' }),                         // ~55 m
      el(5, LAT + 0.0005, LNG, { highway: 'bus_stop' }),                         // duplicate ignored
    ];
    const r = summarise(els, LNG, LAT);
    const need = (k) => r.needs.find((n) => n.k === k);
    expect(need('food_shop').nearest.name).toBe('Bhatbhateni');
    expect(need('food_shop').nearest.m).toBeGreaterThan(100);
    expect(need('food_shop').nearest.m).toBeLessThan(120);
    expect(need('food').within).toBe(2);
    expect(need('health').nearest.name).toBe('Far Hospital');
    expect(need('health').within).toBe(0);
    expect(r.met).toBe(3); // shop, food, transit
    expect(r.of).toBe(NEEDS.length);
    expect(r.places[0].kind).toBe('bus_stop');
    expect(r.total).toBe(4);
  });
});
