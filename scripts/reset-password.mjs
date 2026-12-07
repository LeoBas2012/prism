// Reimposta la password di un utente. Solo per chi gestisce il progetto (richiede `supabase login`).
// Uso: node --env-file=.env scripts/reset-password.mjs email@esempio.it
import { execSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.toLowerCase();
if (!email) throw new Error("Indica l'email dell'account");
const url = process.env.VITE_SUPABASE_URL;
const ref = new URL(url).hostname.split(".")[0];
const out = JSON.parse(execSync(`npx supabase projects api-keys --project-ref ${ref} --output-format json`, { stdio: ["ignore", "pipe", "ignore"] }));
const key = (out.keys ?? out.api_keys ?? out).find((k) => k.name === "service_role").api_key;
const admin = createClient(url, key, { auth: { persistSession: false } });

// shortcut: cerca solo nella prima pagina (1000 utenti).
const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
if (error) throw error;
const user = data.users.find((u) => u.email === email);
if (!user) throw new Error(`Nessun account con email ${email}`);

const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = await rl.question("Nuova password (almeno 6 caratteri, sarà visibile): ");
rl.close();
const result = await admin.auth.admin.updateUserById(user.id, { password });
if (result.error) throw result.error;
console.log("Password aggiornata: ora puoi accedere da Prism.");
