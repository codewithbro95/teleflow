"use client";
import type { ComponentProps, ReactNode } from "react";
import { AudioLines, ChevronsDown, CircleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Field, FieldLabel } from "@/components/ui/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Settings } from "@/lib/model";

export function Brand() {
  return (
    <span className="brand">
      <span aria-hidden="true" />
      Teleflow
    </span>
  );
}

export function Tool({
  label,
  shortcut,
  children,
  ...props
}: ComponentProps<typeof Button> & { label: string; shortcut?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent sideOffset={6}>
        {label}
        {shortcut && <Kbd>{shortcut}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

export function Notice({
  children,
  dismiss,
}: {
  children: ReactNode;
  dismiss?: () => void;
}) {
  return (
    <Alert className="notice">
      <CircleAlert />
      <AlertDescription>{children}</AlertDescription>
      {dismiss && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Dismiss message"
          onClick={dismiss}
        >
          <X data-icon="inline-start" />
        </Button>
      )}
    </Alert>
  );
}

export function ModePicker({
  mode,
  onMode,
  disabled,
}: {
  mode: Settings["mode"];
  onMode: (m: Settings["mode"]) => void;
  disabled?: boolean;
}) {
  return (
    <ToggleGroup
      type="single"
      className="mode-picker"
      aria-label="Prompting mode"
      value={mode}
      disabled={disabled}
      onValueChange={(value) => {
        if (value === "auto" || value === "voice") onMode(value);
      }}
    >
      <ToggleGroupItem value="auto">
        <ChevronsDown data-icon="inline-start" />
        Auto-scroll
      </ToggleGroupItem>
      <ToggleGroupItem value="voice">
        <AudioLines data-icon="inline-start" />
        Voice follow
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

export function Choice({
  label,
  value,
  options,
  onChange,
  icon,
  disabled,
}: {
  label: string;
  value: string;
  options: string[][];
  onChange: (s: string) => void;
  icon?: ReactNode;
  disabled?: boolean;
}) {
  return (
    <Field orientation="horizontal" className="choice" data-disabled={disabled}>
      <FieldLabel>
        {icon}
        {label}
      </FieldLabel>
      <Select disabled={disabled} value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="end" sideOffset={5}>
          <SelectGroup>
            {options.map(([code, text]) => (
              <SelectItem key={code} value={code}>
                {text}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  );
}

export function Range({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
  onCommit,
  disabled,
  icon,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  icon?: ReactNode;
  onChange: (n: number) => void;
  onCommit?: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <Field className="range-field" data-disabled={disabled}>
      <div>
        <FieldLabel>
          {icon}
          {label}
        </FieldLabel>
        <output>
          {Number(value.toFixed(2))} <small>{unit}</small>
        </output>
      </div>
      <Slider
        aria-label={label}
        aria-valuetext={value + " " + unit}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={[value]}
        onValueChange={([n]) => onChange(n)}
        onValueCommit={([n]) => onCommit?.(n)}
      />
    </Field>
  );
}

export function timecode(words: number, speed: number) {
  const total = Math.round((words * 60) / speed);
  return [Math.floor(total / 60), total % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
