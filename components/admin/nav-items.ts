import { CalendarDays, CheckCircle2, LayoutDashboard, Clock, Settings2 } from "lucide-react";

export const navItems = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/bookings", label: "Bookings", icon: CalendarDays },
  { href: "/admin/services", label: "Services", icon: CheckCircle2 },
  { href: "/admin/availability", label: "Hours", icon: Clock },
  { href: "/admin/settings", label: "Settings", icon: Settings2 },
] as const;
