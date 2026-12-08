import { must, supabase } from "../services/supabase";
import { useData } from "./data";

async function run(name: "friend_add" | "friend_respond" | "friend_remove", args: object) {
  await must(supabase.rpc(name, args));
  await useData.getState().load();
}

export const addFriend = (username: string) => run("friend_add", { target: username });
export const answerRequest = (peer: string, accept: boolean) => run("friend_respond", { peer, accept });
export const removeFriend = (peer: string) => run("friend_remove", { peer });

export function subscribeFriends() {
  supabase
    .channel("friends")
    .on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, () => void useData.getState().load())
    .subscribe();
}
