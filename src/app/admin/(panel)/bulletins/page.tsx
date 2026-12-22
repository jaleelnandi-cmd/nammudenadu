import AdminBulletinsPanel from "@/components/AdminBulletinsPanel";
import Link from "next/link";

export default function AdminPanelBulletinsPage() {
  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Bulletins Admin</h1>
          <p className="text-xs text-slate-500">
            നോട്ടീസ് ബോർഡ് · എഡ്യൂക്കേഷൻ ന്യൂസ് · ജോബ് വേക്കൻസി
          </p>
        </div>
        <Link
          href="/admin"
          className="rounded-lg border px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          ← Directory / Admin
        </Link>
      </div>
      <AdminBulletinsPanel />
    </div>
  );
}