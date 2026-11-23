export type Match = {
  title: string;
  episode: string | number | null;
  seconds: number | null;
  similarity: number | null;
  preview: string | null;
  anilistId?: string | number | null;
  adult?: boolean | null;
  rank?: number;
  original?: number;
};

export type ItemState =
  | "ready"
  | "preparing"
  | "prepared"
  | "searching"
  | "done"
  | "error"
  | "stopped";

export type FrameItem = {
  id: string;
  file: Blob;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  hash?: string;
  url: string;
  state: ItemState;
  matches: Match[];
  message: string;
};

export type Preferences = {
  candidates: string;
  viewmode: string;
  matchmode: string;
  nsfw: string;
  adultmin: number;
  noAdultThreshold: boolean;
  parallel: number;
  spacing: number;
  maxupload: number;
  maxdimension: number;
};

export type PreferenceUpdater = (
  key: keyof Preferences,
  value: Preferences[keyof Preferences],
) => void;

export type SearchProgress = {
  preparation: number;
  search: number;
  total: number;
};

export const DEFAULT_PREFERENCES: Preferences = {
  candidates: "3",
  viewmode: "list",
  matchmode: "scenes",
  nsfw: "similarity",
  adultmin: 0.85,
  noAdultThreshold: false,
  parallel: 1,
  spacing: 10000,
  maxupload: 1,
  maxdimension: 1280,
};

export const INITIAL_PROGRESS: SearchProgress = {
  preparation: 0,
  search: 0,
  total: 0,
};
