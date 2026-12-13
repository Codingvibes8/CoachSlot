"use client";

import { LogOut } from "lucide-react";
import { signOut } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { navItems } from "@/components/admin/nav-items";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  return pathname.startsWith(href);
}

export function AdminSidebar({ trainerName, timezone }: { trainerName: string; timezone: string }) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <aside className="sticky top-0 hidden h-dvh flex-col justify-between border-r border-border bg-card/40 px-4 py-6 lg:flex">
      <div>
        <Link href="/admin" className="flex items-center gap-2.5 px-2">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-[13px] font-bold text-primary-foreground">
            CS
          </span>
          <div className="leading-none">
            <div className="font-display text-[15px] font-semibold tracking-tight">CoachSlot</div>
            <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
              Trainer console
            </div>
          </div>
        </Link>

        <nav className="mt-8 space-y-1">
          {navItems.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                  active
                    ? "bg-foreground/[0.07] text-foreground"
                    : "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
                )}
              >
                <item.icon
                  className={cn("size-4", active ? "text-primary" : "text-muted-foreground/70")}
                />
                <span className="flex-1">{item.label}</span>
                {active && <span className="size-1.5 rounded-full bg-primary" />}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-4">
        <Link
          href="/"
          target="_blank"
          className="block rounded-xl border border-border bg-white/[0.02] px-3 py-3 transition hover:border-primary/30 hover:bg-primary/[0.04]"
        >
          <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-primary">
            Live storefront
          </div>
          <div className="mt-1.5 text-[13px] text-muted-foreground">View booking page →</div>
        </Link>

        <div className="border-t border-border pt-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium">{trainerName}</div>
              <div className="truncate text-[11px] text-muted-foreground">{timezone}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSigningOut(true);
                void signOut({ callbackUrl: "/admin/login" });
              }}
              className="rounded-lg p-2 text-muted-foreground transition hover:bg-white/[0.06] hover:text-foreground"
              aria-label="Sign out"
            >
              {signingOut ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

export function AdminMobileNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden">
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-2">
        {navItems.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground",
              )}
            >
              <item.icon className="size-[18px]" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
