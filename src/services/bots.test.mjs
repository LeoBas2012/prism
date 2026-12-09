// Uso: node src/services/bots.test.mjs
import assert from "node:assert/strict";
import { calc, parseConversion } from "../../supabase/functions/_shared/bots/calc.ts";
import { atZoned, nextAt, parseReminder, parseZones, zoneOf } from "../../supabase/functions/_shared/bots/time.ts";
import { advance, cupStart, cupView, cupWin, cupWinner, hangGuess, questionFor, QUESTIONS } from "../../supabase/functions/_shared/bots/games.ts";
import { decode, parseFeed, safeUrl, stockText } from "../../supabase/functions/_shared/bots/feeds.ts";
import { CATALOG } from "../../supabase/functions/_shared/bots/catalog.ts";

// calcolatrice
assert.equal(calc("2*(3+4)^2"), 98);
assert.equal(calc("10 / 4"), 2.5);
assert.equal(calc("sqrt(16)+1,5"), 5.5);
assert.equal(calc("-2^2"), -4);
assert.equal(calc("0.1+0.2"), 0.3);
for (const bad of ["", "2+", "alert(1)", "1/0", "(1", "2**"]) assert.ok(typeof calc(bad) === "object", bad);
// conversioni
assert.deepEqual(parseConversion("100 usd eur"), { amount: 100, from: "USD", to: "EUR" });
assert.match(parseConversion("5 km mi").text, /3,107/);
assert.match(parseConversion("100 c f").text, /212/);
assert.ok(parseConversion("5 km kg").error);
// tempo
const now = new Date("2026-12-09T10:00:00Z"); // 11:00 a Roma
assert.equal(parseReminder("tra 10 minuti pasta", now).at.toISOString(), "2026-12-09T10:10:00.000Z");
assert.equal(parseReminder("18:00 chiamare Marco", now).at.toISOString(), "2026-12-09T17:00:00.000Z");
assert.equal(parseReminder("9:00 sveglia", now).at.toISOString(), "2026-12-10T08:00:00.000Z");
assert.equal(parseReminder("domani alle 20 cena", now).at.toISOString(), "2026-12-10T19:00:00.000Z");
assert.equal(parseReminder("venerdì 12:00 pranzo", now).at.toISOString(), "2026-12-11T11:00:00.000Z");
assert.ok(parseReminder("tra 99 anni boh", now).error);
assert.ok(parseReminder("25:00 x", now).error);
assert.equal(atZoned(2026, 7, 1, 12, 0).toISOString(), "2026-07-01T10:00:00.000Z");
assert.equal(nextAt(now, 9, 0, 1).toISOString(), "2026-12-14T08:00:00.000Z"); // lunedì
assert.equal(zoneOf("New York"), "America/New_York");
assert.equal(zoneOf("Asia/Tokyo"), "Asia/Tokyo");
assert.equal(zoneOf("Atlantide"), null);
assert.match(parseZones("18:00 roma > tokyo", now), /02:00/);
assert.match(parseZones("tokyo", now), /tokyo/);
// impiccato
let h = { word: "casa", guessed: [], wrong: 0 };
assert.equal(hangGuess(h, "z").state.wrong, 1);
for (const l of "cas") h = hangGuess(h, l).state;
assert.equal(hangGuess(h, "a").status, "again");
assert.equal(hangGuess(h, "a").state.wrong, 0);
assert.equal(hangGuess({ ...h, word: "università" }, "universita").status, "win");
let lost = { word: "casa", guessed: [], wrong: 5 };
assert.equal(hangGuess(lost, "x").status, "lose");
// domande
assert.ok(QUESTIONS.every((q) => q.o.length === 4 && q.a >= 0 && q.a < 4));
assert.ok(questionFor(true).pop && !questionFor(false).pop);
// torneo
let cup = cupStart({ name: "FIFA", players: ["a", "b", "c", "d"], round: [], won: [], open: true }, () => 0.5);
assert.ok(typeof cup === "object");
for (const [x] of cup.round) cup = cupWin(cup, x);
assert.equal(cup.round.length, 1);
assert.equal(cupWinner(cup), null);
cup = cupWin(cup, cup.round[0][0]);
assert.ok(cupWinner(cup));
assert.match(cupView(cup), /FIFA/);
assert.equal(cupStart({ name: "x", players: ["a", "b"], round: [], won: [], open: true }), "Servono almeno 3 giocatori.");
let odd = cupStart({ name: "x", players: ["a", "b", "c"], round: [], won: [], open: true }, () => 0.5);
assert.equal(odd.won.length, 1); // uno passa il turno
// feed
const rss = `<rss><channel><item><title><![CDATA[Ciao &amp; mondo]]></title><link>https://e.it/1</link><guid>g1</guid></item></channel></rss>`;
assert.deepEqual(parseFeed(rss), [{ id: "g1", title: "Ciao & mondo", link: "https://e.it/1" }]);
const atom = `<feed><entry><yt:videoId>abc</yt:videoId><title>Video</title><link rel="alternate" href="https://www.youtube.com/watch?v=abc"/></entry></feed>`;
assert.equal(parseFeed(atom)[0].id, "abc");
assert.equal(decode("&#65;&lt;"), "A<");
for (const no of ["http://localhost/x", "http://127.0.0.1", "https://user:p@e.it", "ftp://e.it", "http://[::1]/", "https://nas.local/f", "nodot"]) assert.equal(safeUrl(no), null, no);
assert.ok(safeUrl("https://example.com/feed.xml"));
assert.match(stockText("aapl", { chart: { result: [{ meta: { regularMarketPrice: 105, chartPreviousClose: 100, currency: "USD", shortName: "Apple" } }] } }), /\+5.00%/);
assert.equal(stockText("x", { chart: { result: null } }), null);
// catalogo senza doppioni
assert.equal(new Set(CATALOG.map((c) => c.name)).size, CATALOG.length);
// creazione di un bot con Gemini
import { ASK, parseMaker, wantsBot } from "../../supabase/functions/_shared/bots/maker.ts";
import { HANDLER_NAMES } from "../../supabase/functions/_shared/bots/run.ts";
assert.deepEqual([...HANDLER_NAMES].sort(), CATALOG.map((c) => c.name).sort());
assert.ok(wantsBot("crea un bot che racconta barzellette", false));
assert.ok(wantsBot("Gemini fammi un bot per i compleanni", false));
assert.ok(!wantsBot("che bot consigli?", false));
assert.ok(wantsBot("si chiama Zio", true));
const ok = parseMaker(JSON.stringify({ ready: true, name: "Zio", command: "/Zio", instructions: "Racconta barzellette", server: "" }));
assert.deepEqual(ok, { ready: true, name: "Zio", command: "zio", instructions: "Racconta barzellette", server: "" });
assert.equal(parseMaker(JSON.stringify({ ready: false, ask: "Come lo chiami?" })).ask, "Come lo chiami?");
assert.match(parseMaker(JSON.stringify({ ready: true, name: "A", command: "quiz", instructions: "x" })).ask, /esiste già/);
assert.match(parseMaker(JSON.stringify({ ready: true, name: "A", command: "due parole", instructions: "x" })).ask, /una sola parola/);
assert.equal(parseMaker("non json"), null);
assert.ok(ASK.startsWith("🛠️"));
console.log("bots: ok");
