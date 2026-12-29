// How typed words are compared. Shared so the client can warn about exactly what
// the server will refuse. (Import it as "@shared/text".)

/** Lowercase, no accents, a-z only. Ligatures unfold: nobody types "œ" on a
 *  phone, so "oeuf" must equal "œuf". */
export function fold(input: string): string {
  return input
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(/ø/g, "o")
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[^a-z]/g, "");
}

const ARTICLE = /^\s*(?:(?:le|la|les|un|une|des|du|the|an|a)\s+|l['’]\s*)/i;

/** Same as `fold`, ignoring one leading article ("Le Mans", "un chat", "the sun"). */
export function foldNoArticle(input: string): string {
  return fold(input.replace(ARTICLE, "")) || fold(input);
}

/** Does an answer start with the letter, with or without its article? */
export function startsWithLetter(answer: string, letter: string): boolean {
  const l = fold(letter);
  return fold(answer).startsWith(l) || foldNoArticle(answer).startsWith(l);
}
