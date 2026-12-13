"use client";

import { Clock, MapPin, MoreHorizontal, Pencil, Plus, Trash2, Video } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ActionToast, FieldError } from "@/components/admin/action-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { idleState, type ActionState } from "@/lib/action-state";
import { cn, formatMoney } from "@/lib/utils";

import { deleteService, saveService, setServiceActive } from "./actions";

type ServiceItem = {
  id: string;
  title: string;
  description: string;
  durationMins: number;
  priceCents: number;
  currency: string;
  bufferMins: number;
  locationType: "IN_PERSON" | "VIRTUAL" | "PHONE";
  locationDetails: string;
  isActive: boolean;
};

const DURATIONS = [15, 30, 45, 60, 90];
const CURRENCIES = ["usd", "eur", "gbp", "cad", "aud"];

export function ServiceManager({ services, timezone }: { services: ServiceItem[]; timezone: string }) {
  const [editing, setEditing] = useState<ServiceItem | "new" | null>(null);

  return (
    <>
      <div className="mb-5 flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
          {services.length} service{services.length === 1 ? "" : "s"} · {timezone}
        </p>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="size-3.5" /> New service
        </Button>
      </div>

      {services.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <p className="text-sm text-muted-foreground">No services yet. Add the first one.</p>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="size-3.5" /> New service
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {services.map((service) => (
            <ServiceCard
              key={service.id}
              service={service}
              onEdit={() => setEditing(service)}
            />
          ))}
        </div>
      )}

      <ServiceDialog
        open={editing !== null}
        service={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

function ServiceCard({ service, onEdit }: { service: ServiceItem; onEdit: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteState, deleteAction, deleting] = useActionState(deleteService, idleState);

  useEffect(() => {
    if (deleteState.status === "success") {
      setConfirmDelete(false);
      router.refresh();
    }
  }, [deleteState, router]);

  const LocationIcon =
    service.locationType === "VIRTUAL" ? Video : service.locationType === "PHONE" ? Clock : MapPin;

  return (
    <Card className={cn("gap-0 p-0 transition", !service.isActive && "opacity-70")}>
      <div className="flex items-start justify-between gap-3 border-b border-border p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display truncate text-lg font-semibold tracking-tight">{service.title}</h3>
            <Badge variant={service.isActive ? "success" : "outline"} className="text-[10px]">
              {service.isActive ? "Live" : "Hidden"}
            </Badge>
          </div>
          <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
            {service.description || "No description yet."}
          </p>
        </div>
        <Switch
          checked={service.isActive}
          disabled={pending}
          aria-label={service.isActive ? "Hide service" : "Publish service"}
          onCheckedChange={(checked) => {
            startTransition(async () => {
              const result = await setServiceActive(service.id, checked);
              if (result.status === "error") toast.error(result.message);
              else toast.success(result.message);
              router.refresh();
            });
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
        <Meta label="Length" value={`${service.durationMins} min`} />
        <Meta label="Price" value={service.priceCents === 0 ? "Free" : formatMoney(service.priceCents, service.currency)} />
        <Meta label="Buffer" value={`${service.bufferMins} min`} />
        <Meta
          label={service.locationType === "IN_PERSON" ? "In person" : service.locationType === "VIRTUAL" ? "Virtual" : "Phone"}
          value={
            <span className="flex items-center gap-1 truncate">
              <LocationIcon className="size-3 shrink-0" />
              <span className="truncate">{service.locationDetails || "—"}</span>
            </span>
          }
        />
      </div>

      <div className="flex items-center justify-between p-3">
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] text-muted-foreground transition hover:bg-white/[0.05] hover:text-foreground"
        >
          <Pencil className="size-3.5" /> Edit
        </button>
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] text-muted-foreground transition hover:bg-red-400/10 hover:text-red-300"
        >
          <Trash2 className="size-3.5" /> Delete
        </button>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete “{service.title}”?</DialogTitle>
            <DialogDescription>
              This removes it from the storefront permanently. If it has bookings, turn it off instead —
              past sessions stay intact.
            </DialogDescription>
          </DialogHeader>
          <form action={deleteAction}>
            <input type="hidden" name="id" value={service.id} />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)}>
                Keep it
              </Button>
              <Button type="submit" variant="destructive" disabled={deleting}>
                {deleting ? "Deleting…" : "Delete service"}
              </Button>
            </DialogFooter>
          </form>
          <ActionToast state={deleteState} />
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="bg-card px-4 py-2.5">
      <div className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground/80">{label}</div>
      <div className="mt-1 truncate text-[12px] font-medium">{value}</div>
    </div>
  );
}

