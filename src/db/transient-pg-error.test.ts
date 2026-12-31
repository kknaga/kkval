import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTransientPgError, withTransientPgRetry } from "./transient-pg-error";

describe("transient-pg-error", () => {
  it("classifies 57P03, 57P01, 57P02, and ECONNRESET as transient", () => {
    assert.equal(isTransientPgError({ code: "57P03", message: "cannot connect now" }), true);
    assert.equal(isTransientPgError({ code: "57P01", message: "admin shutdown" }), true);
    assert.equal(isTransientPgError({ code: "57P02", message: "crash shutdown" }), true);
    assert.equal(isTransientPgError({ cause: { code: "ECONNRESET", message: "reset" } }), true);
    assert.equal(
      isTransientPgError(new Error("the database system is starting up")),
      true,
    );
    assert.equal(isTransientPgError({ code: "23505", message: "duplicate key" }), false);
    assert.equal(isTransientPgError(new Error("syntax error")), false);
  });

  it("retries transient errors with exponential backoff and succeeds", async () => {
    let attempts = 0;
    const delays: number[] = [];
    const result = await withTransientPgRetry(
      "test-job",
      async () => {
        attempts++;
        if (attempts < 3) {
          throw Object.assign(new Error("cannot connect now"), { code: "57P03" });
        }
        return "ok";
      },
      {
        maxAttempts: 4,
        baseDelayMs: 100,
        sleep: async (ms) => {
          delays.push(ms);
        },
        onRetry: () => {},
      },
    );
    assert.equal(result, "ok");
    assert.equal(attempts, 3);
    assert.deepEqual(delays, [100, 200]);
  });

  it("rethrows non-transient errors immediately without retrying", async () => {
    let attempts = 0;
    await assert.rejects(
      withTransientPgRetry(
        "test-fatal",
        async () => {
          attempts++;
          throw Object.assign(new Error("unique violation"), { code: "23505" });
        },
        {
          sleep: async () => {},
          onRetry: () => {},
        },
      ),
    );
    assert.equal(attempts, 1);
  });
});
