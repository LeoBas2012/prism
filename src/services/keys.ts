type Press = { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean };

/** Da un tasto premuto alla scorciatoia che capisce Tauri; `null` per i soli modificatori. */
export function accelerator({ code, ctrlKey, altKey, shiftKey }: Press): string | null {
  if (!code || /^(Control|Shift|Alt|Meta|OS)(Left|Right)?$|^Escape$/.test(code)) return null;
  return [ctrlKey && "Ctrl", altKey && "Alt", shiftKey && "Shift", code].filter(Boolean).join("+");
}

export const keyLabel = (shortcut: string) => shortcut.replace(/\b(Key|Digit)(?=\w$)/, "");