function ServiceDialog({
  open,
  service,
  onClose,
}: {
  open: boolean;
  service: ServiceItem | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveService, idleState);
  const [isActive, setIsActive] = useState(service?.isActive ?? true);

  useEffect(() => {
    setIsActive(service?.isActive ?? true);
  }, [service]);

  useEffect(() => {
    if (state.status === "success") {
      onClose();
      router.refresh();
    }
  }, [state.status, onClose, router]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{service ? "Edit service" : "New service"}</DialogTitle>
          <DialogDescription>
            Slots are generated from your weekly hours, this duration and its buffer.
          </DialogDescription>
        </DialogHeader>

        <form key={service?.id ?? "new"} action={action} className="space-y-4">
          {service && <input type="hidden" name="id" value={service.id} />}
          <input type="hidden" name="isActive" value={isActive ? "true" : "false"} />

          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" defaultValue={service?.title ?? ""} placeholder="1:1 Strength Session" required />
            <FieldError errors={state.fieldErrors?.title} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              name="description"
              rows={3}
              defaultValue={service?.description ?? ""}
              placeholder="What happens in the session, and who it is for."
            />
            <FieldError errors={state.fieldErrors?.description} />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="space-y-2">
              <Label>Duration</Label>
              <Select name="durationMins" defaultValue={String(service?.durationMins ?? 60)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DURATIONS.map((duration) => (
                    <SelectItem key={duration} value={String(duration)}>
                      {duration} min
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError errors={state.fieldErrors?.durationMins} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="priceDollars">Price</Label>
              <Input
                id="priceDollars"
                name="priceDollars"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                defaultValue={((service?.priceCents ?? 0) / 100).toFixed(2)}
                required
              />
              <FieldError errors={state.fieldErrors?.priceDollars} />
            </div>

            <div className="space-y-2">
              <Label>Currency</Label>
              <Select name="currency" defaultValue={service?.currency ?? "usd"}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((currency) => (
                    <SelectItem key={currency} value={currency}>
                      {currency.toUpperCase()}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="bufferMins">Buffer</Label>
              <Input
                id="bufferMins"
                name="bufferMins"
                type="number"
                min="0"
                max="120"
                step="5"
                defaultValue={service?.bufferMins ?? 15}
                required
              />
              <FieldError errors={state.fieldErrors?.bufferMins} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Location</Label>
              <Select name="locationType" defaultValue={service?.locationType ?? "IN_PERSON"}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="IN_PERSON">In person</SelectItem>
                  <SelectItem value="VIRTUAL">Virtual</SelectItem>
                  <SelectItem value="PHONE">Phone</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="locationDetails">Location details</Label>
              <Input
                id="locationDetails"
                name="locationDetails"
                defaultValue={service?.locationDetails ?? ""}
                placeholder="Studio address or meeting link"
              />
              <FieldError errors={state.fieldErrors?.locationDetails} />
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-border bg-white/[0.02] px-4 py-3">
            <span>
              <span className="block text-[13px] font-medium">Bookable now</span>
              <span className="block text-[11px] text-muted-foreground">
                Show this service on the public page
              </span>
            </span>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </label>

          <DialogFooter className="pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : service ? "Save changes" : "Create service"}
            </Button>
          </DialogFooter>
        </form>

        <ActionToast state={state} />
      </DialogContent>
    </Dialog>
  );
}
