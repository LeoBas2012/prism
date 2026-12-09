/** Colorazione del codice nei messaggi: piccola e senza dipendenze (parole chiave, stringhe, commenti, numeri). */
export type TokenType = "plain" | "keyword" | "string" | "comment" | "number";
export interface Token {
  type: TokenType;
  text: string;
}

const HASH = new Set(["py", "python", "sh", "bash", "shell", "zsh", "yaml", "yml", "rb", "ruby", "toml", "ini", "dockerfile", "powershell", "ps1", "r"]);
const DASH = new Set(["sql", "lua", "hs", "haskell"]);
const KEYWORDS = new Set(
  ("function const let var return if else for while do switch case break continue class extends new import export from default async await try catch finally throw typeof instanceof in of yield static public private protected " +
    "interface type enum implements package def lambda pass with as is not and or elif except raise global None True False fn pub use mod struct impl trait match mut self Self loop where unsafe crate func go chan defer select range nil " +
    "true false null undefined void int string bool float double char long this super").split(" "),
);
const SQL = new Set(
  ("select from where insert into values update set delete create table alter drop join left right inner outer on group by order limit having and or not null primary key references index unique default as distinct union all case when then else end in like between exists").split(" "),
);

// Ogni famiglia ha il suo commento; le stringhe sono uguali per tutte. Tutto lineare: nessun rischio di blocchi con testi lunghi.
const STRING = String.raw`"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|` + "`(?:[^`\\\\]|\\\\.)*`?";
const NUMBER = String.raw`\b\d[\d_]*(?:\.\d+)?\b`;
const WORD = String.raw`[A-Za-z_][A-Za-z0-9_]*`;
const COMMENTS = {
  slash: String.raw`\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)`,
  hash: String.raw`#[^\n]*`,
  dash: String.raw`--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)`,
};

const MAX = 20_000;

export function highlight(code: string, lang = ""): Token[] {
  if (code.length > MAX) return [{ type: "plain", text: code }];
  const key = lang.toLowerCase();
  const comment = HASH.has(key) ? COMMENTS.hash : DASH.has(key) ? COMMENTS.dash : COMMENTS.slash;
  const sql = key === "sql";
  const pattern = new RegExp(`(${comment})|(${STRING})|(${NUMBER})|(${WORD})`, "g");
  const tokens: Token[] = [];
  const push = (type: TokenType, text: string) => {
    const last = tokens.at(-1);
    if (last?.type === type) last.text += text;
    else tokens.push({ type, text });
  };
  let at = 0;
  for (const m of code.matchAll(pattern)) {
    if (m.index > at) push("plain", code.slice(at, m.index));
    const [text, c, s, n, w] = m;
    if (c !== undefined) push("comment", text);
    else if (s !== undefined) push("string", text);
    else if (n !== undefined) push("number", text);
    else if (w !== undefined) push(KEYWORDS.has(w) || (sql && SQL.has(w.toLowerCase())) ? "keyword" : "plain", text);
    at = m.index + text.length;
  }
  if (at < code.length) push("plain", code.slice(at));
  return tokens;
}
