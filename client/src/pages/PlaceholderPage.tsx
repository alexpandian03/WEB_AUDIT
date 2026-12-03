interface PlaceholderPageProps {
  title: string;
  subtitle?: string;
}

export function PlaceholderPage({ title, subtitle }: PlaceholderPageProps) {
  return (
    <section className="space-y-xl">
      <header className="space-y-xs">
        <h1 className="text-2xl font-bold leading-8 text-text-primary">{title}</h1>
        {subtitle && <p className="text-sm leading-5 text-text-secondary">{subtitle}</p>}
      </header>
      <div className="rounded-card border border-border-default bg-surface p-xl text-sm text-text-muted">
        Placeholder view for {title}. Content will be implemented in the client feature phase.
      </div>
    </section>
  );
}
