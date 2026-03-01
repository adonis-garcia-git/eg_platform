export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 border-r border-border bg-sidebar p-4 lg:block">
        <h2 className="mb-6 text-lg font-semibold text-sidebar-foreground">
          Admin Dashboard
        </h2>
        <nav className="space-y-2">
          <a
            href="/admin/dashboard"
            className="block rounded-lg px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
          >
            Overview
          </a>
          <a
            href="/admin/documents"
            className="block rounded-lg px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
          >
            Documents
          </a>
          <a
            href="/admin/questions"
            className="block rounded-lg px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent"
          >
            Questions
          </a>
        </nav>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
