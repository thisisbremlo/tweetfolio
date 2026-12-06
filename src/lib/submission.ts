/**
 * How long the submission service keeps a form entry, in days.
 *
 * One number, one owner: the module that talks to the service, the privacy policy that states the
 * retention and the terms that repeat it all read this constant, and a test fails if the README
 * quotes a different number. The policy therefore cannot promise a period the service does not
 * keep, and changing the service's retention means changing this line and nothing else.
 */
export const SUBMISSION_RETENTION_DAYS = 90;
