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
  for (let k = 0; k < 2; k++) await rows(anna.c.rpc("create_server", { server_name: `Extra ${k}` }));
  await denied(anna.c.rpc("create_server", { server_name: "Quarto" }), "oltre 3 server");
  const [text] = await rows(anna.c.from("channels").select().eq("server_id", sid).eq("kind", "text"));

  await denied(estraneo.c.from("servers").select().eq("id", sid), "estraneo legge il server");
  await denied(estraneo.c.from("server_members").insert({ server_id: sid, user_id: estraneo.id }).select(), "estraneo si aggiunge da solo");
  await denied(estraneo.c.from("messages").insert({ channel_id: text.id, content: "x" }).select(), "estraneo scrive");

  // Server ufficiale: iscritti in automatico, ma tra sconosciuti non ci si vede e nei canali community non si scrive.
  const [official] = await rows(estraneo.c.from("servers").select().eq("is_official", true));
  if (official) {
    await denied(estraneo.c.from("server_members").select().eq("user_id", anna.id), "vede un altro iscritto");
    await denied(estraneo.c.from("profiles").select().eq("id", anna.id), "vede il profilo di uno sconosciuto");
    await denied(estraneo.c.from("direct_messages").insert({ recipient_id: anna.id, content: "x" }).select(), "scrive a uno sconosciuto");
    await denied(estraneo.c.from("servers").update({ icon_url: null }).eq("id", official.id).select(), "cambia l'immagine ufficiale");
    const rooms = await rows(estraneo.c.from("channels").select().eq("server_id", official.id));
    const news = rooms.find((c) => c.is_community);
    await denied(estraneo.c.from("messages").insert({ channel_id: news.id, content: "x" }).select(), "scrive nel canale community");
    await denied(estraneo.c.rpc("create_thread", { parent: news.id, title: "x" }), "apre un thread nel canale community");
    await denied(estraneo.c.rpc("set_channel_writers", { cid: news.id, community: false, users: [] }), "toglie la community");
  }

  await rows(bruno.c.rpc("join_server", { code: server.invite_code.toUpperCase() }));

  // Community in un server normale: scrive il proprietario e chi è scelto, gli altri reagiscono.
  const [notice] = await rows(anna.c.from("messages").insert({ channel_id: text.id, content: "avviso" }).select());
  await rows(anna.c.rpc("set_channel_writers", { cid: text.id, community: true, users: [] }));
  await denied(bruno.c.from("messages").insert({ channel_id: text.id, content: "x" }).select(), "scrive senza permesso");
  await rows(bruno.c.from("message_reactions").insert({ message_id: notice.id, emoji: "👍" }).select());
  await rows(anna.c.rpc("set_channel_writers", { cid: text.id, community: true, users: [bruno.id] }));
  await rows(bruno.c.from("messages").insert({ channel_id: text.id, content: "ora posso" }).select());
  await rows(anna.c.rpc("set_channel_writers", { cid: text.id, community: false, users: [] }));
  await rows(anna.c.from("messages").delete().eq("channel_id", text.id).eq("author_id", anna.id).select());
  await denied(bruno.c.from("servers").update({ icon_url: null }).eq("id", sid).select(), "un membro cambia l'immagine");
  await denied(anna.c.from("servers").update({ icon_url: "https://esempio.it/x.png" }).eq("id", sid).select(), "immagine esterna");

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

  // --- Risposte e reazioni
  const [reply] = await rows(bruno.c.from("messages").insert({ channel_id: text.id, content: "re", reply_to_id: msg.id }).select());
  const [other] = await rows(anna.c.from("channels").insert({ server_id: sid, name: "altro", kind: "text" }).select());
  await denied(bruno.c.from("messages").insert({ channel_id: other.id, content: "x", reply_to_id: msg.id }).select(), "risposta a un altro canale");
  const [reaction] = await rows(bruno.c.from("message_reactions").insert({ message_id: msg.id, emoji: "👍" }).select());
  await denied(bruno.c.from("message_reactions").insert({ message_id: msg.id, emoji: "👍" }).select(), "reazione doppia");
  await denied(estraneo.c.from("message_reactions").insert({ message_id: msg.id, emoji: "💀" }).select(), "estraneo reagisce");
  await denied(estraneo.c.from("message_reactions").insert({ dm_id: dm.id, emoji: "💀" }).select(), "estraneo reagisce a un DM");
  await denied(estraneo.c.from("message_reactions").select(), "estraneo legge reazioni");
  await denied(anna.c.from("message_reactions").delete().eq("id", reaction.id).select(), "tolgo reazione altrui");
  await rows(anna.c.from("messages").delete().eq("id", msg.id).select());
  const [orphan] = await rows(bruno.c.from("messages").select().eq("id", reply.id));
  assert.equal(orphan.reply_to_id, null);
  assert.equal(orphan.edited_at, null, "perdere la citazione non è una modifica");

  // --- Storage e avatar
  const png = new Blob([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0))], { type: "image/png" });
  const bucket = (u) => u.c.storage.from("attachments");
  const path = `avatars/${anna.id}/${run}.png`;
  assert.ifError((await bucket(anna).upload(path, png)).error);
  const publicUrl = bucket(anna).getPublicUrl(path).data.publicUrl;
  assert.equal((await fetch(publicUrl)).status, 200);
  assert.ok((await bucket(bruno).upload(`avatars/${anna.id}/x.png`, png)).error, "carico nella cartella altrui");
  assert.ok((await bucket(anna).upload(`altro/${anna.id}/x.png`, png)).error, "cartella non prevista");
  assert.ok((await bucket(anna).upload(`chat/${anna.id}/x.html`, new Blob(["<b>"], { type: "text/html" }))).error, "tipo vietato");
  assert.ok((await bucket(anna).upload(`chat/${anna.id}/big.png`, new Blob([new Uint8Array(27e6)], { type: "image/png" }))).error, "oltre 25MB");
  await bucket(bruno).remove([path]);
  assert.equal((await bucket(anna).list(`avatars/${anna.id}`)).data.length, 1, "elimino file altrui");
  await rows(anna.c.from("profiles").update({ avatar_url: publicUrl }).eq("id", anna.id).select());
  await denied(bruno.c.from("profiles").update({ avatar_url: publicUrl }).eq("id", bruno.id).select(), "avatar di un altro");
  await denied(bruno.c.from("profiles").update({ avatar_url: "https://evil.example/x.png" }).eq("id", bruno.id).select(), "avatar esterno");
  await bucket(anna).remove([path]);

  // --- Canali realtime privati
  const join = (u, topic) =>
    new Promise((resolve) => {
      const ch = u.c.channel(topic, { config: { private: true } });
      ch.subscribe((s) => {
        if (s === "SUBSCRIBED" || s === "CHANNEL_ERROR" || s === "TIMED_OUT") {
          resolve(s === "SUBSCRIBED");
          void u.c.removeChannel(ch);
        }
      });
    });
  assert.ok(await join(bruno, `server:${sid}`), "il membro entra");
  assert.ok(!(await join(estraneo, `server:${sid}`)), "estraneo ascolta la presenza");
  const pair = `dm:${[anna.id, bruno.id].sort().join(":")}`;
  assert.ok(await join(anna, pair));
  assert.ok(!(await join(estraneo, pair)), "estraneo ascolta un DM");

  // --- Ruoli, canali privati, fissati, stato (0.4.0)
  const [role] = await rows(anna.c.from("server_roles").insert({ server_id: sid, name: "Staff", color: "#34d399" }).select());
  await denied(bruno.c.from("server_roles").insert({ server_id: sid, name: "io" }).select(), "membro crea ruoli");
  await denied(bruno.c.from("member_roles").insert({ server_id: sid, user_id: bruno.id, role_id: role.id }).select(), "mi assegno un ruolo");
  await denied(bruno.c.from("server_roles").update({ can_pin: true }).eq("id", role.id).select(), "mi do permessi");

  const [secret] = await rows(anna.c.from("channels").insert({ server_id: sid, name: "segreto", kind: "text" }).select());
  await denied(bruno.c.rpc("set_channel_access", { cid: secret.id, private: false, roles: [], users: [] }), "membro cambia visibilità");
  await rows(anna.c.rpc("set_channel_access", { cid: secret.id, private: true, roles: [role.id], users: [] }));
  const [hidden] = await rows(anna.c.from("messages").insert({ channel_id: secret.id, content: "top secret" }).select());
  await denied(bruno.c.from("channels").select().eq("id", secret.id), "vedo il canale privato");
  await denied(bruno.c.from("messages").select().eq("channel_id", secret.id), "leggo il canale privato");
  await denied(bruno.c.from("messages").insert({ channel_id: secret.id, content: "x" }).select(), "scrivo nel privato");
  await denied(bruno.c.from("message_reactions").insert({ message_id: hidden.id, emoji: "x" }).select(), "reagisco nel privato");
  await rows(anna.c.from("member_roles").insert({ server_id: sid, user_id: bruno.id, role_id: role.id }).select());
  assert.equal((await rows(bruno.c.from("messages").select().eq("channel_id", secret.id))).length, 1, "col ruolo leggo");

  await denied(bruno.c.rpc("set_pinned", { mid: hidden.id, pinned: true, dm: false }), "fisso senza permesso");
  await denied(bruno.c.from("messages").update({ is_pinned: true }).eq("id", hidden.id).select(), "fisso scrivendo la colonna");
  await denied(bruno.c.rpc("reorder_channels", { sid, ids: [secret.id] }), "riordino senza permesso");
  await rows(anna.c.from("server_roles").update({ can_pin: true, can_manage_channels: true }).eq("id", role.id).select());
  await rows(bruno.c.rpc("set_pinned", { mid: hidden.id, pinned: true, dm: false }));
  const [pinned] = await rows(bruno.c.from("messages").select().eq("id", hidden.id));
  assert.ok(pinned.is_pinned && pinned.edited_at === null, "fissato, non modificato");
  await rows(bruno.c.from("channels").insert({ server_id: sid, name: "di-bruno", kind: "text" }).select("id"));
  await rows(bruno.c.rpc("reorder_channels", { sid, ids: [secret.id, text.id] }));
  const order = await rows(anna.c.from("channels").select("id").in("id", [text.id, secret.id]).order("position"));
  assert.equal(order[0].id, secret.id);
  await rows(anna.c.from("server_roles").delete().eq("id", role.id).select());
  await denied(bruno.c.from("channels").select().eq("id", secret.id), "ruolo eliminato: il canale resta privato");
  await denied(estraneo.c.from("server_roles").select(), "estraneo legge i ruoli");
  await denied(estraneo.c.rpc("set_pinned", { mid: dm.id, pinned: true, dm: true }), "estraneo fissa un DM");

  await rows(bruno.c.from("profiles").update({ status_type: "dnd", bio: "ciao", custom_status: "gioco" }).eq("id", bruno.id).select());
  await denied(bruno.c.from("profiles").update({ status_type: "boh" }).eq("id", bruno.id).select(), "stato inventato");
  await denied(anna.c.from("profiles").update({ bio: "x" }).eq("id", bruno.id).select(), "bio altrui");

  // --- Non letti (0.4.0)
  const summary = async (u) => Object.fromEntries((await rows(u.c.rpc("unread_summary"))).map((r) => [r.channel, r]));
  await rows(bruno.c.rpc("mark_read", { conversation: text.id }));
  await rows(anna.c.from("messages").insert({ channel_id: text.id, content: `ehi @BRUNO-${run}!` }).select());
  await rows(anna.c.from("messages").insert({ channel_id: text.id, content: `mail@bruno-${run}.it` }).select());
  await rows(anna.c.from("messages").insert({ channel_id: secret.id, content: `@bruno-${run}` }).select());
  let mine = await summary(bruno);
  assert.deepEqual([mine[text.id].unread, mine[text.id].mentions], [2, 1], "una menzione vera su due messaggi");
  assert.equal(mine[secret.id], undefined, "niente conteggi dal canale privato");
  await rows(bruno.c.rpc("mark_read", { conversation: text.id }));
  await rows(bruno.c.rpc("mark_read", { conversation: `dm-${anna.id}` }));
  mine = await summary(bruno);
  assert.ok(!mine[text.id] && !mine[`dm-${anna.id}`], "letto");
  await denied(bruno.c.rpc("mark_read", { conversation: secret.id }), "segno letto un canale privato");
  await denied(bruno.c.rpc("mark_read", { conversation: "spazzatura" }), "chiave inventata");
  await denied(estraneo.c.from("channel_reads").select(), "letture altrui");

  // --- Chiamate (0.4.1)
  await denied(estraneo.c.from("calls").insert({ callee_id: anna.id }).select(), "estraneo chiama chi non conosce");
  await denied(anna.c.from("calls").insert({ callee_id: bruno.id, caller_id: bruno.id }).select(), "chiamo a nome di un altro");
  await denied(anna.c.from("calls").insert({ callee_id: bruno.id }).select(), "chiamata a un non amico");
  await rows(anna.c.rpc("friend_add", { target: `bruno-${run}` }));
  await rows(bruno.c.rpc("friend_respond", { peer: anna.id, accept: true }));
  const [call] = await rows(anna.c.from("calls").insert({ callee_id: bruno.id }).select());
  await denied(estraneo.c.from("calls").select().eq("id", call.id), "estraneo vede la chiamata");
  await denied(estraneo.c.from("calls").delete().eq("id", call.id).select(), "estraneo chiude la chiamata");
  await denied(anna.c.from("calls").update({ accepted: true }).eq("id", call.id).select(), "chi chiama si risponde da solo");
  const token = (u) => u.c.functions.invoke("livekit-token", { body: { callId: call.id } });
  assert.ok((await token(bruno)).data?.token, "il chiamato ottiene il token");
  assert.ok((await token(estraneo)).error, "niente token a un estraneo");
  assert.equal((await rows(bruno.c.from("calls").update({ accepted: true }).eq("id", call.id).select())).length, 1);
  await rows(bruno.c.from("calls").delete().eq("id", call.id));
  assert.ok((await token(anna)).error, "chiamata chiusa: niente token");

  // --- Profili (0.4.2)
  const own = (u, row) => u.c.from("server_profiles").upsert({ server_id: sid, user_id: u.id, ...row }).select();
  assert.equal((await rows(own(bruno, { nickname: "Capitano" })))[0].nickname, "Capitano");
  assert.equal((await rows(own(bruno, { bio: "qui" })))[0].nickname, "Capitano", "l'upsert parziale non azzera");
  assert.equal((await rows(anna.c.from("server_profiles").select().eq("user_id", bruno.id))).length, 1);
  await denied(estraneo.c.from("server_profiles").select(), "estraneo legge i profili del server");
  await denied(own(estraneo, { nickname: "intruso" }), "estraneo crea un profilo");
  await denied(anna.c.from("server_profiles").update({ nickname: "xx" }).eq("user_id", bruno.id).select(), "nickname altrui");
  await denied(own(bruno, { nickname: `ANNA-${run}` }), "nickname uguale al nome di un altro");
  await denied(own(bruno, { avatar_url: "https://evil.example/x.png" }), "avatar esterno");
  await denied(bruno.c.from("profiles").update({ banner_url: "https://evil.example/x.png" }).eq("id", bruno.id).select(), "banner esterno");
  await denied(bruno.c.from("profiles").update({ decoration: "boh" }).eq("id", bruno.id).select(), "cornice inventata");
  await rows(bruno.c.from("profiles").update({ decoration: "gold", effect: "snow", badge: "👑", tag: "CAPO" }).eq("id", bruno.id).select());

  // --- Attività (lavagna e giochi)
  {
    const [chan] = await rows(anna.c.from("channels").select().eq("server_id", sid).eq("name", "generale"));
    const [msg] = await rows(anna.c.from("messages").insert({ channel_id: chan.id, content: "lavagna" }).select());
    await denied(bruno.c.from("activities").insert({ message_id: msg.id, kind: "board" }).select(), "attività sul messaggio di un altro");
    const [act] = await rows(anna.c.from("activities").insert({ message_id: msg.id, kind: "board" }).select());
    const draw = (u, t = "line") => u.c.from("activity_events").insert({ activity_id: act.id, data: { t } }).select();
    await rows(draw(anna));
    await denied(draw(bruno), "disegno senza permesso");
    await denied(bruno.c.from("activities").update({ everyone: true }).eq("id", act.id).select(), "mi do il permesso da solo");
    await denied(estraneo.c.from("activity_events").select().eq("activity_id", act.id), "estraneo guarda la lavagna");
    await rows(anna.c.from("activities").update({ editors: [bruno.id] }).eq("id", act.id).select());
    await rows(draw(bruno));
    await denied(draw(bruno, "clear"), "cancella tutto chi non è il creatore");
    await denied(draw(estraneo), "estraneo disegna");
  }

  // --- Gemini: solo il server scrive come bot e tiene il registro delle domande
  await denied(anna.c.from("direct_messages").insert({ recipient_id: bruno.id, content: "x", bot_name: "Gemini" }).select(), "mi fingo Gemini");
  await denied(anna.c.from("ai_requests").select(), "leggo il registro delle domande");

  // --- Amicizie
  const state = async (u, peer) => (await rows(u.c.rpc("my_friends"))).find((r) => r.peer === peer.id)?.state;
  const carla = await user("carla");
  await denied(carla.c.from("direct_messages").insert({ recipient_id: anna.id, content: "x" }).select(), "DM senza server né amicizia");
  await denied(carla.c.from("friendships").insert({ a: carla.id, b: anna.id, status: "accepted" }).select(), "amicizia scritta a mano");
  await rows(carla.c.rpc("friend_add", { target: `ANNA-${run}` }));
  assert.deepEqual([await state(carla, anna), await state(anna, carla)], ["outgoing", "incoming"]);
  await rows(carla.c.rpc("friend_respond", { peer: anna.id, accept: true }));
  assert.equal(await state(carla, anna), "outgoing", "non accetto la mia richiesta");
  await rows(anna.c.rpc("friend_respond", { peer: carla.id, accept: false }));
  assert.deepEqual([await state(carla, anna), await state(anna, carla)], ["outgoing", "ignored"], "chi è ignorato non lo sa");
  await denied(carla.c.from("friendships").select().eq("b", anna.id), "leggo di essere ignorato");
  await rows(carla.c.rpc("friend_remove", { peer: anna.id }));
  assert.equal(await state(anna, carla), "ignored", "chi è ignorato non azzera");
  await rows(anna.c.rpc("friend_respond", { peer: carla.id, accept: true }));
  assert.equal(await state(carla, anna), "friend");
  await rows(carla.c.from("direct_messages").insert({ recipient_id: anna.id, content: "ciao" }).select());
  await rows(carla.c.rpc("friend_remove", { peer: anna.id }));
  assert.equal(await state(anna, carla), undefined);
  // Compagni di server: il primo messaggio è una richiesta, la risposta la accetta.
  const dora = await user("dora");
  await rows(dora.c.rpc("join_server", { code: server.invite_code }));
  await rows(dora.c.from("direct_messages").insert({ recipient_id: anna.id, content: "ciao" }).select());
  assert.equal(await state(anna, dora), "incoming");
  await rows(anna.c.from("direct_messages").insert({ recipient_id: dora.id, content: "ehi" }).select());
  assert.equal(await state(dora, anna), "friend");
  await rows(dora.c.from("server_members").delete().eq("server_id", sid).eq("user_id", dora.id).select());

  // --- Emoji, sticker, suoni e super reazioni
  const file = `assets/${anna.id}/${run}.webp`;
  await rows(anna.c.storage.from("attachments").upload(file, new Blob(["x"], { type: "image/webp" })));
  const assetUrl = anna.c.storage.from("attachments").getPublicUrl(file).data.publicUrl;
  const asset = { server_id: sid, kind: "emoji", name: "gatto", url: assetUrl };
  await denied(bruno.c.from("server_assets").insert(asset).select(), "un membro senza permesso aggiunge emoji");
  await rows(anna.c.from("server_assets").insert(asset).select());
  await denied(anna.c.from("server_assets").insert({ ...asset, name: "x2", url: "https://evil.example/a.png" }).select(), "emoji esterna");
  assert.equal((await rows(bruno.c.from("server_assets").select().eq("server_id", sid))).length, 1);
  await denied(estraneo.c.from("server_assets").select(), "estraneo vede le emoji");
  await denied(bruno.c.from("server_assets").delete().eq("server_id", sid).select(), "un membro elimina emoji");
  await anna.c.storage.from("attachments").remove([file]);
  assert.equal((await rows(anna.c.storage.from("attachments").list(`assets/${anna.id}`))).length, 1, "il file di un'emoji non si cancella");
  const [said] = await rows(anna.c.from("messages").insert({ channel_id: text.id, content: "reagite" }).select());
  await rows(bruno.c.from("message_reactions").insert({ message_id: said.id, emoji: `:gatto:${assetUrl}`, is_super: true }).select());
  await denied(bruno.c.from("message_reactions").insert({ message_id: said.id, emoji: ":gatto:https://evil.example/a.png" }).select(), "reazione con indirizzo esterno");
  await admin.storage.from("attachments").remove([file]);

  // --- Thread, forum e webhook
  const [forum] = await rows(anna.c.from("channels").insert({ server_id: sid, name: "idee", kind: "forum" }).select());
  await denied(bruno.c.from("messages").insert({ channel_id: forum.id, content: "sciolto" }).select(), "messaggio sciolto nel forum");
  await denied(estraneo.c.rpc("create_thread", { parent: forum.id, title: "x", body: "x" }), "estraneo apre un post");
  await denied(bruno.c.from("channels").insert({ server_id: sid, name: "x", kind: "thread", parent_id: forum.id }).select(), "thread inserito a mano");
  const post = await rows(bruno.c.rpc("create_thread", { parent: forum.id, title: "Base nuova", body: "dove?" }));
  assert.equal((await rows(anna.c.from("messages").select().eq("channel_id", post))).length, 1);
  await denied(estraneo.c.from("messages").select().eq("channel_id", post), "estraneo legge il thread");
  const [seed] = await rows(anna.c.from("messages").insert({ channel_id: text.id, content: "apriamo" }).select());
  const t1 = await rows(bruno.c.rpc("create_thread", { parent: text.id, title: "t", message: seed.id }));
  assert.equal(await rows(anna.c.rpc("create_thread", { parent: text.id, title: "t2", message: seed.id })), t1, "un solo thread per messaggio");
  await rows(anna.c.rpc("set_channel_access", { cid: forum.id, private: true, roles: [], users: [] }));
  await denied(bruno.c.from("messages").select().eq("channel_id", post), "thread di un canale privato");
  await denied(bruno.c.from("channels").select().eq("id", post), "vedo il thread di un canale privato");
  await denied(bruno.c.from("channels").delete().eq("id", forum.id).select(), "membro elimina un canale");
  await rows(bruno.c.from("channels").delete().eq("id", t1).select()).then((r) => assert.equal(r.length, 1, "chiudo il mio thread"));
  await denied(bruno.c.from("webhooks").insert({ channel_id: text.id, name: "x" }).select(), "un membro crea un webhook");
  const [hook] = await rows(anna.c.from("webhooks").insert({ channel_id: text.id, name: "Server MC" }).select("id, token"));
  await denied(bruno.c.from("webhooks").select(), "un membro legge il segreto");
  await denied(bruno.c.from("messages").insert({ channel_id: text.id, content: "x", bot_name: "Finto" }).select(), "mi fingo un bot");
  const call_ = (token, body) => fetch(`${url}/functions/v1/webhook?id=${hook.id}&token=${token}`, { method: "POST", body: JSON.stringify(body) });
  assert.equal((await call_(crypto.randomUUID(), { content: "x" })).status, 401, "segreto sbagliato");
  assert.equal((await call_(hook.token, { content: "Server acceso" })).status, 200);
  const [posted] = await rows(bruno.c.from("messages").select().eq("channel_id", text.id).eq("webhook_id", hook.id));
  assert.deepEqual([posted.bot_name, posted.content], ["Server MC", "Server acceso"]);

  // --- Gestione server
  await denied(bruno.c.rpc("regenerate_invite", { sid }), "non proprietario rigenera");
  await denied(bruno.c.from("servers").delete().eq("id", sid).select(), "non proprietario elimina");
  await denied(anna.c.from("server_members").delete().eq("server_id", sid).eq("user_id", anna.id).select(), "il proprietario non può uscire");
  const code = await rows(anna.c.rpc("regenerate_invite", { sid }));
  assert.notEqual(code, server.invite_code);
  await denied(estraneo.c.rpc("join_server", { code: server.invite_code }), "vecchio codice");
  await rows(estraneo.c.rpc("join_server", { code }));
  await denied(estraneo.c.from("server_members").delete().eq("server_id", sid).eq("user_id", bruno.id).select(), "un membro espelle");
  await rows(estraneo.c.from("server_members").delete().eq("server_id", sid).eq("user_id", estraneo.id).select()); // esce
  assert.equal((await rows(estraneo.c.from("servers").select().eq("is_official", false))).length, 0);
  assert.equal((await rows(anna.c.from("server_members").delete().eq("server_id", sid).eq("user_id", bruno.id).select())).length, 1); // espulso
  await denied(bruno.c.from("messages").select().eq("channel_id", text.id), "l'espulso legge ancora");
  assert.ok(!(await join(bruno, `server:${sid}`)), "l'espulso ascolta ancora");
  assert.equal((await rows(anna.c.from("profiles").select().eq("id", bruno.id))).length, 1, "l'autore resta riconoscibile");
  await rows(anna.c.from("servers").delete().eq("id", sid).select());
  await rows(anna.c.from("servers").delete().like("name", "Extra%").select());

  // Gemini come contatto (se esiste): tutti lo vedono e gli scrivono, nessuno può farsi bot né dargli risposte false.
  const [gemini] = await rows(estraneo.c.from("profiles").select("id").eq("is_bot", true));
  if (gemini) {
    await rows(estraneo.c.from("direct_messages").insert({ recipient_id: gemini.id, content: "ciao" }).select());
    await rows(estraneo.c.rpc("friend_add", { target: "gemini" }));
    assert.deepEqual((await rows(estraneo.c.rpc("my_friends"))).filter((f) => f.peer === gemini.id).map((f) => f.state), ["friend"]);
    await denied(estraneo.c.from("profiles").update({ is_bot: true }).eq("id", estraneo.id).select(), "si fa bot da solo");
    await denied(estraneo.c.from("direct_messages").insert({ recipient_id: anna.id, author_id: gemini.id, content: "falso" }).select(), "scrive come Gemini");
  }

  // Importazione: server e canali in un colpo solo, community per gli annunci, niente tipi strani.
  await denied(anna.c.rpc("import_server", { server_name: "Vuoto", items: [] }), "importa senza canali");
  await denied(anna.c.rpc("import_server", { server_name: "Strano", items: [{ name: "x", kind: "dm" }] }), "tipo di canale non valido");
  const imported = await rows(anna.c.rpc("import_server", { server_name: "Da Discord", items: [{ name: "generale", kind: "text" }, { name: "annunci", kind: "text", community: true }, { name: "vocale", kind: "voice", community: true }] }));
  const made = await rows(anna.c.from("channels").select().eq("server_id", imported).order("position"));
  assert.deepEqual(made.map((c) => [c.name, c.kind, c.is_community]), [["generale", "text", false], ["annunci", "text", true], ["vocale", "voice", false]]);
  await rows(anna.c.rpc("import_channels", { sid: imported, items: [{ name: "extra", kind: "text" }] }));
  assert.equal((await rows(anna.c.from("channels").select().eq("server_id", imported))).length, 4);
  await denied(bruno.c.rpc("import_channels", { sid: imported, items: [{ name: "intruso", kind: "text" }] }), "un estraneo importa canali");
  await rows(anna.c.from("servers").delete().eq("id", imported).select());
  assert.equal((await rows(anna.c.from("channels").select().neq("server_id", official?.id ?? sid))).length, 0);

  console.log("RLS e Realtime: tutto ok");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  for (const id of created) await admin.auth.admin.deleteUser(id);
  process.exit(process.exitCode ?? 0);
}
