export function PageHeader({ title, description, action }: { title: string; description?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl uppercase sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 text-sm font-medium text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
