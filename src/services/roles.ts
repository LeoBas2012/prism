import type { Role, Server, StatusType, User } from "../types";

/** Ruoli di un membro, nell'ordine di creazione: il primo dà colore e gruppo. */
export const rolesOf = (server: Server, userId: string): Role[] => {
  const mine = server.memberRoles[userId] ?? [];
  return server.roles.filter((r) => mine.includes(r.id));
};

export const can = (server: Server, userId: string, permission: "canPin" | "canManageChannels") =>
  server.ownerId === userId || rolesOf(server, userId).some((r) => r[permission]);

/** Stato mostrato agli altri: invisibile e non collegato sono la stessa cosa. */
export const statusOf = (user: User, online: boolean): "offline" | Exclude<StatusType, "invisible"> =>
  !online || user.status === "invisible" ? "offline" : (user.status ?? "online");

export const STATUS = {
  online: { label: "Online", color: "#34d399" },
  idle: { label: "Assente", color: "#fbbf24" },
  dnd: { label: "Non disturbare", color: "#fb7185" },
  invisible: { label: "Invisibile", color: "#71717a" },
  offline: { label: "Offline", color: "#71717a" },
};

/** Sezioni della lista membri: un gruppo per ruolo, poi gli altri online, poi gli offline. */
export function memberGroups(server: Server, members: User[], online: Set<string>) {
  const here = members.filter((u) => statusOf(u, online.has(u.id)) !== "offline");
  const topRole = (u: User) => rolesOf(server, u.id)[0]?.id;
  return [
    ...server.roles.map((r) => ({ key: r.id, title: r.name, list: here.filter((u) => topRole(u) === r.id) })),
    { key: "online", title: "Online", list: here.filter((u) => !topRole(u)) },
    { key: "offline", title: "Offline", list: members.filter((u) => !here.includes(u)) },
  ].filter((g) => g.list.length > 0);
}
