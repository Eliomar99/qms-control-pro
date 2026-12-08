/**
 * As fontes padrão do PDF (Helvetica) cobrem Latin-1 e o conjunto WinAnsi:
 * acentos do português funcionam, mas símbolos como "→" ou "≥" não.
 * Este utilitário troca os símbolos comuns por equivalentes e remove o resto,
 * evitando caracteres corrompidos no relatório.
 */
const REPLACEMENTS: Record<string, string> = {
  "→": "->", "←": "<-", "⇒": "=>", "≥": ">=", "≤": "<=", "≠": "!=", "≈": "~",
  "×": "x", "✓": "OK", "✔": "OK", "✗": "X", "✘": "X", "−": "-", " ": " ",
};
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");

export function pdfText(value: string | null | undefined): string {
  if (!value) return "";
  let out = "";
  for (const ch of value.normalize("NFC")) {
    const code = ch.codePointAt(0)!;
    if (REPLACEMENTS[ch] !== undefined) out += REPLACEMENTS[ch];
    else if (ch === "\n" || ch === "\t") out += ch;
    else if ((code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(ch)) out += ch;
    else if (code >= 0x7f) out += "?";
  }
  return out;
}
