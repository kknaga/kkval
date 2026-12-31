const TRANSIENT_PG_CODES = new Set([
  "57P01", // admin_shutdown
  "57P02", // crash_shutdown
  "57P03", // cannot_connect_now (Postgres restarting)
  "08000", // connection_exception
  "08001", // sqlclient_unable_to_establish_sqlconnection
  "08003", // connection_does_not_exist
  "08006", // connection_failure
  "53300", // too_many_connections
]);

const TRANSIENT_NODE_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "EHOSTUNREACH",
]);

function extractCodeAndMessage(err: unknown): { code?: string; message: string } {
  if (!err || typeof err !== "object") {
    return { message: String(err ?? "") };
  }
  const obj = err as { code?: unknown; message?: unknown; cause?: unknown };
  const directCode = typeof obj.code === "string" ? obj.code : undefined;
  if (directCode) {
    return {
      code: directCode,
      message: typeof obj.message === "string" ? obj.message : String(err),
    };
  }
  if (obj.cause && typeof obj.cause === "object") {
    const cause = obj.cause as { code?: unknown; message?: unknown };
    return {
      code: typeof cause.code === "string" ? cause.code : undefined,
      message:
        typeof cause.message === "string"
          ? cause.message
          : typeof obj.message === "string"
            ? obj.message
            : String(err),
    };
  }
  return { message: typeof obj.message === "string" ? obj.message : String(err) };
}

/**
 * Detects transient PostgreSQL restart / connection errors (e.g. `57P03`, `57P01`,
 * `57P02`, `ECONNRESET`) so background workers can back off and retry instead of crashing.
 */
export function isTransientPgError(err: unknown): boolean {
  const { code, message } = extractCodeAndMessage(err);
  if (code && (TRANSIENT_PG_CODES.has(code) || TRANSIENT_NODE_CODES.has(code))) {
    return true;
  }
  return /terminating connection due to administrator command|database system is shutting down|database system is starting up|connection terminated unexpectedly|ECONNRESET|ECONNREFUSED/i.test(
    message,
  );
}

export async function withTransientPgRetry<T>(
  label: string,
  fn: () => Promise<T>,
  options: {
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
    onRetry?: (err: unknown, attempt: number, delayMs: number) => void;
  } = {},
): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 4;
  const baseDelayMs = options.baseDelayMs ?? 1500;
  const maxDelayMs = options.maxDelayMs ?? 15_000;
  const sleep =
    options.sleep ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientPgError(err) || attempt >= maxAttempts) {
        throw err;
      }
      const delayMs = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      if (options.onRetry) {
        options.onRetry(err, attempt, delayMs);
      } else {
        const { code, message } = extractCodeAndMessage(err);
        console.warn(
          `[pg-retry:${label}] Transient DB error (${code ?? "unknown"}: ${message}); retrying attempt ${attempt + 1}/${maxAttempts} in ${delayMs}ms`,
        );
      }
      await sleep(delayMs);
    }
  }
  throw lastErr;
}
