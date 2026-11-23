"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  type Preferences,
  type PreferenceUpdater,
} from "@/components/dashboard/dashboard-types";
import { SettingsControls } from "@/components/dashboard/settings/settings-controls";

type SettingsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mobile: boolean;
  preferences: Preferences;
  updatePreference: PreferenceUpdater;
};

export function SettingsDialog({
  open,
  onOpenChange,
  mobile,
  preferences,
  updatePreference,
}: SettingsDialogProps) {
  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="!h-[92dvh] !max-h-[92dvh] gap-0 overflow-hidden rounded-t-2xl border-border p-0"
        >
          <SheetHeader className="shrink-0 border-b border-border pr-12">
            <SheetTitle>Search settings</SheetTitle>
            <SheetDescription>
              Changes save automatically in this browser.
            </SheetDescription>
          </SheetHeader>
          <div
            data-slot="settings-body"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4"
          >
            <SettingsControls
              preferences={preferences}
              updatePreference={updatePreference}
            />
          </div>
          <SheetFooter className="shrink-0 border-t border-border bg-muted/40 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 max-h-[85dvh] sm:max-w-xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-5">
          <DialogTitle>Search settings</DialogTitle>
          <DialogDescription>
            Changes save automatically in this browser.
          </DialogDescription>
        </DialogHeader>
        <div
          data-slot="settings-body"
          className="min-h-0 overflow-y-auto overscroll-contain p-6"
        >
          <SettingsControls
            preferences={preferences}
            updatePreference={updatePreference}
          />
        </div>
        <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none px-6 py-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
