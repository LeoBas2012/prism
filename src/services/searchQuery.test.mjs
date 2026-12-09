import assert from "node:assert/strict";
import { hasCondition, hasFilters, parseSearch } from "./searchQuery.ts";

assert.deepEqual(parseSearch("ciao"), { text: "ciao" });
assert.deepEqual(parseSearch("ciao a tutti da:marco"), { text: "ciao a tutti", from: "marco" });
assert.deepEqual(parseSearch("da:marco ha:immagine in:generale"), { text: "", from: "marco", has: "image", in: "generale" });
assert.deepEqual(parseSearch('da:"Mario Rossi" ciao'), { text: "ciao", from: "Mario Rossi" });
assert.deepEqual(parseSearch("prima:2026-12-31 dopo:2026-01-01 x"), { text: "x", before: "2026-12-31", after: "2026-01-01" });
// Valori sbagliati restano testo: non si perde niente di ciò che l'utente cercava.
assert.equal(parseSearch("dopo:ieri").text, "dopo:ieri");
assert.equal(parseSearch("prima:2026-02-30").text, "prima:2026-02-30");
assert.equal(parseSearch("ha:ananas").text, "ha:ananas");
assert.equal(parseSearch("da:").text, "da:");
assert.equal(parseSearch("http://esempio.it").text, "http://esempio.it");
assert.equal(parseSearch("DA:Marco").from, "Marco");
assert.equal(hasFilters(parseSearch("ciao")), false);
assert.equal(hasFilters(parseSearch("ha:link")), true);
assert.match(hasCondition("image"), /^content\.ilike\.%\.png%,/);
assert.equal(hasCondition("link"), "content.ilike.%http%");
console.log("searchQuery: ok");
