import AdminBulletinsPanel from "@/components/AdminBulletinsPanel";

export default function AdminBulletinsPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-4 p-4">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Bulletins Admin</h1>
          <p className="text-xs text-slate-500">നോട്ടീസ് ബോർഡ് · എഡ്യൂക്കേഷൻ ന്യൂസ് · ജോബ് വേക്കൻസി</p>
        </div>
        <a href="/admin" className="rounded border px-3 py-1.5 text-sm">
          Admin Panel
        </a>
      </header>
      <AdminBulletinsPanel />
    </main>
  );
}