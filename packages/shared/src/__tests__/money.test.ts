import { describe, expect, it } from 'vitest';
import {
  addMinorUnits,
  formatMinorUnitsToDecimal,
  parseDecimalToMinorUnits,
  ratioBpsOfMinorUnits,
  serializeMoney,
  subtractMinorUnits,
} from '../money/currency.js';

describe('money minor-unit arithmetic and decimal-string serialization', () => {
  it('avoids floating-point drift on 0.10 + 0.20 = 0.30', () => {
    const a = parseDecimalToMinorUnits('0.10', 'INR');
    const b = parseDecimalToMinorUnits('0.20', 'INR');
    const sum = addMinorUnits(a, b);
    expect(sum).toBe(30n);
    expect(formatMinorUnitsToDecimal(sum, 'INR')).toBe('0.30');
  });

  it('supports zero-decimal JPY and three-decimal KWD', () => {
    expect(parseDecimalToMinorUnits('1500', 'JPY')).toBe(1500n);
    expect(formatMinorUnitsToDecimal(1500n, 'JPY')).toBe('1500');
    expect(() => parseDecimalToMinorUnits('15.5', 'JPY')).toThrow();

    expect(parseDecimalToMinorUnits('12.345', 'KWD')).toBe(12345n);
    expect(formatMinorUnitsToDecimal(12345n, 'KWD')).toBe('12.345');
    expect(formatMinorUnitsToDecimal(5n, 'KWD')).toBe('0.005');
  });

  it('handles values exceeding Number.MAX_SAFE_INTEGER cleanly', () => {
    const huge = parseDecimalToMinorUnits('999999999999999.99', 'USD');
    expect(huge).toBe(99999999999999999n);
    expect(serializeMoney(huge, 'USD')).toEqual({
      amountMinor: '99999999999999999',
      amountDecimal: '999999999999999.99',
      currency: 'USD',
    });
  });

  it('subtracts and calculates integer basis points safely', () => {
    const target = parseDecimalToMinorUnits('10000.00', 'INR');
    const saved = parseDecimalToMinorUnits('7500.00', 'INR');
    expect(formatMinorUnitsToDecimal(subtractMinorUnits(target, saved), 'INR')).toBe('2500.00');
    expect(ratioBpsOfMinorUnits(saved, target)).toBe(7500);
  });

  it('rejects malformed decimals and excess decimal places', () => {
    expect(() => parseDecimalToMinorUnits('12.345', 'INR')).toThrow();
    expect(() => parseDecimalToMinorUnits('abc', 'USD')).toThrow();
    expect(() => parseDecimalToMinorUnits('', 'INR')).toThrow();
  });
});
