import type { ReactNode } from "react";

export function IconButton(props: { label: string; onClick: () => void; pressed?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-label={props.label}
      aria-pressed={props.pressed}
      title={props.label}
      className={`grid size-7 shrink-0 place-items-center rounded-lg transition-colors hover:bg-white/10 ${
        props.pressed ? "text-rose-400" : "text-zinc-400 hover:text-white"
      }`}
    >
      {props.children}
    </button>
  );
}
