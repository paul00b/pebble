// Small text helpers for comparing what players type. Used by Gartic, Petit Bac
// and Codenames. The folding rules are shared with the client.

export { fold, foldNoArticle, startsWithLetter } from "../../../shared/src/text.js";

/** Levenshtein distance (inputs are short: a guess and a word). */
export function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j] + 1,
        row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = row;
  }
  return prev[b.length];
}
