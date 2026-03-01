export default async function ChatPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4">
      <p className="text-muted-foreground">Chat {id}</p>
    </main>
  );
}
