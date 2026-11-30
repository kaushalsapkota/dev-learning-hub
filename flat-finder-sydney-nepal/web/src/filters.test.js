import { describe, expect, it } from 'vitest';
import { DEFAULT_CRITERIA, evaluate, listingLinks, money, parseMoney, priceState, rentFor, saleFor, search, toCSV, walkMins } from './filters.js';

const parra = {
  id: 'a1', name: 'Parramatta', postcode: '2150', lat: -33.81, lng: 151.0, homes: 2,
  rent: { unit: { '2': { median: 700, q1: 595, q3: 800, new_bonds: 429 }, '3': { median: null } }, house: { '3': { median: 850 } } },
  sales: { unit: { median: 620000 }, house: { median: 1350000 } },
  near: { train: { m: 400, name: 'Parramatta' }, park: { m: 200 } },
};
const blacktown = { id: 'a2', name: 'Blacktown', postcode: '2148', homes: 0, rent: { unit: { '2': { median: 560 } } }, near: { train: { m: 2400 } } };
const ward = { id: 'a3', name: 'Kathmandu-10', places: ['Baneshwor', 'New Baneshwor'], muni: 'Kathmandu', homes: 1, near: { bus_stop: { m: 150 } } };
const data = {
  areas: [parra, blacktown, ward],
  homes: [
    { id: 'h1', name: 'Altitude Tower', area: 'a1', levels: 30, near: { train: { m: 300 } } },
    { id: 'h2', area: 'a1', levels: 4, near: { train: { m: 1500 } } },
    { id: 'h3', name: 'Civil Homes', area: 'a3', near: { bus_stop: { m: 100 } } },
  ],
};
const c = (o) => ({ ...structuredClone(DEFAULT_CRITERIA), ...o });

describe('prices', () => {
  it('reads the published median for type and bedrooms', () => {
    expect(rentFor(parra, '2', 'unit').median).toBe(700);
    expect(rentFor(parra, '3', 'unit')).toBeNull(); // suppressed cell stays missing
    expect(rentFor(ward, '2', 'unit')).toBeNull();
    expect(saleFor(parra, 'unit').median).toBe(620000);
    expect(saleFor(parra, 'townhouse').median).toBe(1350000);
  });
  it('budget passes, fails, or is unknown without a figure', () => {
    expect(priceState(parra, c({ maxRent: 750 }))).toBe('yes');
    expect(priceState(parra, c({ maxRent: 650 }))).toBe('no');
    expect(priceState(ward, c({ maxRent: 650 }))).toBe('unknown');
    expect(priceState(ward, c({}))).toBe('yes');
    expect(priceState(ward, c({ rentKnownOnly: true }))).toBe('unknown');
  });
});

describe('evaluate', () => {
  it('an area matches when a building inside passes the distance filter', () => {
    const { areaStates, homeStates } = evaluate(data, c({ near: { train: 800 } }));
    expect(areaStates.get('a1')).toBe('yes');
    expect(areaStates.get('a2')).toBe('no');
    expect(homeStates.get('h1')).toBe('yes');
    expect(homeStates.get('h2')).toBe('no');
  });
  it('a building fails when its area is over budget', () => {
    const { homeStates } = evaluate(data, c({ maxRent: 600 }));
    expect(homeStates.get('h1')).toBe('no');
  });
  it('floors and named-only filters', () => {
    const { homeStates, areaStates } = evaluate(data, c({ minLevels: 10 }));
    expect(homeStates.get('h1')).toBe('yes');
    expect(homeStates.get('h2')).toBe('no');
    expect(areaStates.get('a2')).toBe('no');
  });
});

describe('helpers', () => {
  it('formats money per country', () => {
    expect(money(700, 'AUD')).toBe('$700');
    expect(money(1350000, 'AUD')).toBe('$1.35m');
    expect(money(35000, 'NPR')).toBe('Rs 35,000');
    expect(money(25000000, 'NPR')).toBe('Rs 2.50 crore');
  });
  it('parses budgets', () => {
    expect(parseMoney('$650/w')).toBe(650);
    expect(parseMoney('1.2m')).toBe(1200000);
    expect(parseMoney('35k')).toBe(35000);
    expect(parseMoney('2 crore')).toBe(20000000);
  });
  it('walk minutes at 80 m/min', () => { expect(walkMins(400)).toBe(5); });
  it('searches tole names inside wards', () => {
    expect(search(data, 'baneshwor')[0].id).toBe('a3');
    expect(search(data, '2150')[0].id).toBe('a1');
    expect(search(data, 'civil')[0].id).toBe('h3');
  });
  it('builds listing links', () => {
    expect(listingLinks(parra, { country: 'Australia' })[0].url).toBe('https://www.domain.com.au/rent/parramatta-nsw-2150/');
    expect(listingLinks({ name: 'St Kilda', postcode: '3182' }, { country: 'Australia', state: 'VIC' })[0].url).toBe('https://www.domain.com.au/rent/st-kilda-vic-3182/');
    expect(listingLinks(ward, { country: 'Nepal' })[0].url).toContain('Baneshwor');
  });
  it('escapes CSV', () => { expect(toCSV([['a,b', 'c"d', null]])).toBe('"a,b","c""d",'); });
});
