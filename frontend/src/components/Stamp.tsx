const VARIANT_COLOR: Record<string, string> = {
  red: "var(--color-brand-rose)",
  navy: "var(--color-brand-cyan)",
  green: "var(--color-brand-emerald)",
  brass: "var(--color-brand-gold)",
};

interface Props {
  text: string;
  variant: "red" | "navy" | "green" | "brass";
  rotate?: number;
  size?: "md" | "lg";
}

export default function Stamp({ text, variant, rotate = -6, size = "md" }: Props) {
  return (
    <div
      // key forces a remount so the slam animation replays every time the text changes
      key={text}
      className={`stamp ${size === "lg" ? "text-2xl" : "text-base"}`}
      style={{
        color: VARIANT_COLOR[variant],
        // @ts-expect-error custom property
        "--stamp-rot": `${rotate}deg`,
      }}
    >
      {text}
    </div>
  );
}
