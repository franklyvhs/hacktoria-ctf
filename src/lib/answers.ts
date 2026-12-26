import { createHmac } from "crypto";

/**
 * Challenge answers are stored and compared as HMAC-SHA256 digests.
 * The secret lives only in the server environment (ANSWER_HMAC_SECRET),
 * never in the repo or the client.
 *
 * Normalization is applied before hashing, both at challenge creation
 * and submission, so trailing spaces or capitalization never mark a
 * correct answer wrong.
 */
export function normalizeAnswer(answer: string): string {
  return answer.trim().toLowerCase().replace(/\s+/g, " ");
}

export function hashAnswer(answer: string): string {
  return createHmac("sha256", process.env.ANSWER_HMAC_SECRET!)
    .update(normalizeAnswer(answer))
    .digest("hex");
}

export function compareAnswer(answer: string, storedHash: string): boolean {
  return hashAnswer(answer) === storedHash;
}
