// Elenca i testi italiani dell'interfaccia (testo JSX, placeholder, title, aria-label, label, alt) e le stringhe con spazi dei servizi.
// È un elenco di candidati (espressioni regolari, non un parser): serve a tenere i dizionari di src/i18n allineati con il codice.
// Uso: node scripts/extract-strings.mjs            → riepilogo
//      node scripts/extract-strings.mjs --keys      → un testo per riga
//      node scripts/extract-strings.mjs --missing en → i testi che mancano in src/i18n/en.ts
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const found = new Map(); // testo → file

const files = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === "i18n" ? [] : files(p)) : /\.(tsx|ts)$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });

const IGNORE = new Set(["Promise", "Record", "Parameters", "Exclude", "Partial"]);

/** Scarta classi CSS, elenchi di colonne, codice. `single`: una parola sola vale solo se è un testo JSX che inizia con la maiuscola. */
const keep = (t, single = false) => {
  const s = t.replace(/\s+/g, " ").trim();
  if (s.length < 2 || !/\p{L}{2}/u.test(s)) return null;
  const bare = s.replace(/\{\}/g, "");
  if (/[{}<>=;()_$\\]/.test(bare) || /^[a-z]+(\.[a-z]+)+$/.test(s)) return null;
  const words = s.split(" ");
  if (words.filter((w) => /[-:/[\]]/.test(w)).length * 2 > words.length) return null;
  if (words.length === 1 && !(single && /^\p{Lu}\p{Ll}+$/u.test(s))) return null;
  return s;
};
const add = (t, file, single = false) => {
  const s = keep(t, single);
  if (s && !found.has(s)) found.set(s, file);
};

for (const file of files(root)) {
  const src = readFileSync(file, "utf8");
  const rel = file.slice(root.length);
  for (const m of src.matchAll(/>([^<>{}=;]*\p{L}[^<>{}=;]*)</gu)) add(m[1], rel, true);
  for (const m of src.matchAll(/\}([^<>{}=;\n]*\p{L}[^<>{}=;\n]*)(?=<|\n)/gu)) add(m[1], rel, true);
  const attr = "placeholder|title|aria-label|alt|label|confirm|empty|header";
  for (const m of src.matchAll(new RegExp(`\\b(?:${attr})="([^"]+)"`, "g"))) add(m[1], rel, true);
  for (const m of src.matchAll(new RegExp("\\b(?:" + attr + ")=\\{`([^`]+)`\\}", "g"))) add(m[1].replace(/\$\{[^}]*\}/g, "{}"), rel);
  for (const m of src.matchAll(new RegExp(`\\b(?:${attr})=\\{"([^"]+)"\\}`, "g"))) add(m[1], rel, true);
  for (const m of src.matchAll(/"([^"\n]{4,160})"/g)) if (/\s/.test(m[1]) && /[a-zàèéìòù]{3}/i.test(m[1]) && !/^(import|export|use |\.|class)/.test(m[1])) add(m[1], rel);
  // Etichette nei dizionari dei servizi: { chiave: "Testo" } e ["chiave", "Testo"].
  for (const m of src.matchAll(/(?:\b\w+|"\w+"):\s*"(\p{Lu}[^"\n]{2,60})"/gu)) add(m[1], rel, true);
}

const list = [...found.entries()].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]));
const arg = (name) => process.argv[process.argv.indexOf(name) + 1];
if (process.argv.includes("--keys")) console.log(list.map(([t]) => t).join("\n"));
else if (process.argv.includes("--missing")) {
  const lang = arg("--missing");
  const dict = (await import(`../src/i18n/${lang}.ts`)).default;
  console.log(list.filter(([t]) => !(t in dict)).map(([t]) => t).join("\n"));
} else console.log(`${list.length} testi`);
