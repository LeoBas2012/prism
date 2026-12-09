import assert from "node:assert/strict";
import { frameCss, frameText, fromBetterDiscord, parseFrame, parseTheme, safeCss, statusActive, untilFor } from "./shop.ts";

const theme = { accent: "#8b5cf6", tint: "", glass: 45, from: "#4c1d95", to: "#0e7490" };
assert.deepEqual(parseTheme(theme), theme);
assert.equal(parseTheme({ ...theme, accent: "red" }), null);
assert.equal(parseTheme({ ...theme, glass: 101 }), null);
assert.equal(parseTheme({ ...theme, tint: "url(x)" }), null);
assert.equal(parseTheme(null), null);

assert.deepEqual(parseFrame({ colors: ["#ffffff", "#000000"], spin: true }), { colors: ["#ffffff", "#000000"], spin: true });
assert.equal(parseFrame({ colors: ["#ffffff"] }), null);
assert.equal(parseFrame({ colors: ["#fff", "#000000"] }), null);
assert.equal(parseFrame({ colors: Array(5).fill("#000000") }), null);
const text = frameText(["#ff0000", "#00ff00"], true);
assert.equal(text, "#ff0000,#00ff00,spin");
assert.match(frameCss(text).background, /^conic-gradient\(#ff0000, #00ff00, #ff0000\)$/);
assert.ok(frameCss(text).animation);
assert.equal(frameCss("#ff0000,#00ff00").animation, undefined);
assert.equal(frameCss("gold"), null);
assert.equal(frameCss("#ff0000,#00ff00;background:url(x)"), null);

const bd = fromBetterDiscord(`/**
 * @name Notte Blu
 * @author Mario
 */
:root { --brand-experiment: #FF8800; --background-primary: rgb(10, 20, 30); --background-secondary: #123; --background-tertiary: #000000cc; --text-normal: red; }
.chat-3bRxxu { color: blue; }`);
assert.equal(bd.name, "Notte Blu");
assert.equal(bd.author, "Mario");
assert.equal(bd.theme.accent, "#ff8800");
assert.equal(bd.theme.tint, "#112233");
assert.equal(bd.theme.from, "#0a141e");
assert.equal(bd.theme.to, "#000000");
assert.ok(parseTheme(bd.theme));
assert.equal(fromBetterDiscord(".a { color: red } /* niente variabili */"), null);
assert.equal(fromBetterDiscord(":root { --x: 5px }"), null);
assert.equal(fromBetterDiscord(":root{--brand:#abc}").theme.accent, "#aabbcc");

assert.equal(safeCss(":root { --glass: 1 }"), ":root { --glass: 1 }");
for (const bad of ["@import 'x.css';", "a{background:url(http://x/y)}", "a{background:u/**/rl(x)}", "a{b:\\75rl(x)}", "a{width:expression(1)}", "@font-face{}", "a".repeat(20_001)])
  assert.equal(safeCss(bad), null, bad);

const now = new Date(2026, 11, 9, 15, 0);
assert.equal(untilFor("never", now), null);
assert.equal(untilFor("1h", now), new Date(2026, 11, 9, 16, 0).toISOString());
assert.equal(untilFor("today", now), new Date(2026, 11, 10).toISOString());
assert.equal(statusActive("in pausa", new Date(Date.now() - 1000).toISOString()), "");
assert.equal(statusActive("in pausa", new Date(Date.now() + 60_000).toISOString()), "in pausa");
assert.equal(statusActive("in pausa", null), "in pausa");
assert.equal(statusActive(undefined, null), "");
console.log("shop: ok");
