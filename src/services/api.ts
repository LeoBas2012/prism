import { invoke, isTauri } from "@tauri-apps/api/core";

/** Impostazioni locali: SQLite in Tauri, localStorage nel browser. */
export const api = {
  getKv: async (key: string): Promise<string | null> =>
    isTauri() ? invoke("get_kv", { key }) : localStorage.getItem(key),
  setKv: async (key: string, value: string): Promise<void> =>
    isTauri() ? invoke("set_kv", { key, value }) : localStorage.setItem(key, value),
};
