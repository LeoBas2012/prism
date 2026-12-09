import { must, supabase } from "../services/supabase";
import { type Theme, frameText, parseFrame, parseTheme } from "../services/shop";
import { setLook, useApp } from "./app";
import { useData } from "./data";
import { updateProfile } from "./manage";

export interface ShopItem {
  id: string;
  kind: "theme" | "frame";
  name: string;
  description: string;
  data: unknown;
  installs: number;
  /** Fatto da me. */
  mine: boolean;
  /** Fatto da Prism. */
  official: boolean;
  isPublic: boolean;
}

interface Row {
  id: string;
  kind: "theme" | "frame";
  name: string;
  description: string;
  data: unknown;
  installs: number;
  author_id: string | null;
  is_public: boolean;
}

const COLUMNS = "id, kind, name, description, data, installs, author_id, is_public";

const item = (r: Row): ShopItem => ({
  id: r.id,
  kind: r.kind,
  name: r.name,
  description: r.description,
  data: r.data,
  installs: r.installs,
  mine: r.author_id === useData.getState().me.id,
  official: r.author_id === null,
  isPublic: r.is_public,
});

/** Tutto ciò che il negozio mostra a me (pubblici e miei) e gli id che ho installato. */
export async function loadShop() {
  const [rows, installed] = await Promise.all([
    must(supabase.from("shop_items").select(COLUMNS).order("installs", { ascending: false }).order("created_at", { ascending: false }).limit(200)),
    must(supabase.from("shop_installs").select("item_id")),
  ]);
  return { items: (rows as Row[]).map(item), installed: new Set(installed.map((r) => r.item_id)) };
}

export const installItem = async (id: string) => void (await must(supabase.rpc("shop_install", { item: id })));
export const uninstallItem = async (id: string) => void (await must(supabase.from("shop_installs").delete().eq("item_id", id).select()));
export const deleteItem = async (id: string) => void (await must(supabase.from("shop_items").delete().eq("id", id).select()));

export async function publishTheme(name: string, description: string, theme: Theme, isPublic = true) {
  const row = await must(supabase.from("shop_items").insert({ kind: "theme", name: name.trim(), description: description.trim(), data: theme, is_public: isPublic }).select("id").single());
  await installItem(row.id);
}

export async function publishFrame(name: string, description: string, colors: string[], spin: boolean) {
  const row = await must(supabase.from("shop_items").insert({ kind: "frame", name: name.trim(), description: description.trim(), data: { colors, spin }, is_public: true }).select("id").single());
  await installItem(row.id);
}

/** Il tema che sto usando adesso, nel formato del negozio. */
export function currentTheme(): Theme {
  const { look, glass } = useApp.getState();
  return { accent: look.customAccent || "#8b5cf6", tint: look.tint, glass, from: look.gradientFrom, to: look.gradientTo };
}

export function applyItem(it: ShopItem) {
  if (it.kind === "theme") {
    const t = parseTheme(it.data);
    if (!t) throw new Error("Tema non valido");
    setLook({ customAccent: t.accent, tint: t.tint, gradientFrom: t.from, gradientTo: t.to });
    useApp.setState({ background: "custom", glass: t.glass });
    return Promise.resolve();
  }
  const f = parseFrame(it.data);
  if (!f) throw new Error("Cornice non valida");
  return updateProfile({ frame: frameText(f.colors, f.spin), decoration: "" });
}

export async function earnedBadges(uid: string): Promise<string[]> {
  return (await must(supabase.rpc("badges_of", { uid }))) as string[];
}
