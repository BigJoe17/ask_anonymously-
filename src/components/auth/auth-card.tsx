export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border-2 bg-card p-6 shadow-nb-lg sm:p-8">
        <div className="mb-6 space-y-1.5">
          <h1 className="font-display text-2xl uppercase">{title}</h1>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {children}
      </div>
      {footer ? <p className="text-center text-sm text-muted-foreground">{footer}</p> : null}
    </div>
  );
}

export function FormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div className="space-y-4" aria-hidden>
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="space-y-2">
          <div className="h-4 w-20 rounded bg-muted" />
          <div className="h-11 rounded-xl bg-muted" />
        </div>
      ))}
      <div className="h-11 rounded-xl bg-primary/40" />
    </div>
  );
}
