"use client";

import { CalendarOff, Plus, Trash2, X } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ActionToast } from "@/components/admin/action-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { idleState } from "@/lib/action-state";
import { cn } from "@/lib/utils";
import { formatClockTimeString } from "@/lib/time";

import {
  addAvailabilityRule,
  deleteAvailabilityOverride,
  deleteAvailabilityRule,
  saveAvailabilityOverride,
} from "./actions";

type Rule = { id: string; dayOfWeek: number; startTime: string; endTime: string };
type Override = {
  id: string;
  date: string;
  isUnavailable: boolean;
  startTime: string | null;
  endTime: string | null;
  note: string;
};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatWindowLabel(start: string, end: string) {
  return `${formatClockTimeString(start)} – ${formatClockTimeString(end)}`;
}

export function AvailabilityEditor({
  rules,
  overrides,
  timezone,
}: {
  rules: Rule[];
  overrides: Override[];
  timezone: string;
}) {
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [editing, setEditing] = useState<Override | "new" | null>(null);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:items-start">
      <section className="rounded-2xl border border-border bg-card/60">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight">Weekly hours</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Recurring, in {timezone}</p>
          </div>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            {rules.length} windows
          </span>
        </div>

        <div className="divide-y divide-border">
          {DAYS.map((day, index) => (
            <DayRow
              key={day}
              day={day}
              dayOfWeek={index}
              timezone={timezone}
              rules={rules.filter((rule) => rule.dayOfWeek === index)}
            />
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card/60">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight">Date overrides</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">One-off blocks or extra hours</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => { setEditing("new"); setOverrideOpen(true); }}>
            <Plus className="size-3.5" /> Add
          </Button>
        </div>

        {overrides.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
            <CalendarOff className="size-5 text-muted-foreground/50" />
            <p className="text-[13px] text-muted-foreground">No overrides. Your weekly hours apply.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {overrides.map((override) => (
              <li key={override.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium">
                      {new Date(`${override.date}T12:00:00Z`).toLocaleDateString("en-US", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        timeZone: "UTC",
                      })}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px]",
                        override.isUnavailable
                          ? "bg-red-400/10 text-red-300"
                          : "bg-primary/10 text-primary",
                      )}
                    >
                      {override.isUnavailable ? "Blocked" : "Custom hours"}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {override.isUnavailable
                      ? override.note || "Unavailable all day"
                      : `${formatWindowLabel(override.startTime ?? "09:00", override.endTime ?? "17:00")}${override.note ? ` · ${override.note}` : ""}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(override);
                    setOverrideOpen(true);
                  }}
                  className="rounded-md px-2 py-1 text-[11px] text-muted-foreground transition hover:text-foreground"
                >
                  Edit
                </button>
                <form action={deleteAvailabilityOverride}>
                  <input type="hidden" name="id" value={override.id} />
                  <button
                    type="submit"
                    aria-label="Delete override"
                    className="rounded-md p-1.5 text-muted-foreground transition hover:bg-red-400/10 hover:text-red-300"
                  >
                    <X className="size-3.5" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <OverrideDialog
        open={overrideOpen}
        override={editing === "new" ? null : editing}
        timezone={timezone}
        onClose={() => setOverrideOpen(false)}
      />
    </div>
  );
}

function DayRow({
  day,
  dayOfWeek,
  rules,
  timezone,
}: {
  day: string;
  dayOfWeek: number;
  rules: Rule[];
  timezone: string;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [state, action, pending] = useActionState(addAvailabilityRule, idleState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
      setAdding(false);
      router.refresh();
    }
  }, [state, router]);

  return (
    <div className="px-5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-24 shrink-0 text-[13px] font-medium">{day}</span>        <div className="flex flex-1 flex-wrap gap-1.5">
          {rules.length === 0 && !adding && (
            <span className="py-1 text-[12px] text-muted-foreground/60">Closed</span>
          )}
          {rules.map((rule) => (
            <span
              key={rule.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white/[0.04] py-1 pl-2.5 pr-1 text-[11px]"
            >
              {formatWindowLabel(rule.startTime, rule.endTime)}
              <form action={deleteAvailabilityRule}>
                <input type="hidden" name="id" value={rule.id} />
                <button
                  type="submit"
                  aria-label="Remove window"
                  className="rounded-full p-1 text-muted-foreground transition hover:bg-white/10 hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </form>
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAdding((value) => !value)}
          className="rounded-md p-1.5 text-muted-foreground transition hover:bg-white/[0.06] hover:text-foreground"
          aria-label={`Add ${day} hours`}
        >
          <Plus className="size-3.5" />
        </button>
      </div>

      {adding && (
        <form
          ref={formRef}
          action={action}
          className="mt-2.5 flex flex-wrap items-end gap-2 rounded-lg bg-white/[0.03] p-2.5"
        >
          <input type="hidden" name="dayOfWeek" value={dayOfWeek} />
          <div>
            <label className="label-mono block pb-1 text-[9px]">From</label>
            <Input type="time" name="startTime" defaultValue="09:00" className="h-9 w-32" required />
          </div>
          <div>
            <label className="label-mono block pb-1 text-[9px]">To</label>
            <Input type="time" name="endTime" defaultValue="17:00" className="h-9 w-32" required />
          </div>
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Adding…" : "Add window"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
            Cancel
          </Button>
          {state.status === "error" && (
            <p className="w-full text-[11px] text-red-300">{state.message}</p>
          )}
        </form>
      )}
    </div>
  );
}

function OverrideDialog({
  open,
  override,
  timezone,
  onClose,
}: {
  open: boolean;
  override: Override | null;
  timezone: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveAvailabilityOverride, idleState);
  const [isUnavailable, setIsUnavailable] = useState(override?.isUnavailable ?? true);

  useEffect(() => {
    setIsUnavailable(override?.isUnavailable ?? true);
  }, [override, open]);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
      router.refresh();
    }
  }, [state.status, onClose, router]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{override ? "Edit override" : "Add override"}</DialogTitle>
          <DialogDescription>
            Blocks or replaces your weekly hours for one date. Times are {timezone}.
          </DialogDescription>
        </DialogHeader>

        <form key={override?.id ?? "new"} action={action} className="space-y-4">
          <input type="hidden" name="isUnavailable" value={isUnavailable ? "true" : "false"} />

          <div className="space-y-2">
            <Label htmlFor="override-date">Date</Label>
            <Input id="override-date" name="date" type="date" defaultValue={override?.date ?? ""} required />
          </div>

          <label className="flex items-center justify-between rounded-xl border border-border bg-white/[0.02] px-4 py-3">
            <span>
              <span className="block text-[13px] font-medium">Unavailable all day</span>
              <span className="block text-[11px] text-muted-foreground">Turn off to set custom hours</span>
            </span>
            <Switch checked={isUnavailable} onCheckedChange={setIsUnavailable} />
          </label>

          {!isUnavailable && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="override-start">From</Label>
                <Input
                  id="override-start"
                  name="startTime"
                  type="time"
                  defaultValue={override?.startTime ?? "09:00"}
                  required={!isUnavailable}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="override-end">To</Label>
                <Input
                  id="override-end"
                  name="endTime"
                  type="time"
                  defaultValue={override?.endTime ?? "17:00"}
                  required={!isUnavailable}
                />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="override-note">Note (optional)</Label>
            <Input
              id="override-note"
              name="note"
              defaultValue={override?.note ?? ""}
              placeholder="Conference, travel, open gym…"
            />
          </div>

          {state.status === "error" && <p className="text-[12px] text-red-300">{state.message}</p>}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save override"}
            </Button>
          </DialogFooter>
        </form>

        <ActionToast state={state} />
      </DialogContent>
    </Dialog>
  );
}
