import { describe, expect, it } from "vitest";

import {
  SUBMISSION_REVIEW_DAYS,
  isSubmissionToken,
  submissionDateLabel,
  submissionState,
  submissionTokenPath,
  type SubmissionRecord,
} from "@/lib/submission-status";

const record = (over: Partial<SubmissionRecord> = {}): SubmissionRecord => ({
  link: "https://x.com/ada/status/42",
  at: "2026-12-01T10:00:00.000Z",
  id: "42",
  ...over,
});

const day = 24 * 60 * 60 * 1000;

describe("the submission status", () => {
  it("accepts only the token the server makes, so a junk address costs no read", () => {
    expect(isSubmissionToken("a".repeat(32))).toBe(true);
    expect(isSubmissionToken("0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isSubmissionToken("A".repeat(32))).toBe(false);
    expect(isSubmissionToken("abc")).toBe(false);
    expect(isSubmissionToken("../../etc/passwd")).toBe(false);
  });

  it("puts the token in one place, so every link agrees", () => {
    expect(submissionTokenPath("a".repeat(32))).toBe(`/submitted/${"a".repeat(32)}`);
  });

  it("says the post is on the wall once the archive has its id", () => {
    const now = new Date("2026-12-02T10:00:00.000Z");

    expect(submissionState(record(), new Set(["42"]), now)).toBe("in-archive");
  });

  it("waits while a person could still be looking at it", () => {
    const now = new Date(new Date(record().at).getTime() + (SUBMISSION_REVIEW_DAYS - 1) * day);

    expect(submissionState(record(), new Set(), now)).toBe("waiting");
  });

  it("stops promising that it is coming once the review window has passed", () => {
    const now = new Date(new Date(record().at).getTime() + (SUBMISSION_REVIEW_DAYS + 1) * day);

    expect(submissionState(record(), new Set(), now)).toBe("unused");
  });

  it("does not match a post with the same id when the record names none", () => {
    const now = new Date("2026-12-02T10:00:00.000Z");

    expect(submissionState(record({ id: null }), new Set(["42"]), now)).toBe("waiting");
  });

  it("names the day the form took the link", () => {
    expect(submissionDateLabel("2026-12-08T17:50:00.000Z")).toBe("8 December 2026");
    expect(submissionDateLabel("not a date")).toBe("");
  });
});
