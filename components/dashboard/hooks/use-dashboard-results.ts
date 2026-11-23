"use client";

import { useCallback, useMemo } from "react";
import { serializeCSV } from "@/src/results/export.js";
import { orderMatches } from "@/src/search/normalize.js";
import {
  type FrameItem,
  type Match,
  type Preferences,
} from "@/components/dashboard/dashboard-types";

type UseDashboardResultsOptions = {
  items: FrameItem[];
  preferences: Preferences;
  announce: (message: string) => void;
};

export function useDashboardResults({
  items,
  preferences,
  announce,
}: UseDashboardResultsOptions) {
  const allTitles = useMemo(
    () => [...new Set(items.flatMap((item) => item.matches.map((match) => match.title)))],
    [items],
  );
  const resultLimit = Number(preferences.candidates);
  const adultThreshold = preferences.noAdultThreshold ? 0 : preferences.adultmin;
  const visibleTitles = useMemo(() => [...new Set(items.flatMap((item) =>
    orderMatches(item.matches, {
      mode: preferences.nsfw,
      unique: preferences.matchmode === "unique",
      adultThreshold,
    }).slice(0, resultLimit).map((match) => match.title),
  ))], [
    adultThreshold,
    items,
    preferences.matchmode,
    preferences.nsfw,
    resultLimit,
  ]);
  const resultsGridClass = preferences.viewmode === "gallery"
    ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    : preferences.viewmode === "compact"
      ? "grid gap-2"
      : preferences.viewmode === "poster"
        ? "grid gap-5 sm:grid-cols-2"
        : "grid gap-4 sm:grid-cols-2";

  const copyTitles = useCallback(async (
    value: string,
    successMessage = "Copied to clipboard.",
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      announce(successMessage);
    } catch {
      announce("Clipboard access is unavailable here.");
    }
  }, [announce]);

  const copySeparately = useCallback(async () => {
    try {
      if (!navigator.clipboard?.write || !window.ClipboardItem) {
        throw new Error("Separate items unavailable");
      }
      await navigator.clipboard.write(allTitles.map((title) => new ClipboardItem({
        "text/plain": new Blob([title], { type: "text/plain" }),
      })));
      announce(`Copied ${allTitles.length} titles separately.`);
    } catch {
      await copyTitles(
        allTitles.join("\n"),
        "Separate clipboard entries aren’t supported here, so titles were copied as a newline-separated list.",
      );
    }
  }, [allTitles, announce, copyTitles]);

  const exportCsv = useCallback(() => {
    const rows: (string | number)[][] = [[
      "Filename",
      "API rank",
      "Anime title",
      "AniList ID",
      "Episode",
      "Timestamp seconds",
      "Similarity estimate (%)",
      "Adult",
      "Status",
    ]];
    for (const item of items) {
      const matches: Partial<Match>[] = item.matches.length
        ? item.matches
        : [{}];
      matches.forEach((match, index) => rows.push([
        item.name,
        index + 1,
        match.title ?? "",
        match.anilistId ?? "",
        match.episode ?? "",
        match.seconds ?? "",
        match.similarity == null ? "" : (match.similarity * 100).toFixed(1),
        match.adult == null ? "Unknown" : match.adult ? "Adult" : "Not adult",
        item.message,
      ]));
    }
    const url = URL.createObjectURL(
      new Blob([serializeCSV(rows)], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "framefinder-results.csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, [items]);

  return {
    allTitles,
    visibleTitles,
    adultThreshold,
    resultsGridClass,
    copyTitles,
    copySeparately,
    exportCsv,
  };
}
