import { describe, expect, it } from 'vitest';
import { PLANT_INFO, PLANT_ORDER } from '../src/shared/rules';

describe('plant identity', () => {
  it('lists six plants with unique names, colours and blurbs, and no em dashes', () => {
    expect(PLANT_ORDER).toHaveLength(6);
    expect(PLANT_ORDER).toEqual(['sprout', 'fern', 'bloom', 'vine', 'cactus', 'lily']);
    const names = PLANT_ORDER.map((id) => PLANT_INFO[id].name);
    const colors = PLANT_ORDER.map((id) => PLANT_INFO[id].color);
    const blurbs = PLANT_ORDER.map((id) => PLANT_INFO[id].blurb);
    expect(new Set(names).size).toBe(6);
    expect(new Set(colors).size).toBe(6);
    expect(new Set(blurbs).size).toBe(6);
    expect(PLANT_INFO.sprout.color).toBe('#c4dc3c');
    expect(PLANT_INFO.fern.color).toBe('#1c7a62');
    for (const text of [...names, ...colors, ...blurbs]) {
      expect(text).not.toMatch(/\u2014/);
      expect(text.length).toBeGreaterThan(2);
    }
  });
});
