/** Calcolatrice senza `eval`: + - * / ^ % e parentesi, sqrt(), virgola decimale. */
export function calc(input: string): number | { error: string } {
  const src = input.replace(/,/g, ".").replace(/×|x(?=\s*[\d(])/gi, "*").replace(/÷/g, "/").replace(/\*\*/g, "^").replace(/\s+/g, "");
  let i = 0;
  const fail = () => { throw new Error("x"); };
  const number = (): number => {
    if (src[i] === "(") { i++; const v = sum(); if (src[i++] !== ")") fail(); return v; }
    if (src.startsWith("sqrt(", i)) { i += 5; const v = sum(); if (src[i++] !== ")") fail(); if (v < 0) fail(); return Math.sqrt(v); }
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(src.slice(i));
    if (!m) fail();
    i += m![0].length;
    return Number(m![0]);
  };
  const unary = (): number => (src[i] === "-" ? (i++, -unary()) : src[i] === "+" ? (i++, unary()) : power());
  const power = (): number => { const base = number(); if (src[i] === "^") { i++; return base ** unary(); } return base; };
  const product = (): number => {
    let v = unary();
    while (src[i] === "*" || src[i] === "/" || src[i] === "%") {
      const op = src[i++]!;
      const r = unary();
      v = op === "*" ? v * r : op === "/" ? v / r : v % r;
    }
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (src[i] === "+" || src[i] === "-") v = src[i++] === "+" ? v + product() : v - product();
    return v;
  };
  try {
    if (!src || src.length > 200) fail();
    const v = sum();
    if (i !== src.length) fail();
    return Number.isFinite(v) ? Number(v.toPrecision(12)) : { error: "Il risultato non è un numero (divisione per zero?)." };
  } catch {
    return { error: "Non capisco il calcolo. Esempio: /calcola 2*(3+4)^2" };
  }
}

const LENGTH: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, pollici: 0.0254, ft: 0.3048, piedi: 0.3048, yd: 0.9144, mi: 1609.344, miglia: 1609.344 };
const MASS: Record<string, number> = { mg: 0.000001, g: 0.001, kg: 1, t: 1000, oz: 0.0283495, lb: 0.453592, libbre: 0.453592 };
const VOLUME: Record<string, number> = { ml: 0.001, cl: 0.01, l: 1, litri: 1, gal: 3.78541, galloni: 3.78541, floz: 0.0295735 };
const SPEED: Record<string, number> = { "m/s": 1, "km/h": 1 / 3.6, kmh: 1 / 3.6, mph: 0.44704, nodi: 0.514444 };
const TABLES = [LENGTH, MASS, VOLUME, SPEED];
const TEMP = new Set(["c", "f", "k", "°c", "°f"]);

const toC = (v: number, u: string) => (u.endsWith("f") ? (v - 32) / 1.8 : u === "k" ? v - 273.15 : v);
const fromC = (v: number, u: string) => (u.endsWith("f") ? v * 1.8 + 32 : u === "k" ? v + 273.15 : v);
export const CURRENCIES = new Set(["EUR", "USD", "GBP", "JPY", "CHF", "CAD", "AUD", "CNY", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "RON", "TRY", "BRL", "MXN", "INR", "KRW", "SGD", "HKD", "NZD", "ZAR", "ILS", "THB"]);
const ALIAS: Record<string, string> = { euro: "EUR", dollari: "USD", dollaro: "USD", sterline: "GBP", yen: "JPY", franchi: "CHF" };

/** "100 usd eur", "5 km in mi", "20 c f". Valute: `{ amount, from, to }` da convertire con il cambio; unità: il testo pronto. */
export function parseConversion(text: string): { amount: number; from: string; to: string } | { text: string } | { error: string } {
  const bad = { error: "Scrivi per esempio /converti 100 usd eur oppure /converti 5 km mi." };
  const m = /^(-?[\d.,]+)\s*([^\s\d]+)\s+(?:in|a|to|>|->)?\s*([^\s\d]+)$/i.exec(text.trim());
  if (!m) return bad;
  const amount = Number(m[1]!.replace(",", "."));
  const from = m[2]!.toLowerCase();
  const to = m[3]!.toLowerCase();
  if (!Number.isFinite(amount)) return bad;
  const cur = (u: string) => (CURRENCIES.has(u.toUpperCase()) ? u.toUpperCase() : ALIAS[u]);
  if (cur(from) && cur(to)) return { amount, from: cur(from)!, to: cur(to)! };
  const shown = (v: number) => Number(v.toPrecision(7)).toLocaleString("it-IT");
  if (TEMP.has(from) && TEMP.has(to)) return { text: `🔁 ${shown(amount)} ${from.toUpperCase()} = **${shown(fromC(toC(amount, from), to))} ${to.toUpperCase()}**` };
  const table = TABLES.find((t) => from in t && to in t);
  if (!table) return { error: "Quelle unità non si possono convertire tra loro (o non le conosco)." };
  return { text: `🔁 ${shown(amount)} ${from} = **${shown((amount * table[from]!) / table[to]!)} ${to}**` };
}
