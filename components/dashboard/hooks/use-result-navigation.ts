"use client";

import { useEffect, useState } from "react";
import { parseResultHash, resultHash } from "@/src/results/navigation.js";

export function useResultNavigation() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hashInitialized, setHashInitialized] = useState(false);

  useEffect(() => {
    const syncFromHash = () => {
      setSelectedId(parseResultHash(window.location.hash));
      setHashInitialized(true);
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  useEffect(() => {
    if (!hashInitialized) return;
    const currentId = parseResultHash(window.location.hash);
    if (selectedId && currentId !== selectedId) {
      window.location.hash = resultHash(selectedId);
    } else if (!selectedId && currentId) {
      window.location.hash = "";
    }
  }, [hashInitialized, selectedId]);

  return { selectedId, setSelectedId };
}
