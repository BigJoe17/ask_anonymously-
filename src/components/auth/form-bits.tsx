"use client";

import { useFormStatus } from "react-dom";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function Field({
  id,
  label,
  errors,
  hint,
  className,
  children,
  ...inputProps
}: React.ComponentProps<typeof Input> & {
  id: string;
  label: string;
  errors?: string[];
  hint?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children ?? (
        <Input
          id={id}
          name={id}
          aria-invalid={errors?.length ? true : undefined}
          aria-describedby={errors?.length ? errorId : hint ? hintId : undefined}
          className="h-11 rounded-xl"
          {...inputProps}
        />
      )}
      {errors?.length ? (
        <p id={errorId} className="text-xs font-medium text-destructive" role="alert">
          {errors[0]}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children, className }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className={cn("h-11 w-full rounded-xl text-base shadow-glow", className)}>
      {pending ? <Loader2Icon className="size-4 animate-spin" /> : null}
      {children}
    </Button>
  );
}

export function FormAlert({ tone = "error", children }: { tone?: "error" | "success"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-xl border px-3.5 py-2.5 text-sm",
        tone === "error"
          ? "border-destructive/30 bg-destructive/8 text-destructive"
          : "border-success/30 bg-success/10 text-success",
      )}
    >
      {children}
    </div>
  );
}
