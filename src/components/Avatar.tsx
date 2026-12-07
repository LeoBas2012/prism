import type { Status, User } from "../types";

export const statusColor: Record<Status, string> = {
  online: "#34d399",
  idle: "#fbbf24",
  dnd: "#fb7185",
  offline: "#71717a",
};

export const statusLabel: Record<Status, string> = {
  online: "Online",
  idle: "Assente",
  dnd: "Non disturbare",
  offline: "Offline",
};

export function Avatar({ user, size = 36, status = false }: { user: User; size?: number; status?: boolean }) {
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <span
        className="grid h-full w-full place-items-center rounded-full font-display font-semibold text-white"
        style={{ background: `linear-gradient(140deg, ${user.color}, ${user.color}55)`, fontSize: size * 0.4 }}
      >
        {user.name[0]}
      </span>
      {status && (
        <span
          className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-slab"
          style={{ background: statusColor[user.status] }}
          title={statusLabel[user.status]}
        />
      )}
    </span>
  );
}
