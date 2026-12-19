/**
 * Gelasio, the resume's font, from the same files the preview loads. One whole
 * file for each style: a word drawn from two files gets split between them.
 */

import path from "node:path";
import { Font } from "@react-pdf/renderer";

export const FONT_FAMILY = "Gelasio";

/**
 * A word wider than this, in points at the body size, would run off the page,
 * so it may be broken anywhere. Shorter ones, links too, are never touched.
 */
const WIDEST_WORD = 480;
const BODY_SIZE = 11;
const PIECE = 10;

const file = (name: string) =>
  path.join(process.cwd(), "templates", "fonts", `gelasio-${name}.ttf`);

Font.register({
  family: FONT_FAMILY,
  fonts: [
    { src: file("400"), fontWeight: 400 },
    { src: file("700"), fontWeight: 700 },
    { src: file("400-italic"), fontWeight: 400, fontStyle: "italic" },
  ],
});

// Words are otherwise never split, so that a resume scanner reads them whole.
function fits(word: string): boolean {
  // Loaded by the time a document is laid out.
  const font = Font.getFont({ fontFamily: FONT_FAMILY })?.data;
  if (!font) return true;
  return (font.layout(word).advanceWidth / font.unitsPerEm) * BODY_SIZE <= WIDEST_WORD;
}

Font.registerHyphenationCallback((word) =>
  fits(word)
    ? [word]
    : (word.match(new RegExp(`.{1,${PIECE}}`, "gu")) ?? []).flatMap((piece) => [
        piece,
        "",
      ]),
);

/**
 * The same text in characters the font has, where only the look differs:
 * other spaces and hyphens, and the invisible ones pasted text carries.
 */
export function printable(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?|[\v\f\u2028\u2029]/g, "\n")
    // Word's own bullets, which only its symbol font has a shape for.
    .replace(/[\uf0a7\uf0b7]/g, "•")
    .replace(/\p{Variation_Selector}/gu, "")
    .replace(/[\t\p{Zs}]/gu, " ")
    .replace(/[\u2010-\u2012]/g, "-")
    .replace(/(?!\n)[\p{Cc}\p{Cf}]/gu, "");
}

/** The characters the font cannot draw, which would otherwise print as junk. */
export async function missingCharacters(texts: string[]): Promise<string[]> {
  await Font.load({ fontFamily: FONT_FAMILY });
  // The three styles cover the same characters.
  const font = Font.getFont({ fontFamily: FONT_FAMILY })!.data!;
  return [...new Set(texts.join(""))].filter(
    (character) =>
      character !== "\n" && !font.hasGlyphForCodePoint(character.codePointAt(0)!),
  );
}
