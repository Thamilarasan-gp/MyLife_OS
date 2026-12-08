import { z } from 'zod';

/**
 * Supported ISO-4217 currencies and their minor-unit decimal precision.
 * All financial calculations MUST use BigInt minor units and never JS floats.
 */
export const CURRENCY_MINOR_UNITS = {
  INR: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  AUD: 2,
  CAD: 2,
  SGD: 2,
  AED: 2,
  JPY: 0,
  KWD: 3,
  BHD: 3,
} as const;

export type SupportedCurrency = keyof typeof CURRENCY_MINOR_UNITS;

export const supportedCurrencySchema = z.enum(
  Object.keys(CURRENCY_MINOR_UNITS) as [SupportedCurrency, ...SupportedCurrency[]],
);

export function getCurrencyMinorUnits(currency: SupportedCurrency): number {
  return CURRENCY_MINOR_UNITS[currency];
}

export interface SerializedMoney {
  amountMinor: string;
  amountDecimal: string;
  currency: SupportedCurrency;
}

const DECIMAL_PATTERN = /^(-)?(\d+)(?:\.(\d+))?$/;

/**
 * Parses a decimal string (e.g. "1250.50") into exact BigInt minor units.
 * Rejects floating-point rounding by operating strictly on decimal digits.
 */
export function parseDecimalToMinorUnits(
  decimalStr: string,
  currency: SupportedCurrency,
): bigint {
  const trimmed = decimalStr.trim();
  const match = DECIMAL_PATTERN.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid decimal monetary string: "${decimalStr}"`);
  }

  const isNegative = Boolean(match[1]);
  const wholePart = match[2] ?? '0';
  const fracPart = match[3] ?? '';
  const scale = getCurrencyMinorUnits(currency);

  if (fracPart.length > scale) {
    throw new Error(
      `Currency ${currency} supports at most ${scale} decimal places (got ${fracPart.length})`,
    );
  }

  const paddedFrac = fracPart.padEnd(scale, '0');
  const combined = `${wholePart}${paddedFrac}`;
  const value = BigInt(combined);
  return isNegative && value !== 0n ? -value : value;
}

/**
 * Formats BigInt (or integer string) minor units into an exact decimal string.
 */
export function formatMinorUnitsToDecimal(
  amountMinor: bigint | string,
  currency: SupportedCurrency,
): string {
  const minor = typeof amountMinor === 'string' ? BigInt(amountMinor) : amountMinor;
  const scale = getCurrencyMinorUnits(currency);
  const sign = minor < 0n ? '-' : '';
  const absStr = (minor < 0n ? -minor : minor).toString();

  if (scale === 0) {
    return `${sign}${absStr}`;
  }

  const padded = absStr.padStart(scale + 1, '0');
  const splitIdx = padded.length - scale;
  const whole = padded.slice(0, splitIdx);
  const frac = padded.slice(splitIdx);
  return `${sign}${whole}.${frac}`;
}

export function addMinorUnits(a: bigint, b: bigint): bigint {
  return a + b;
}

export function subtractMinorUnits(a: bigint, b: bigint): bigint {
  return a - b;
}

/**
 * Computes integer percentage (in basis points, e.g. 2500 bps = 25.00%)
 * using truncating BigInt integer division.
 */
export function ratioBpsOfMinorUnits(part: bigint, total: bigint): number {
  if (total <= 0n || part <= 0n) {
    return 0;
  }
  return Number((part * 10000n) / total);
}

export function serializeMoney(
  amountMinor: bigint | string,
  currency: SupportedCurrency,
): SerializedMoney {
  const minor = typeof amountMinor === 'string' ? BigInt(amountMinor) : amountMinor;
  return {
    amountMinor: minor.toString(),
    amountDecimal: formatMinorUnitsToDecimal(minor, currency),
    currency,
  };
}
