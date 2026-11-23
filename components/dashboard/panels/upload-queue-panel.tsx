"use client";

import { useRef } from "react";
import {
  Check,
  FileImage,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import {
  type FrameItem,
  type SearchProgress,
} from "@/components/dashboard/dashboard-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";

type UploadQueuePanelProps = {
  items: FrameItem[];
  restoring: boolean;
  adding: boolean;
  running: boolean;
  online: boolean;
  progress: SearchProgress;
  intakeNotice: string;
  undoItem: FrameItem | null;
  onAddFiles: (files: Iterable<File>) => Promise<void>;
  onRemoveItem: (item: FrameItem) => Promise<void>;
  onUndoRemove: () => void;
  onSearch: (target?: FrameItem[]) => Promise<void>;
  onStopSearch: () => void;
  onClearSession: () => void;
};

export function UploadQueuePanel({
  items,
  restoring,
  adding,
  running,
  online,
  progress,
  intakeNotice,
  undoItem,
  onAddFiles,
  onRemoveItem,
  onUndoRemove,
  onSearch,
  onStopSearch,
  onClearSession,
}: UploadQueuePanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const completion = progress.total
    ? Math.round((progress.search / progress.total) * 100)
    : 0;
  const completed = items.filter((item) => item.state === "done").length;
  const matchesFound = items.filter((item) => item.matches.length > 0).length;
  const activeSearches = items.filter((item) => item.state === "searching").length;

  return (
    <div className="space-y-4">
      <Card
        className="border-dashed border-border bg-card/50 transition-colors hover:border-primary/60"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void onAddFiles(Array.from(event.dataTransfer.files));
        }}
      >
        <CardContent className="flex min-h-52 flex-col items-center justify-center p-6 text-center">
          <FileImage className="size-9 text-primary" aria-hidden="true" />
          <p className="mt-4 font-medium">Drop screenshots here or browse</p>
          <p id="image-upload-help" className="mt-1 text-sm text-muted-foreground">
            JPEG, PNG, or WebP · drag, choose files, or paste
          </p>
          <input
            ref={fileInputRef}
            className="sr-only"
            type="file"
            aria-hidden="true"
            tabIndex={-1}
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              void onAddFiles(files);
            }}
          />
          <Button
            className="mt-4"
            variant="outline"
            aria-describedby="image-upload-help"
            disabled={restoring || adding || running}
            onClick={() => fileInputRef.current?.click()}
          >
            {adding ? <Spinner /> : null}
            {adding ? "Adding images…" : "Choose images"}
          </Button>
          {intakeNotice ? (
            <p role="status" aria-live="polite" className="mt-3 max-w-sm text-sm text-muted-foreground">
              {intakeNotice}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Queue</CardTitle>
            <Badge variant="secondary">
              {items.length} {items.length === 1 ? "frame" : "frames"}
            </Badge>
          </div>
          {items.length > 0 ? (
            <CardDescription>
              {completed} completed · {activeSearches} searching · {matchesFound} with
              matches
            </CardDescription>
          ) : null}
        </CardHeader>
        {items.length > 0 ? (
          <CardContent className="space-y-3">
            <Progress value={completion} aria-label="Search batch progress" />
            <p className="font-mono text-xs text-muted-foreground">
              Images prepared {progress.preparation}/{progress.total} · Search requests{" "}
              {progress.search}/{progress.total}
            </p>
          </CardContent>
        ) : null}
        <CardContent className="space-y-2">
          {restoring ? (
            <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
              <Spinner /> Restoring local session…
            </div>
          ) : items.length === 0 ? (
            <p className="py-2 text-sm text-muted-foreground">
              No frames yet. Add screenshots or paste an image.
            </p>
          ) : (
            items.map((item, index) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-lg border border-border p-2.5"
              >
                <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <img
                  width={48}
                  height={48}
                  className="size-12 shrink-0 rounded-md border border-border object-cover"
                  src={item.url}
                  alt=""
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={item.name}>
                    {item.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {item.message}
                  </p>
                </div>
                <Badge
                  variant={
                    item.state === "done"
                      ? "secondary"
                      : item.state === "error"
                        ? "destructive"
                        : "outline"
                  }
                >
                  {item.state === "done" ? (
                    <Check className="mr-1 size-3" />
                  ) : null}
                  {item.state === "preparing" || item.state === "searching" ? (
                    <Spinner className="mr-1 size-3" />
                  ) : null}
                  {{
                    ready: "Ready",
                    preparing: "Preparing",
                    prepared: "Prepared",
                    searching: "Searching",
                    done: "Complete",
                    error: "Needs retry",
                    stopped: "Stopped",
                  }[item.state]}
                </Badge>
                {item.state === "error" || item.state === "stopped" ? (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Retry ${item.name}`}
                    disabled={running || !online}
                    onClick={() => void onSearch([item])}
                  >
                    <RotateCcw className="size-4" />
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${item.name}`}
                  disabled={running || restoring}
                  onClick={() => void onRemoveItem(item)}
                >
                  <X className="size-4" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
        {undoItem ? (
          <CardContent className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3">
            <p role="status" aria-live="polite" className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
              Removed {undoItem.name}
            </p>
            <Button variant="outline" size="sm" onClick={onUndoRemove}>
              Undo
            </Button>
          </CardContent>
        ) : null}
        <CardContent className="flex flex-wrap gap-2 border-t border-border pt-4">
          <Button
            disabled={
              !items.some((item) => ["ready", "error", "stopped"].includes(item.state)) ||
              running ||
              restoring ||
              adding ||
              !online
            }
            onClick={() => void onSearch()}
          >
            {running ? <Spinner /> : null}
            {running ? "Searching…" : "Search frames"}
          </Button>
          {running ? (
            <Button variant="outline" onClick={onStopSearch}>
              Stop
            </Button>
          ) : null}
          <Button
            variant="outline"
            disabled={!items.length || running || restoring}
            onClick={onClearSession}
          >
            <Trash2 aria-hidden="true" /> Clear session
          </Button>
        </CardContent>
        <CardContent className="border-t border-border pt-4">
          <p className="text-xs leading-5 text-muted-foreground">
            Images are sent to{" "}
            <strong className="font-medium text-foreground">trace.moe</strong> when
            you start a search. Frames and results are stored locally in this
            browser.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
