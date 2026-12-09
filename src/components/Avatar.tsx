import { STATUS, statusOf } from "../services/roles";
import { frameCss } from "../services/shop";
import { useData } from "../stores/data";
import type { User } from "../types";

export function Avatar({ user, size = 36, status = false }: { user: User; size?: number; status?: boolean }) {
  const online = useData((s) => s.online.has(user.id));
  const state = STATUS[statusOf(user, online)];
  const frame = frameCss(user.frame);
  return (
    <span className="avatar relative inline-block shrink-0" style={{ width: size, height: size }}>
      <span
        className="grid h-full w-full place-items-center rounded-full font-display font-semibold text-white uppercase"
        style={{ background: `linear-gradient(140deg, ${user.color}, ${user.color}55)`, fontSize: size * 0.4 }}
      >
        {user.avatar ? <img src={user.avatar} alt="" className="h-full w-full rounded-full object-cover" /> : user.name[0]}
      </span>
      {frame ? <span aria-hidden className="deco" style={frame} /> : user.decoration && <span aria-hidden className={`deco deco-${user.decoration}`} />}
      {status && (
        <span
          className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-slab"
          style={{ background: state.color }}
          title={state.label}
        />
      )}
    </span>
  );
}
