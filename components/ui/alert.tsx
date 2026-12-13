import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

const alertVariants = cva(
  "relative w-full rounded-xl border px-4 py-3 text-sm [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-border bg-white/[0.03] text-foreground",
        warning: "border-amber-400/25 bg-amber-400/[0.07] text-amber-100",
        destructive: "border-red-400/25 bg-red-400/[0.07] text-red-100",
        success: "border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-100",
        info: "border-sky-400/25 bg-sky-400/[0.07] text-sky-100",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("mb-1 font-medium leading-none", className)} {...props} />;
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("text-sm leading-relaxed opacity-90", className)} {...props} />;
}

export { Alert, AlertDescription, AlertTitle };
