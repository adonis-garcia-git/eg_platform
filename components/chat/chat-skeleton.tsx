export function ChatSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
      {[1, 2, 3].map((i) => (
        <div key={i} className={`flex ${i % 2 === 1 ? "justify-end" : "items-start gap-3"}`}>
          {i % 2 === 0 && (
            <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-muted" />
          )}
          <div className={`${i % 2 === 1 ? "max-w-[70%]" : "max-w-[80%]"}`}>
            <div className="animate-pulse space-y-2 rounded-2xl bg-muted px-4 py-3">
              <div className="h-3 w-48 rounded bg-muted-foreground/20" />
              {i % 2 === 0 && <div className="h-3 w-64 rounded bg-muted-foreground/20" />}
              {i % 2 === 0 && <div className="h-3 w-40 rounded bg-muted-foreground/20" />}
            </div>
          </div>
          {i % 2 === 1 && (
            <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-muted" />
          )}
        </div>
      ))}
    </div>
  );
}
