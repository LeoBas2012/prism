import { assetName } from "../services/emoji";
import { uploadAsset } from "../services/files";
import { must, supabase } from "../services/supabase";
import type { AssetKind } from "../types";
import { useApp } from "./app";
import { useData } from "./data";
import { announceChange } from "./manage";

/** Gli elementi di tutti i miei server; quelli del server aperto vincono sui nomi uguali. */
export function assetsFor(kind: AssetKind) {
  const { servers } = useData.getState();
  const here = useApp.getState().serverId;
  return [...servers].sort((a, b) => Number(b.id === here) - Number(a.id === here)).flatMap((s) => s.assets.filter((a) => a.kind === kind));
}

export async function addAsset(serverId: string, kind: AssetKind, file: File, name: string) {
  const clean = assetName(name || file.name);
  if (clean.length < 2) throw new Error("Il nome deve avere almeno 2 lettere o numeri.");
  const url = await uploadAsset(useData.getState().me.id, kind, file);
  await must(supabase.from("server_assets").insert({ server_id: serverId, kind, name: clean, url }));
  await announceChange(serverId);
}

export async function removeAsset(serverId: string, id: string) {
  const rows = await must(supabase.from("server_assets").delete().eq("id", id).select());
  if (rows.length === 0) throw new Error("Operazione non consentita");
  await announceChange(serverId);
}
