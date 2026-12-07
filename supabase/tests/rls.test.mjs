// Verifica le policy sul progetto collegato con utenti temporanei, poi li cancella.
// Uso: node --env-file=.env supabase/tests/rls.test.mjs   (richiede `supabase login`)
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

const url = process.env.VITE_SUPABASE_URL;
const ref = new URL(url).hostname.split(".")[0];
const out = JSON.parse(execSync(`npx supabase projects api-keys --project-ref ${ref} --output-format json`, { stdio: ["ignore", "pipe", "ignore"] }));
const serviceKey = (out.keys ?? out.api_keys ?? out).find((k) => k.name === "service_role").api_key;
const opts = { auth: { persistSession: false } };
const admin = createClient(url, serviceKey, opts);
const run = Date.now().toString(36);
const created = [];

async function user(name) {
  const c = createClient(url, process.env.VITE_SUPABASE_ANON_KEY, opts);
  const { data, error } = await c.auth.signUp({
    email: `rls-${name}-${run}@example.com`,
    password: crypto.randomUUID(),
    options: { data: { username: `${name}-${run}`, color: "#38bdf8" } },
  });
  assert.ifError(error);
  assert.ok(data.session, "la registrazione deve entrare subito (senza conferma email)");
  created.push(data.user.id);
  return { c, id: data.user.id };
}
const rows = async (q) => {
  const { data, error } = await q;
  assert.ifError(error);
  return data;
};
const denied = async (q, what) => {
  const { data, error } = await q;
  assert.ok(error || !data?.length, `doveva essere vietato: ${what}`);
};

try {
  const [anna, bruno, estraneo] = [await user("anna"), await user("bruno"), await user("eve")];
  const sid = await rows(anna.c.rpc("create_server", { server_name: "Test" }));
  const [server] = await rows(anna.c.from("servers").select().eq("id", sid));
  const [text] = await rows(anna.c.from("channels").select().eq("server_id", sid).eq("kind", "text"));

  await denied(estraneo.c.from("servers").select().eq("id", sid), "estraneo legge il server");
  await denied(estraneo.c.from("server_members").insert({ server_id: sid, user_id: estraneo.id }).select(), "estraneo si aggiunge da solo");
  await denied(estraneo.c.from("messages").insert({ channel_id: text.id, content: "x" }).select(), "estraneo scrive");

  await rows(bruno.c.rpc("join_server", { code: server.invite_code.toUpperCase() }));

  // Realtime: bruno riceve il messaggio di anna.
  let received;
  const got = new Promise((resolve) => (received = resolve));
  await new Promise((ready) =>
    bruno.c
      .channel("t")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => received(p.new))
      .on("system", {}, (s) => s.status === "ok" && ready())
      .subscribe(),
  );
  const [msg] = await rows(anna.c.from("messages").insert({ channel_id: text.id, content: "ciao" }).select());
  const live = await Promise.race([got, new Promise((r) => setTimeout(r, 15000, null))]);
  assert.equal(live?.id, msg.id, "il messaggio deve arrivare in tempo reale");

  await denied(estraneo.c.from("messages").select().eq("channel_id", text.id), "estraneo legge i messaggi");
  await denied(bruno.c.from("messages").update({ content: "hack" }).eq("id", msg.id).select(), "modifica altrui");
  await denied(bruno.c.from("messages").delete().eq("id", msg.id).select(), "elimina altrui");
  await denied(bruno.c.from("messages").insert({ channel_id: text.id, content: "x", author_id: anna.id }).select(), "autore falsificato");
  await denied(bruno.c.from("channels").insert({ server_id: sid, name: "no", kind: "text" }).select(), "non proprietario crea canali");
  const [edited] = await rows(anna.c.from("messages").update({ content: "ciao!" }).eq("id", msg.id).select());
  assert.ok(edited.edited_at);

  const [dm] = await rows(anna.c.from("direct_messages").insert({ recipient_id: bruno.id, content: "segreto" }).select());
  assert.equal((await rows(bruno.c.from("direct_messages").select())).length, 1);
  await denied(estraneo.c.from("direct_messages").select().eq("id", dm.id), "estraneo legge i DM");
  await denied(estraneo.c.from("direct_messages").insert({ recipient_id: anna.id, content: "spam" }).select(), "DM senza server in comune");
  await denied(estraneo.c.from("profiles").select().eq("id", anna.id), "estraneo legge i profili");

  console.log("RLS e Realtime: tutto ok");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  for (const id of created) await admin.auth.admin.deleteUser(id);
  process.exit(process.exitCode ?? 0);
}
