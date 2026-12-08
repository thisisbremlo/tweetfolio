import { afterEach, describe, expect, it } from "vitest";

import { attachBindings } from "@/lib/bindings.server";
import { SUBMISSION_TOKEN_DAYS } from "@/lib/submission-status";
import { readSubmission, rememberSubmission } from "@/lib/submission-status.server";

function fakeKv() {
  const map = new Map<string, string>();
  const puts: { key: string; ttl: number | undefined }[] = [];
  let gets = 0;
  return {
    map,
    puts,
    reads: () => gets,
    get: async (key: string) => {
      gets += 1;
      return map.get(key) ?? null;
    },
    put: async (key: string, value: string, options?: { expirationTtl?: number }) => {
      map.set(key, value);
      puts.push({ key, ttl: options?.expirationTtl });
    },
    delete: async (key: string) => {
      map.delete(key);
    },
  };
}

afterEach(() => attachBindings(null));

describe("the stored submission", () => {
  it("keeps the link under a fresh token, for the stated number of days", async () => {
    const kv = fakeKv();
    attachBindings({ SUBMIT_KV: kv });

    const token = await rememberSubmission("https://x.com/ada/status/42", "42");

    expect(token).toMatch(/^[a-f0-9]{32}$/);
    const stored = kv.puts.at(-1);
    expect(stored?.key).toBe(`submit:${token}`);
    expect(stored?.ttl).toBe(SUBMISSION_TOKEN_DAYS * 24 * 60 * 60);
    expect(await readSubmission(token ?? "")).toMatchObject({
      link: "https://x.com/ada/status/42",
      id: "42",
    });
  });

  it("finds nothing under an address it did not hand out", async () => {
    const kv = fakeKv();
    attachBindings({ SUBMIT_KV: kv });

    expect(await readSubmission("0123456789abcdef0123456789abcdef")).toBeNull();
    // A token of the wrong shape costs no read at all.
    expect(await readSubmission("abc")).toBeNull();
    expect(kv.reads()).toBe(1);
  });

  it("keeps working without a store, minus the status link", async () => {
    attachBindings({});

    expect(await rememberSubmission("https://x.com/ada/status/42", "42")).toBeNull();
    expect(await readSubmission("0123456789abcdef0123456789abcdef")).toBeNull();
  });
});
