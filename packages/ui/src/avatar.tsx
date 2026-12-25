export function AsaAvatar({ name, size = 40 }: { name: string; size?: number }) {
  const letter = (name.trim()[0] || "آ").toUpperCase();
  return (
    <span
      aria-hidden
      className="inline-flex items-center justify-center rounded-full bg-[var(--asa-accent)] font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {letter}
    </span>
  );
}
