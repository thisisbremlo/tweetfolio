/**
 * The short life of a submission link.
 *
 * The form hands the sender one address when the link goes through, and that address is the
 * only way to read the entry: no account, no email, no list of everyone's submissions. The
 * token is random and the record is small, so a guessed address finds nothing and a shared one
 * reveals only the link its sender typed.
 */
export const SUBMISSION_TOKEN_PATH = "/submitted";

/** The record lives as long as it is useful, then it is gone. */
export const SUBMISSION_TOKEN_DAYS = 30;

/** A suggestion this old that is not on the wall has been looked at and left. */
export const SUBMISSION_REVIEW_DAYS = 14;

export type SubmissionRecord = {
  /** The link exactly as it was sent. */
  link: string;
  /** When the form accepted it, ISO. */
  at: string;
  /** The post's numeric id, when the link named one. */
  id: string | null;
};

export type SubmissionState = "in-archive" | "waiting" | "unused";

/** True only for the shape `newToken` makes, so a junk address costs no read. */
export function isSubmissionToken(value: string): boolean {
  return /^[a-f0-9]{32}$/.test(value);
}

export const submissionTokenPath = (token: string) => `${SUBMISSION_TOKEN_PATH}/${token}`;

/**
 * What the page can honestly say: the post is on the wall, the suggestion is still waiting for
 * a look, or enough time has passed that "not yet" would be a promise nobody is keeping.
 */
export function submissionState(
  record: SubmissionRecord,
  archiveIds: ReadonlySet<string>,
  now: Date = new Date(),
): SubmissionState {
  if (record.id && archiveIds.has(record.id)) return "in-archive";
  const at = new Date(record.at).getTime();
  if (Number.isNaN(at)) return "waiting";
  return now.getTime() - at > SUBMISSION_REVIEW_DAYS * 24 * 60 * 60 * 1000 ? "unused" : "waiting";
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** The day the form accepted the link, as a reader reads a date. */
export function submissionDateLabel(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : DATE_FORMAT.format(date);
}
