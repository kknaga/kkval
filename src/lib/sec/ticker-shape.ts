const VALID_TICKER_RE = /^[A-Z0-9.-]{1,10}$/;

export function isValidTickerShape(rawTicker: string): boolean {
  return VALID_TICKER_RE.test(rawTicker.trim().toUpperCase());
}
