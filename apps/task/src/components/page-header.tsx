export function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="eyebrow mb-1 text-base">{eyebrow}</p>}
        <h1 className="h-display text-[1.7rem] sm:text-[2.2rem]">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function SectionTitle({ children, count, tone }: { children: React.ReactNode; count?: number; tone?: "danger" }) {
  return (
    <h2 className={`mb-3 flex items-center gap-2 text-[0.78rem] font-bold tracking-[0.14em] uppercase ${tone === "danger" ? "text-danger" : "text-muted"}`}>
      {children}
      {count !== undefined && (
        <span className={`rounded-full px-2 py-0.5 text-[0.7rem] tracking-normal ${tone === "danger" ? "bg-danger text-white" : "bg-bg-alt text-ink"}`}>
          {count}
        </span>
      )}
    </h2>
  );
}
