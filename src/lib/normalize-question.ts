/** Lower-case, no punctuation, single spaces: groups the same question asked with different wording details. */
export function normalizeQuestion(q: string) {
  return q
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

