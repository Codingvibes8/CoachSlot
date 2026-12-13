import { Badge } from "@/components/ui/badge";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<
    string,
    { label: string; variant: "success" | "warning" | "outline" | "default" | "destructive" }
  > = {
    CONFIRMED: { label: "Confirmed", variant: "success" },
    PENDING: { label: "Pending", variant: "warning" },
    CANCELLED: { label: "Cancelled", variant: "outline" },
    COMPLETED: { label: "Completed", variant: "default" },
  };

  if (status === "PENDING") {
    return (
      <Badge variant="warning" className="text-[10px]">
        <span className="size-1.5 rounded-full bg-amber-300 animate-pulse-dot" />
        Pending
      </Badge>
    );
  }

  const item = map[status] ?? { label: status, variant: "outline" as const };
  return (
    <Badge variant={item.variant} className="text-[10px]">
      {item.label}
    </Badge>
  );
}
