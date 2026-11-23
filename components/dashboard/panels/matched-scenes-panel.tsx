"use client";

import { Clipboard, Copy } from "lucide-react";
import {
  type FrameItem,
  type Match,
  type Preferences,
} from "@/components/dashboard/dashboard-types";
import { readableTime, safePreview } from "@/components/dashboard/dashboard-utils";
import { orderMatches } from "@/src/search/normalize.js";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type MatchedScenesPanelProps = {
  items: FrameItem[];
  preferences: Preferences;
  matchesFound: number;
  processed: number;
  activeSearches: number;
  cooldownSeconds: number;
  elapsedSeconds: number | null;
  focusResults: boolean;
  onToggleFocus: () => void;
  visibleTitles: string[];
  allTitles: string[];
  adultThreshold: number;
  resultsGridClass: string;
  onCopyTitles: (value: string) => Promise<void>;
  onCopySeparately: () => Promise<void>;
  onExportCsv: () => void;
  onSelectItem: (id: string) => void;
};

export function MatchedScenesPanel({
  items,
  preferences,
  matchesFound,
  processed,
  activeSearches,
  cooldownSeconds,
  elapsedSeconds,
  focusResults,
  onToggleFocus,
  visibleTitles,
  allTitles,
  adultThreshold,
  resultsGridClass,
  onCopyTitles,
  onCopySeparately,
  onExportCsv,
  onSelectItem,
}: MatchedScenesPanelProps) {
  const resultLimit = Number(preferences.candidates);
  const queued = items.filter((item) =>
    ["ready", "prepared"].includes(item.state),
  ).length;

  return (
    <section
      aria-labelledby="matches-heading"
      className={`min-w-0 ${focusResults ? "lg:col-span-2" : ""}`}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div>
          <h2 id="matches-heading" className="text-xl font-semibold">
            Matched scenes
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {matchesFound} frame{matchesFound === 1 ? "" : "s"} with results
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-pressed={focusResults}
            onClick={onToggleFocus}
          >
            {focusResults ? "Show setup" : "Focus results"}
          </Button>
          <Button
            variant="default"
            size="sm"
            aria-label="Copy visible titles"
            disabled={!visibleTitles.length}
            onClick={() => void onCopyTitles(visibleTitles.join("\n"))}
          >
            <Copy aria-hidden="true" /> Copy visible
          </Button>
          <details className="group relative">
            <summary className="flex h-7 cursor-pointer list-none items-center rounded-lg border border-border bg-background px-2.5 text-[0.8rem] font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              More
            </summary>
            <div className="absolute right-0 z-20 mt-1 grid min-w-44 gap-1 rounded-lg border border-border bg-popover p-1 shadow-lg">
              <Button
                variant="ghost"
                size="sm"
                className="justify-start"
                aria-label="Copy all titles"
                disabled={!allTitles.length}
                onClick={(event) => {
                  event.currentTarget.closest("details")?.removeAttribute("open");
                  void onCopyTitles(allTitles.join("\n"));
                }}
              >
                <Clipboard aria-hidden="true" /> Copy all
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="justify-start"
                aria-label="Copy titles separately"
                disabled={!allTitles.length}
                onClick={(event) => {
                  event.currentTarget.closest("details")?.removeAttribute("open");
                  void onCopySeparately();
                }}
              >
                <Clipboard aria-hidden="true" /> Copy separately
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="justify-start"
                disabled={!items.length}
                onClick={(event) => {
                  event.currentTarget.closest("details")?.removeAttribute("open");
                  onExportCsv();
                }}
              >
                Export CSV
              </Button>
            </div>
          </details>
        </div>
      </div>

      <div
        role="group"
        aria-label="Search statistics"
        className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-xs text-muted-foreground"
      >
        <span>{processed} processed</span>
        <span>{matchesFound} matched</span>
        <details className="group relative">
          <summary className="cursor-pointer list-none underline decoration-border underline-offset-4 hover:text-foreground focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            More stats
          </summary>
          <div className="absolute left-0 z-10 mt-1 grid min-w-40 gap-2 rounded-lg border border-border bg-popover p-3 shadow-lg">
            <span>{activeSearches} active</span>
            <span>{queued} queued</span>
            <span>{cooldownSeconds ? `${cooldownSeconds}s cooldown` : "No cooldown"}</span>
            <span>{elapsedSeconds == null ? "No elapsed time" : `${elapsedSeconds}s elapsed`}</span>
          </div>
        </details>
      </div>

      <div className={resultsGridClass}>
        {items.flatMap((item) => {
          const matches = orderMatches(item.matches, {
            mode: preferences.nsfw,
            unique: preferences.matchmode === "unique",
            adultThreshold,
          }).slice(0, resultLimit);

          return matches.map((match, index) => (
            <MatchCard
              key={`${item.id}-${match.rank ?? index}`}
              item={item}
              match={match}
              preferences={preferences}
              index={index}
              onCopyTitle={() => void onCopyTitles(match.title)}
              onSelectItem={() => onSelectItem(item.id)}
            />
          ));
        })}
      </div>

      {!matchesFound ? (
        <Card className="mt-4 border-dashed bg-card/40">
          <CardContent className="py-12 text-center">
            <p className="font-medium">
              {items.length ? "No matches yet" : "Ready for your first frame"}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {items.length
                ? "Start a search to see anime titles, episodes, and timestamps here."
                : "Add one or more screenshots, then select Search frames."}
            </p>
          </CardContent>
        </Card>
      ) : null}
    </section>
  );
}

type MatchCardProps = {
  item: FrameItem;
  match: Match;
  preferences: Preferences;
  index: number;
  onCopyTitle: () => void;
  onSelectItem: () => void;
};

function MatchCard({
  item,
  match,
  preferences,
  index,
  onCopyTitle,
  onSelectItem,
}: MatchCardProps) {
  const compact = preferences.viewmode === "compact";
  const preview = safePreview(match.preview);

  return (
    <Card
      className={
        compact ? "flex items-center gap-3 overflow-hidden p-2" : "overflow-hidden"
      }
    >
      {!compact && preview ? (
        <img
          width={640}
          height={360}
          className="aspect-video w-full bg-muted object-cover"
          src={preview}
          alt={`Matched scene: ${match.title}`}
          loading="lazy"
        />
      ) : !compact ? (
        <div className="grid aspect-video place-items-center bg-muted text-sm text-muted-foreground">
          Preview unavailable
        </div>
      ) : null}
      {compact ? (
        <img
          width={64}
          height={64}
          className="size-16 shrink-0 rounded-md object-cover"
          src={item.url}
          alt=""
        />
      ) : null}
      <CardContent
        className={compact ? "min-w-0 flex-1 space-y-2 p-1" : "space-y-2 p-4"}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate font-medium" title={match.title}>
              {match.title}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">{item.name}</p>
          </div>
          <Badge variant="outline" className="shrink-0 font-mono tabular-nums">
            {match.similarity == null
              ? "No score"
              : `${(match.similarity * 100).toFixed(1)}% est.`}
          </Badge>
        </div>
        <p className="font-mono text-xs text-muted-foreground">
          Episode {match.episode ?? "—"} · {readableTime(match.seconds)}
        </p>
        <p className="text-xs text-muted-foreground">
          Similarity is an estimate, not a confirmed identification.
        </p>
        <div className="flex justify-between gap-2 border-t border-border pt-2">
          <Button size="sm" variant="ghost" onClick={onCopyTitle}>
            Copy title
          </Button>
          <Button size="sm" variant="ghost" onClick={onSelectItem}>
            Details
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
