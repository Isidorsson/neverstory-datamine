// Small shared building blocks.
import { useState, type ReactNode } from "react";

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function Badge({ children, tone = "default", title }: { children: ReactNode; tone?: "default" | "accent" | "good" | "bad" | "info"; title?: string }) {
  const tones = {
    default: "border-line bg-raised/40 text-zinc-300",
    accent: "border-accent/70 bg-accent/10 text-accent",
    good: "border-emerald-500/70 bg-emerald-500/10 text-emerald-300",
    bad: "border-rose-500/70 bg-rose-500/10 text-rose-300",
    info: "border-sky-400/70 bg-sky-400/10 text-sky-300",
  };
  return (
    <span title={title} className={cx("chip", tones[tone])}>
      {children}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-line bg-raised px-1.5 py-px font-mono text-[10px] text-muted">{children}</kbd>;
}

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "sm" | "md";

const BUTTON_VARIANT: Record<ButtonVariant, string> = { primary: "btn-primary", secondary: "btn-secondary", ghost: "btn-ghost" };
const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: "btn-sm h-7 gap-1.5 px-2.5 text-[11px]",
  md: "h-9 gap-2 px-4 text-sm",
};

/** Hytale-style button classes, for elements that look like buttons but are not <Button>, such as links. */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "sm"): string {
  return cx(buttonLook(variant), "inline-flex shrink-0 items-center justify-center whitespace-nowrap", BUTTON_SIZE[size]);
}

/** The button look alone (frame, fill, type), for buttons that set their own size and layout. */
export function buttonLook(variant: ButtonVariant = "secondary"): string {
  return cx("btn", BUTTON_VARIANT[variant]);
}

/** active: a toggle that is on; it takes the primary look, as Hytale's selected filters do. */
export function Button({
  children,
  onClick,
  active,
  variant = "secondary",
  size = "sm",
  title,
  disabled,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  title?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={cx(buttonClass(active ? "primary" : variant, size), className)}
    >
      {children}
    </button>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  inputRef,
  onKeyDown,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  inputRef?: React.Ref<HTMLInputElement>;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="relative min-w-0 flex-1">
      <svg className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
        <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 1 0 3.4 9.83l3.13 3.14a.75.75 0 1 0 1.06-1.06l-3.14-3.13A5.5 5.5 0 0 0 9 3.5ZM5 9a4 4 0 1 1 8 0 4 4 0 0 1-8 0Z" clipRule="evenodd" />
      </svg>
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        spellCheck={false}
        className="h-8 w-full rounded-md border border-line bg-panel pr-7 pl-8 text-sm text-zinc-100 placeholder:text-muted focus:border-accent/50 focus:outline-none"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} title="Clear" className="absolute top-1/2 right-2 -translate-y-1/2 text-muted hover:text-white">
          ✕
        </button>
      )}
    </div>
  );
}

/** Image that shows a neutral placeholder when the file is missing. Lazy by default. */
export function AssetImage({ src, alt, size = 28, className, pixel }: { src: string | null; alt: string; size?: number; className?: string; pixel?: boolean }) {
  const [failed, setFailed] = useState(false);
  // minWidth: table cells ignore flex-shrink and squeeze images otherwise.
  const style = { width: size, height: size, minWidth: size };
  if (!src || failed) {
    return <div style={style} className={cx("shrink-0 rounded bg-raised/60 ring-1 ring-line ring-inset", className)} aria-hidden />;
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={style}
      onError={() => setFailed(true)}
      className={cx("shrink-0 rounded object-contain", pixel && "pixelated", className)}
    />
  );
}

export function Section({ title, count, children, actions }: { title: string; count?: number; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-4">
      <header className="mb-2.5 flex items-center gap-2">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">{title}</h3>
        {count !== undefined && <span className="text-[11px] text-subtle">{count}</span>}
        <div className="ml-auto flex gap-1.5">{actions}</div>
      </header>
      {children}
    </section>
  );
}

/** On narrow screens a detail page covers the list it came from; this leads back. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} className="block border-b border-line px-5 py-2.5 text-sm text-sky-300 hover:underline md:hidden">← {children}</a>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1.5 p-8 text-center">
      <p className="text-sm font-medium text-zinc-300">{title}</p>
      {children && <div className="max-w-sm text-xs text-muted">{children}</div>}
    </div>
  );
}

export function rarityClass(rarity: unknown): string {
  return typeof rarity === "number" && rarity >= 0 && rarity <= 6 ? RARITY_CLASSES[rarity] ?? "" : "";
}

const RARITY_CLASSES = [
  "text-rarity-0", "text-rarity-1", "text-rarity-2", "text-rarity-3", "text-rarity-4", "text-rarity-5", "text-rarity-6",
];
