/**
 * Validação de CNPJ numérico e alfanumérico (IN RFB nº 2.229/2024, vigente desde 07/2026).
 * Mesma regra implementada no banco em private.is_valid_cnpj — o banco é a fonte de verdade.
 */
const W1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const W2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

export function normalizeCnpj(value: string): string {
  return value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

function charValue(ch: string): number {
  return ch.charCodeAt(0) - 48;
}

function checkDigit(base: string, weights: number[]): number {
  const sum = base.split("").reduce((acc, ch, i) => acc + charValue(ch) * weights[i], 0);
  const r = sum % 11;
  return r < 2 ? 0 : 11 - r;
}

export function isValidCnpj(value: string): boolean {
  const v = normalizeCnpj(value);
  if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(v) || /^(.)\1{13}$/.test(v)) return false;
  const d1 = checkDigit(v.slice(0, 12), W1);
  const d2 = checkDigit(v.slice(0, 12) + d1, W2);
  return v.endsWith(`${d1}${d2}`);
}

export function formatCnpj(value: string): string {
  const v = normalizeCnpj(value);
  if (v.length !== 14) return value;
  return `${v.slice(0, 2)}.${v.slice(2, 5)}.${v.slice(5, 8)}/${v.slice(8, 12)}-${v.slice(12)}`;
}
