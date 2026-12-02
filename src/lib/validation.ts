/** Form input value: a number, or '' while the field is empty. */
export type NumericInput = number | '';

export const NOTIONAL_MIN_USD = 1_000;
export const NOTIONAL_MAX_USD = 100_000_000;
export const STRIKE_RATE_MAX = 1_000_000;
export const PREMIUM_PERCENT_MAX = 20;
export const MATURITY_DAYS = [30, 60, 90] as const;

const usd = (n: number) => n.toLocaleString('en-US');

/** Parses an `<input type="number">` value without turning '' into 0. */
export function parseNumericInput(value: string): NumericInput {
  if (value.trim() === '') return '';
  const n = Number(value);
  return Number.isFinite(n) ? n : '';
}

/** Each validator returns an error message, or null when the value is valid. */
export function validateNotional(value: NumericInput): string | null {
  if (value === '') return 'Notional is required.';
  if (!Number.isInteger(value)) return 'Notional must be a whole number of USDC.';
  if (value < NOTIONAL_MIN_USD) return `Minimum notional is ${usd(NOTIONAL_MIN_USD)} USDC.`;
  if (value > NOTIONAL_MAX_USD) return `Maximum notional is ${usd(NOTIONAL_MAX_USD)} USDC.`;
  return null;
}

export function validateMaturityDays(value: number): string | null {
  return (MATURITY_DAYS as readonly number[]).includes(value)
    ? null
    : 'Duration must be 30, 60, or 90 days.';
}

export function validateStrikeRate(value: NumericInput): string | null {
  if (value === '') return 'Strike rate is required.';
  if (value <= 0) return 'Strike rate must be greater than 0.';
  if (value > STRIKE_RATE_MAX) return `Strike rate cannot exceed ${usd(STRIKE_RATE_MAX)}.`;
  return null;
}

export function validatePremiumPercent(value: NumericInput): string | null {
  if (value === '') return 'Premium is required.';
  if (value < 0) return 'Premium cannot be negative.';
  if (value > PREMIUM_PERCENT_MAX) return `Premium cannot exceed ${PREMIUM_PERCENT_MAX}%.`;
  return null;
}
