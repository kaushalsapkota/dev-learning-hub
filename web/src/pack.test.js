import { describe, expect, it } from 'vitest';
import { gapM, groupNamed, nameNearest, unpackData } from './pack.js';

describe('packed city data', () => {
  const packed = () => ({
    pack: 1, near_kinds: ['train', 'park', 'school'], home_kinds: ['Apartment building', 'Housing area'],
    homes: [{ id: 'hw123', kind: 0, lng: 151.2, lat: -33.86, nd: [680, -1, 300] }, { id: 'hn7', kind: 1, osm: 'node/7', lng: 0, lat: 0, nd: [] }],
  });

  it('restores kind, OSM link and distances', () => {
    const d = unpackData(packed());
    expect(d.homes[0].kind).toBe('Apartment building');
    expect(d.homes[0].osm).toBe('way/123');
    expect(d.homes[0].near).toEqual({ train: { m: 680 }, school: { m: 300 } });
    expect(d.homes[1].near).toEqual({});
    expect(JSON.parse(JSON.stringify(d.homes[0])).near.train.m).toBe(680);
  });

  it('leaves unpacked data alone', () => {
    const d = { homes: [{ id: 'x', near: { train: { m: 5 } } }] };
    expect(unpackData(d)).toBe(d);
  });

  it('names the nearest place only when it sits at the kept distance', () => {
    const h = unpackData(packed()).homes[0];
    const station = { k: 'train', name: 'Wynyard', lat: -33.86, lng: 151.2 + 680 / (111320 * Math.cos((33.86 * Math.PI) / 180)) };
    const school = { k: 'school', name: 'Far School', lat: -33.86, lng: 151.25 }; // ~4.6 km, not the 300 m one
    expect(Math.round(gapM(station, h))).toBe(680);
    nameNearest(h, groupNamed([station, school]));
    expect(h.near.train.name).toBe('Wynyard');
    expect(h.near.school.name).toBeUndefined();
  });
});
