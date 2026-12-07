import { useId } from "react";

export function PrismLogo({ size = 24, className }: { size?: number; className?: string }) {
  // id univoci: il logo compare più volte nella stessa pagina.
  const id = useId();
  const fill = (name: string) => `url(#${id}${name})`;
  return (
    <svg width={size} height={size} viewBox="8 6 48 52" className={className} role="img" aria-label="Prism">
      <defs>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#6366f1" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#38bdf8" />
          <stop offset="1" stopColor="#6366f1" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <path d="M32 8 12 43 32 36Z" fill={fill("l")} fillOpacity=".9" />
      <path d="M32 8 52 43 32 36Z" fill={fill("r")} fillOpacity=".75" />
      <path d="M12 43 32 36 52 43 32 55Z" fill={fill("b")} fillOpacity=".55" />
      <path d="M32 8 38 40 22 46Z" fill="#fff" fillOpacity=".14" />
      <path
        d="M32 8 52 43 32 55 12 43Z M32 8V36L12 43 M32 36 52 43"
        fill="none"
        stroke="#fff"
        strokeOpacity=".6"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}
