import type { SoundId } from "../services/boardSounds";

// Disegnate qui (24×24, tratto 1.75), come quelle delle funzionalità: un riempimento tenue e il tratto.
const DRAW: Record<SoundId, React.ReactNode> = {
  airhorn: (
    <>
      <path d="M3.5 10v4l3.5.6L15 19V5L7 9.4z" fill="currentColor" fillOpacity=".22" />
      <path d="M18 9.2c1.6 1.2 1.6 4.4 0 5.6M20.5 6.8c3 2.6 3 7.8 0 10.4" />
    </>
  ),
  quack: (
    <>
      <path d="M3.5 17.5c0-3.6 2.8-5.5 6.5-5.5h5v2.6c0 3-2.2 4.9-5.8 4.9H5.6c-1.2 0-2.1-.8-2.1-2z" fill="currentColor" fillOpacity=".22" />
      <circle cx="16" cy="7.6" r="3.4" fill="currentColor" fillOpacity=".22" />
      <path d="M19.2 7.4h2.8l-2.3 1.9" />
      <path d="M15 12v1.4" />
      <circle cx="15.2" cy="7" r=".5" fill="currentColor" />
    </>
  ),
  clap: (
    <>
      <rect x="2.8" y="12.5" width="8.2" height="5" rx="2.5" transform="rotate(-28 6.9 15)" fill="currentColor" fillOpacity=".22" />
      <rect x="13" y="12.5" width="8.2" height="5" rx="2.5" transform="rotate(28 17.1 15)" fill="currentColor" fillOpacity=".22" />
      <path d="M12 8.2V4M7.6 8.2 5.8 5.4M16.4 8.2l1.8-2.8" />
    </>
  ),
  cricket: (
    <>
      <path d="M12 7.5c-3 0-4.2 3-4.2 6.2s1.2 5.3 4.2 5.3 4.2-2.1 4.2-5.3S15 7.5 12 7.5z" fill="currentColor" fillOpacity=".22" />
      <path d="M10.2 7.8 7.5 4M13.8 7.8 16.5 4M7.9 12.2H4M7.9 16.2 4.5 18.5M16.1 12.2H20M16.1 16.2l3.4 2.3M12 11v6" />
    </>
  ),
  sadhorn: (
    <>
      <path d="M3 8.5h5.5L16 5v10l-7.5-3.5H3z" fill="currentColor" fillOpacity=".22" />
      <path d="M19.5 8.5v7M17.3 13.3l2.2 2.4 2.2-2.4" />
    </>
  ),
  badumtss: (
    <>
      <path d="M3.5 11c0-1.1 3.8-2 8.5-2s8.5.9 8.5 2-3.8 2-8.5 2-8.5-.9-8.5-2z" fill="currentColor" fillOpacity=".22" />
      <path d="M3.5 11v6c0 1.1 3.8 2 8.5 2s8.5-.9 8.5-2v-6M7.5 3.5 11 9M16.5 3.5 13 9" />
    </>
  ),
};

export function SoundIcon({ id, size = 18 }: { id: SoundId; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {DRAW[id]}
    </svg>
  );
}
