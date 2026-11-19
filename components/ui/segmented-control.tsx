"use client"

import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { cn } from "cn"

type SegmentedControlProps = {
  label: string
  value: string
  values: string[]
  labels?: string[]
  description?: string
  onChange: (value: string) => void
}

function SegmentedControl({
  label,
  value,
  values,
  labels = values,
  description,
  onChange,
}: SegmentedControlProps) {
  const controlId = `preference-${label.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}`
  const descriptionId = `${controlId}-description`

  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      {description ? <p id={descriptionId} className="-mt-1 text-xs leading-5 text-muted-foreground">{description}</p> : null}
      <RadioGroup
        aria-label={label}
        aria-describedby={description ? descriptionId : undefined}
        name={controlId}
        value={value}
        onValueChange={onChange}
        className={cn(
          "grid gap-1 rounded-xl border border-border bg-muted/50 p-1",
          values.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-4",
        )}
      >
        {values.map((option, index) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-transparent px-2 py-2 text-center text-sm text-muted-foreground transition-colors hover:text-foreground has-[[data-checked]]:border-primary has-[[data-checked]]:bg-background has-[[data-checked]]:text-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
          >
            <Radio.Root
              value={option}
              className="flex size-4 shrink-0 items-center justify-center rounded-full border border-muted-foreground/60 text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-checked:border-primary"
            >
              <Radio.Indicator className="size-2 rounded-full bg-current data-unchecked:hidden" />
            </Radio.Root>
            <span>{labels[index]}</span>
          </label>
        ))}
      </RadioGroup>
    </fieldset>
  )
}

export { SegmentedControl }
