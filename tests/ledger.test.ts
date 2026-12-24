import { describe, expect, it } from 'vitest';
import { Ledger } from '../src/core/ledger';

describe('Ledger', () => {
  it('加減後的餘額正確', () => {
    const l = new Ledger();
    l.add('ammo', 'coin', 20);
    expect(l.spend('ammo', 'shot', 1)).toBe(true);
    expect(l.ammo).toBe(19);
  });

  it('餘額不足時拒絕，數字不變也不會變負', () => {
    const l = new Ledger();
    expect(l.spend('coins', 'insert', 1)).toBe(false);
    expect(l.coins).toBe(0);
    expect(l.bySource('coins')).toEqual({});
  });

  it('總數等於各來源加總', () => {
    const l = new Ledger();
    l.add('tickets', 'office', 1);
    l.add('tickets', 'gas', 4);
    l.add('tickets', 'gas', 4);
    expect(l.bySource('tickets')).toEqual({ office: 1, gas: 8 });
    expect(l.tickets).toBe(9);
  });
});
