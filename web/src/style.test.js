// Every layer this app defines must pass the MapLibre Style Spec (the official validator), so a typo in a
// paint expression is caught here rather than as a blank map in someone's browser.
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it, vi } from 'vitest';

vi.mock('maplibre-gl', () => ({ setWorkerUrl: () => {}, Map: class {}, AttributionControl: class {}, NavigationControl: class {} }));
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?url', () => ({ default: '' }));

const { addLayers, addTransit, baseStyle, mtkStyleUrl } = await import('./map.js');

// a stand-in map that records what the app adds
function recorder(style) {
  const s = structuredClone(style);
  return {
    style: s,
    addSource: (id, src) => { s.sources[id] = src; },
    addLayer: (l, before) => {
      const i = before ? s.layers.findIndex((x) => x.id === before) : -1;
      if (i >= 0) s.layers.splice(i, 0, l); else s.layers.push(l);
    },
    getLayer: (id) => s.layers.find((l) => l.id === id),
    getSource: (id) => s.sources[id],
    setPaintProperty: () => {},
    setLayoutProperty: () => {},
  };
}
const empty = { type: 'FeatureCollection', features: [] };

describe('map style', () => {
  it('the base style is valid MapLibre style JSON', () => {
    expect(validateStyleMin(baseStyle()).map((e) => e.message)).toEqual([]);
  });

  it('every overlay (suburbs, buildings, places, lines, trains) is valid too', () => {
    const m = recorder(baseStyle());
    addLayers(m, { areas: empty, shapes: empty, pts: empty, pois: empty });
    addTransit(m, empty);
    const errors = validateStyleMin(m.style).map((e) => e.message);
    expect(errors).toEqual([]);
    expect(m.style.layers.some((l) => l.id === 'transit-line')).toBe(true);
  });

  it('Maptoolkit styles load from Maptoolkit: the 3D variant, or a label language', () => {
    expect(mtkStyleUrl('cycling')).toBe('https://styles.maptoolkit.org/cycling-3d.json');
    expect(mtkStyleUrl('winter', 'de')).toBe('https://styles.maptoolkit.org/winter-de.json');
    expect(mtkStyleUrl('nope')).toBe('https://styles.maptoolkit.org/summer-3d.json');
  });
});
