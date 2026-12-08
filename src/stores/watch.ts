import { create } from "zustand";
import type { Message } from "../types";

/** L'attività YouTube aperta: una sola, e resta aperta cambiando canale. */
export const useWatch = create<{ message: Message | null }>(() => ({ message: null }));
