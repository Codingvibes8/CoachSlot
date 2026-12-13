import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";

import { AdminMobileNav, AdminSidebar } from "@/components/admin/admin-nav";
import { signOutAction } from "@/app/admin/(dashboard)/actions";
import { requireAdmin } from "@/lib/auth-guard";
import { getTrainerSettings } from "@/lib/settings";
import { redirect } from "next/navigation";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  try {
    await requireAdmin();
  } catch {
    redirect("/admin/login");
  }

  const settings = await getTrainerSettings();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <AdminSidebar trainerName={settings.name} timezone={settings.timezone} />

      <div className="flex min-h-dvh flex-col pb-[76px] lg:pb-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-xl sm:px-8 lg:h-16">
          <Link href="/admin" className="flex items-center gap-2 lg:hidden">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
              CS
            </span>
            <span className="font-display text-sm font-semibold">CoachSlot</span>
          </Link>
          <div className="hidden items-center gap-2 text-[13px] text-muted-foreground lg:flex">
            <span className="size-1.5 rounded-full bg-primary animate-pulse-dot" />
            Signed in as trainer
          </div>

          <div className="flex items-center gap-1.5">
            <Link
              href="/"
              target="_blank"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs text-muted-foreground transition hover:text-foreground"
            >
              <ExternalLink className="size-3.5" />
              <span className="hidden sm:inline">Storefront</span>
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs text-muted-foreground transition hover:text-foreground lg:hidden"
              >
                <ArrowLeft className="size-3.5" />
                Sign out
              </button>
            </form>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>

      <AdminMobileNav />
    </div>
  );
}
