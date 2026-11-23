"use client";

import { orderMatches } from "@/src/search/normalize.js";
import {
  type FrameItem,
  type Preferences,
} from "@/components/dashboard/dashboard-types";
import { readableTime } from "@/components/dashboard/dashboard-utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type FrameDetailsDialogProps = {
  item: FrameItem | null;
  selectedIndex: number;
  items: FrameItem[];
  preferences: Preferences;
  adultThreshold: number;
  onOpenChange: (open: boolean) => void;
  onCopyTitle: (title: string) => void;
  onSelectItem: (id: string | null) => void;
};

export function FrameDetailsDialog({
  item,
  selectedIndex,
  items,
  preferences,
  adultThreshold,
  onOpenChange,
  onCopyTitle,
  onSelectItem,
}: FrameDetailsDialogProps) {
  return (
    <Dialog open={Boolean(item)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto overscroll-contain sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Frame details</DialogTitle>
          <DialogDescription>{item?.name}</DialogDescription>
        </DialogHeader>
        {item ? (
          <div className="space-y-4">
            <img
              width={1280}
              height={720}
              className="max-h-72 w-full rounded-lg border border-border object-contain"
              src={item.url}
              alt={`Screenshot: ${item.name}`}
            />
            {orderMatches(item.matches, {
              mode: preferences.nsfw,
              unique: false,
              adultThreshold,
            }).map((match, index) => (
              <div
                key={`${match.rank ?? index}-${match.title}`}
                className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
              >
                <div>
                  <p className="font-medium">
                    {index + 1}. {match.title}
                  </p>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    AniList {match.anilistId ?? "—"} · Episode{" "}
                    {match.episode ?? "—"} · {readableTime(match.seconds)} ·{" "}
                    {match.similarity == null
                      ? "No similarity score"
                      : `${(match.similarity * 100).toFixed(1)}% similarity estimate`}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onCopyTitle(match.title)}
                >
                  Copy
                </Button>
              </div>
            ))}
            <div className="flex justify-between gap-2">
              <Button
                variant="outline"
                disabled={selectedIndex <= 0}
                onClick={() =>
                  onSelectItem(items[selectedIndex - 1]?.id ?? null)
                }
              >
                Previous frame
              </Button>
              <Button
                variant="outline"
                disabled={
                  selectedIndex < 0 || selectedIndex >= items.length - 1
                }
                onClick={() =>
                  onSelectItem(items[selectedIndex + 1]?.id ?? null)
                }
              >
                Next frame
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
