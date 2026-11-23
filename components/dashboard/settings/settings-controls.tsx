"use client";

import { Label } from "@/components/ui/label";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import {
  type Preferences,
  type PreferenceUpdater,
} from "@/components/dashboard/dashboard-types";
import { SelectPreference } from "@/components/dashboard/settings/select-preference";

type SettingsControlsProps = {
  preferences: Preferences;
  updatePreference: PreferenceUpdater;
};

export function SettingsControls({
  preferences,
  updatePreference,
}: SettingsControlsProps) {
  const applyAdultThreshold = !preferences.noAdultThreshold;

  return (
    <div className="space-y-7">
      <section aria-labelledby="settings-results-heading" className="space-y-3">
        <h3 id="settings-results-heading" className="text-sm font-semibold">
          Results
        </h3>
        <div className="space-y-4">
          <SegmentedControl
            label="Candidates per frame"
            value={preferences.candidates}
            values={["1", "3", "5", "10"]}
            onChange={(value) => updatePreference("candidates", value)}
          />
          <SegmentedControl
            label="Candidate mode"
            value={preferences.matchmode}
            values={["scenes", "unique"]}
            labels={["All scenes", "Unique titles"]}
            onChange={(value) => updatePreference("matchmode", value)}
          />
          <SegmentedControl
            label="Sort matches by"
            value={preferences.nsfw}
            values={["similarity", "adult"]}
            labels={["Similarity first", "Adult-tagged first"]}
            description="Adult-tagged results move ahead when they meet the minimum similarity."
            onChange={(value) => updatePreference("nsfw", value)}
          />
          <SegmentedControl
            label="Results layout"
            value={preferences.viewmode}
            values={["list", "gallery", "compact", "poster"]}
            labels={["Frame list", "Gallery", "Compact", "Poster"]}
            onChange={(value) => updatePreference("viewmode", value)}
          />
        </div>
      </section>

      <details className="border-t border-border pt-5">
        <summary className="cursor-pointer font-semibold focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Advanced search & image settings
        </summary>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          Adjust request pacing, result filtering, and image compression.
        </p>
        <div className="mt-5 space-y-7">
          <section
            aria-labelledby="settings-search-heading"
            className="space-y-3"
          >
            <h3 id="settings-search-heading" className="text-sm font-semibold">
              Search & filtering
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectPreference
                label="Searches at once"
                value={String(preferences.parallel)}
                options={["1", "2", "3", "4"].map((value) => ({
                  value,
                  label: `${value} ${value === "1" ? "search" : "searches"}`,
                }))}
                description="More searches can speed up a batch, but may hit service rate limits."
                onChange={(value) => updatePreference("parallel", Number(value))}
              />
              <SelectPreference
                label="Delay between searches"
                value={String(preferences.spacing)}
                options={[
                  { value: "2500", label: "2.5 seconds" },
                  { value: "5000", label: "5 seconds" },
                  { value: "7500", label: "7.5 seconds" },
                  { value: "10000", label: "10 seconds" },
                ]}
                description="Longer delays slow batches but may help avoid rate limits."
                onChange={(value) => updatePreference("spacing", Number(value))}
              />
              <SelectPreference
                label="Minimum similarity for adult-tagged results"
                value={String(preferences.adultmin)}
                options={[
                  { value: "0.8", label: "80%" },
                  { value: "0.85", label: "85%" },
                  { value: "0.9", label: "90%" },
                ]}
                description="Adult-tagged matches below this score stay in the usual similarity order."
                disabled={!applyAdultThreshold}
                onChange={(value) => updatePreference("adultmin", Number(value))}
              />
              <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3 sm:col-span-2">
                <div className="space-y-1">
                  <Label htmlFor="apply-adult-threshold">
                    Use minimum similarity for adult-tagged results
                  </Label>
                  <p
                    id="apply-adult-threshold-description"
                    className="text-xs leading-5 text-muted-foreground"
                  >
                    When enabled, adult-tagged matches below the selected score
                    are not moved ahead of other results.
                  </p>
                </div>
                <Switch
                  id="apply-adult-threshold"
                  aria-describedby="apply-adult-threshold-description"
                  checked={applyAdultThreshold}
                  onCheckedChange={(checked) =>
                    updatePreference("noAdultThreshold", !checked)
                  }
                />
              </div>
            </div>
          </section>

          <section
            aria-labelledby="settings-image-heading"
            className="space-y-3 border-t border-border pt-5"
          >
            <h3 id="settings-image-heading" className="text-sm font-semibold">
              Image preparation
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectPreference
                label="Upload size limit"
                value={String(preferences.maxupload)}
                options={[
                  { value: "0", label: "512 KB" },
                  { value: "1", label: "1 MB" },
                  { value: "2", label: "2 MB" },
                  { value: "3", label: "4 MB" },
                ]}
                description="Images are compressed locally before upload."
                onChange={(value) => updatePreference("maxupload", Number(value))}
              />
              <SelectPreference
                label="Maximum image dimension"
                value={String(preferences.maxdimension)}
                options={[
                  { value: "960", label: "960 px" },
                  { value: "1280", label: "1280 px" },
                  { value: "1600", label: "1600 px" },
                ]}
                description="Larger images are resized before upload."
                onChange={(value) => updatePreference("maxdimension", Number(value))}
              />
            </div>
          </section>
        </div>
      </details>
    </div>
  );
}
