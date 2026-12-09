import type { Channel, Server } from "../types";

/** Nei canali community scrivono solo il proprietario e le persone scelte; un thread segue il suo canale. Il server lo impone comunque. */
export function canWrite(server: Pick<Server, "ownerId" | "categories"> & { memberRoles?: Server["memberRoles"] }, channel: Channel, userId: string): boolean {
  const base = channel.parentId ? server.categories.flatMap((c) => c.channels).find((c) => c.id === channel.parentId) : channel;
  return (
    !base?.isCommunity ||
    server.ownerId === userId ||
    !!base.writerIds?.includes(userId) ||
    !!base.writerRoleIds?.some((r) => server.memberRoles?.[userId]?.includes(r))
  );
}
