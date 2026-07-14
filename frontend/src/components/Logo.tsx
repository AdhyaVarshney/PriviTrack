interface Props {
  size?: number;
}

// An abstract "access aperture" mark — four blades converging on a gap,
// like a scanner iris opening/closing. Represents controlled access,
// not a generic shield/lock.
export default function Logo({ size = 22 }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="11" y="2" width="2" height="8" rx="1" fill="var(--color-brand-gold)" transform="rotate(45 12 12)" />
      <rect x="11" y="2" width="2" height="8" rx="1" fill="var(--color-brand-cyan)" transform="rotate(135 12 12)" />
      <rect x="11" y="2" width="2" height="8" rx="1" fill="var(--color-brand-gold)" transform="rotate(225 12 12)" />
      <rect x="11" y="2" width="2" height="8" rx="1" fill="var(--color-brand-cyan)" transform="rotate(315 12 12)" />
      <circle cx="12" cy="12" r="1.6" fill="var(--color-brand-gold)" />
    </svg>
  );
}
