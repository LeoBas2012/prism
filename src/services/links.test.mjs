// Uso: node src/services/links.test.mjs
import assert from "node:assert/strict";
import { isPublicIp, meta } from "../../supabase/functions/link-preview/parse.ts";
import { firstLink, isGif, youtubeId } from "./links.ts";

assert.equal(firstLink("guarda https://example.com/a?b=1."), "https://example.com/a?b=1");
assert.equal(firstLink("`https://a.it` ![g](https://media.giphy.com/x.gif) ```\nhttps://b.it\n```"), null);
assert.equal(firstLink("https://["), null);
assert.equal(youtubeId("https://youtu.be/dQw4w9WgXcQ?t=3"), "dQw4w9WgXcQ");
assert.equal(youtubeId("https://www.youtube.com/watch?x=1&v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
assert.equal(youtubeId("https://evil.com/youtu.be/dQw4w9WgXcQ"), null);
assert.ok(isGif("https://media2.giphy.com/media/abc/giphy.gif"));
assert.ok(!isGif("https://media.giphy.com.evil.com/a.gif") && !isGif("https://evil.com/a.gif"));

for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.1.1", "169.254.169.254", "172.20.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"])
  assert.ok(!isPublicIp(ip), ip);
assert.ok(isPublicIp("93.184.216.34") && isPublicIp("2606:4700::1111"));
assert.deepEqual(meta('<title>T</title><meta property="og:title" content="L\'ora &amp; il &#39;dopo&#39;"><meta content="/i.png" property="og:image">'),
  { title: "L'ora & il 'dopo'", description: undefined, image: "/i.png" });
console.log("link: ok");
