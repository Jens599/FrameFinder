"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type SelectPreferenceProps = {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  description?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export function SelectPreference({
  label,
  value,
  options,
  description,
  disabled = false,
  onChange,
}: SelectPreferenceProps) {
  const controlId = `preference-${label.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}`;
  const descriptionId = `${controlId}-description`;
  const selectedLabel = options.find((option) => option.value === value)?.label ?? value;

  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={controlId}>{label}</Label>
      <Select
        name={controlId}
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          if (next) onChange(next);
        }}
      >
        <SelectTrigger
          id={controlId}
          aria-label={label}
          aria-describedby={description ? descriptionId : undefined}
          className="w-full"
        >
          <SelectValue>{selectedLabel}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description ? (
        <p id={descriptionId} className="text-xs leading-5 text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}
