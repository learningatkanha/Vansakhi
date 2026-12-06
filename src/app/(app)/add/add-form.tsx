"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button, Card, Input, Label } from "@/components/ui";
import { PlaceSearch } from "@/components/place-search";
import { SpeciesSearch } from "@/components/species-search";
import { SureChoice } from "@/components/sure-choice";
import { MediaUploader, type UploadItem } from "@/components/media-uploader";
import { CallsInput, type CallItem } from "@/components/calls-input";
import type { SpeciesMatch } from "@/lib/gbif";
import { KIND_CHOICES, kindOfGroup, type Kind } from "@/lib/categories";
import type { PlaceMatch } from "@/lib/places";
import { monthOf, timeOfDayOf, WEATHER_CHOICES } from "@/lib/when";
import { saveObservation, type ObservationInput, type SaveState } from "./actions";

/** "2026-11-14T07:42" in the browser's own time zone, for a datetime-local input. */
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const DETAIL_FIELDS = [
  { name: "life_stage", label: "Life stage", placeholder: "adult, juvenile, flowering…" },
  { name: "sex", label: "Sex", placeholder: "male, female, unknown" },
  { name: "behaviour", label: "Behaviour", placeholder: "grazing, calling, crossing road…" },
  { name: "habitat", label: "Habitat", placeholder: "sal forest, meadow, stream bank…" },
  { name: "weather", label: "Weather", placeholder: "clear, misty, light rain…" },
] as const;

/** A saved sighting, for the edit page. */
export type ObservationInitial = {
  id: string;
  species: SpeciesMatch | null;
  speciesGuess: string; // text in the species box when no species is attached
  ownName: string; // the person's own name for it, shown alongside an attached species
  kind: Kind | null; // "What is it?"
  medicinal: boolean; // a plant or tree with medicinal value
  sure: boolean | null; // null = the sighting has no name yet
  observedAt: string; // ISO
  place: PlaceMatch | null;
  count: number | null;
  notes: string;
  details: Record<string, string>;
  media: UploadItem[]; // photos and videos
  calls: CallItem[]; // recordings of calls and sounds
  heardOnly: boolean; // heard but not seen
};

export function AddForm({
  initial,
  startSpecies,
  reviewer = false,
}: {
  initial?: ObservationInitial;
  startSpecies?: SpeciesMatch | null;
  reviewer?: boolean;
}) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveObservation, {});
  const [media, setMedia] = useState<UploadItem[]>(initial?.media ?? []);
  const [calls, setCalls] = useState<CallItem[]>(initial?.calls ?? []);
  const [callsBusy, setCallsBusy] = useState(false);
  const [heardOnly, setHeardOnly] = useState(initial?.heardOnly ?? false);
  const [showCalls, setShowCalls] = useState((initial?.calls.length ?? 0) > 0 || (initial?.heardOnly ?? false));
  const [species, setSpecies] = useState<SpeciesMatch | null>(initial?.species ?? startSpecies ?? null);
  const [speciesGuess, setSpeciesGuess] = useState(initial?.speciesGuess ?? "");
  const [sure, setSure] = useState<boolean | null>(initial?.sure ?? null);
  const [ownName, setOwnName] = useState(initial?.ownName ?? "");
  const [kind, setKind] = useState<Kind | "">(initial?.kind ?? "");
  const [kindTouched, setKindTouched] = useState(Boolean(initial?.kind));
  const [medicinal, setMedicinal] = useState(initial?.medicinal ?? false);
  // A typed name that wasn't picked from the list is matched to the closest species (shown before saving).
  const [match, setMatch] = useState<{ for: string; species: SpeciesMatch | null } | null>(null);
  const [keepOwn, setKeepOwn] = useState(false);
  const [notThis, setNotThis] = useState(false);
  const typed = speciesGuess.trim();
  useEffect(() => {
    if (species || keepOwn || typed.length < 3) return;
    let live = true;
    const t = setTimeout(() => {
      fetch(`/api/species?q=${encodeURIComponent(typed)}`)
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d: { results?: SpeciesMatch[] }) => live && setMatch({ for: typed, species: d.results?.[0] ?? null }))
        .catch(() => live && setMatch({ for: typed, species: null }));
    }, 500);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [typed, species, keepOwn]);
  const matched = !species && !keepOwn && match?.for === typed ? match.species : null;
  const effectiveSpecies = species ?? matched;
  const sameName = (a: string, b: string | null) => !!b && a.toLowerCase() === b.toLowerCase();
  // The name shown on the sighting: your own wording, unless it simply repeats the species' name.
  const nameToSave = species ? ownName.trim() : typed && !(matched && sameName(typed, matched.commonName)) ? typed : "";
  const autoKind = effectiveSpecies ? kindOfGroup(effectiveSpecies.group) : null;
  const kindValue: Kind | "" = kindTouched ? kind : (autoKind ?? kind);
  const named = Boolean(effectiveSpecies || nameToSave);
  const [place, setPlace] = useState<PlaceMatch | null>(initial?.place ?? null);
  const [placeNote, setPlaceNote] = useState<string | null>(null);
  const [when, setWhen] = useState(() => toLocalInput(initial ? new Date(initial.observedAt) : new Date()));
  const [count, setCount] = useState(initial?.count ? String(initial.count) : "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [details, setDetails] = useState<Record<string, string>>(initial?.details ?? {});
  const [showDetails, setShowDetails] = useState(() => Object.values(initial?.details ?? {}).some(Boolean));
  // When editing, never overwrite the saved date or place with a new photo's EXIF data.
  const touched = useRef({ when: !!initial, place: !!initial });

  // Use the first photo's date and GPS, unless the person has already filled those in.
  function onMediaChange(items: UploadItem[]) {
    setMedia(items);
    const withDate = items.find((i) => i.takenAt);
    if (withDate?.takenAt && !touched.current.when) {
      touched.current.when = true;
      setWhen(toLocalInput(new Date(withDate.takenAt)));
    }
    const withGps = items.find((i) => i.lat !== undefined && i.lng !== undefined);
    if (withGps && !touched.current.place) {
      touched.current.place = true;
      const lat = withGps.lat!, lng = withGps.lng!;
      setPlace({ name: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng });
      setPlaceNote("Taken from the photo's location.");
      fetch(`/api/places?lat=${lat}&lng=${lng}`)
        .then((r) => r.json())
        .then((b) => b.results?.[0] && setPlace((cur) => (cur && cur.lat === lat ? b.results[0] : cur)))
        .catch(() => {});
    }
  }

  const uploading = media.some((m) => m.status === "uploading") || callsBusy;
  const failed = media.some((m) => m.status === "error");

  const whenDate = when ? new Date(when) : null;
  const whenIso = whenDate && !isNaN(+whenDate) ? whenDate.toISOString() : "";

  const payload: ObservationInput = {
    id: initial?.id,
    species: effectiveSpecies,
    speciesGuess: nameToSave,
    kind: kindValue || null,
    medicinal: (kindValue === "plants" || kindValue === "trees") && medicinal,
    sure: sure === true,
    observedAt: whenIso,
    place,
    count: count ? Number(count) : null,
    notes,
    details,
    media: [
      ...media
        .filter((m) => m.status === "done" && m.key)
        .map((m) => ({ key: m.key!, kind: m.kind, mime: m.mime, size: m.size, takenAt: m.takenAt, lat: m.lat, lng: m.lng, mediaId: m.mediaId, flagged: m.flagged, thumbKey: m.thumbKey })),
      ...calls.map((c) => ({ key: c.key, kind: "audio" as const, mime: c.mime, size: c.size, mediaId: c.mediaId })),
    ],
    heardOnly,
  };

  return (
    <form action={action}>
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <Card className="max-w-2xl space-y-6">
        <MediaUploader onChange={onMediaChange} initial={initial?.media} />

        {/* Calls and sounds: a bird's call, a frog, a barking deer. Optional, so folded away until wanted. */}
        {showCalls ? (
          <div>
            <p className="mb-1.5 text-sm font-medium">
              Calls and sounds <span className="font-normal text-muted">(optional)</span>
            </p>
            <CallsInput calls={calls} onChange={setCalls} onBusy={setCallsBusy} />
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={heardOnly} onChange={(e) => setHeardOnly(e.target.checked)} className="h-4 w-4 accent-forest-600" />
              Heard only, not seen
            </label>
          </div>
        ) : (
          <button type="button" onClick={() => setShowCalls(true)} className="text-sm font-medium text-forest-700 hover:underline">
            🔊 Add a call or sound
          </button>
        )}

        <div>
          <Label htmlFor="species">Species</Label>
          <SpeciesSearch
            value={species}
            onSelect={(s) => {
              setSpecies(s);
              setKeepOwn(false);
              setNotThis(false);
            }}
            onQueryChange={setSpeciesGuess}
            initialQuery={initial?.speciesGuess}
          />
          {!species && typed && keepOwn && (
            <p className="mt-2 text-sm text-muted">
              Saved with your name only. Choose <em>What is it?</em> below.{" "}
              <button type="button" onClick={() => setKeepOwn(false)} className="font-medium text-forest-700 hover:underline">
                Find the closest species
              </button>
            </p>
          )}
          {!species && typed && !keepOwn && typed.length >= 3 && match?.for !== typed && (
            <p className="mt-2 text-sm text-muted">Looking for the closest species…</p>
          )}
          {!species && typed && !keepOwn && match?.for === typed && (
            <div className="mt-2 rounded-lg border border-forest-100 bg-forest-50 p-3 text-sm">
              {matched ? (
                <>
                  <p>
                    Will be saved as <strong>{typed}</strong>, <em className="font-serif">{matched.scientificName}</em>
                    {matched.rank !== "species" ? ` (${matched.rank})` : ""}
                    {matched.commonName && !sameName(typed, matched.commonName) ? ` (${matched.commonName})` : ""}
                    {autoKind ? `. ${KIND_CHOICES.find((k) => k.key === autoKind)?.label}` : ""}.
                  </p>
                  {notThis ? (
                    <p className="mt-1.5 text-muted">
                      Pick the right species from the list that opens as you type in the box above, or{" "}
                      <button type="button" onClick={() => setKeepOwn(true)} className="font-medium text-forest-700 hover:underline">
                        keep just your name
                      </button>
                      .
                    </p>
                  ) : (
                    <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                      <button type="button" onClick={() => setNotThis(true)} className="font-medium text-forest-700 hover:underline">
                        Not this one?
                      </button>
                      <button type="button" onClick={() => setKeepOwn(true)} className="font-medium text-forest-700 hover:underline">
                        Keep just my name
                      </button>
                    </p>
                  )}
                </>
              ) : (
                <p>No close species found. It will be saved with your name. Choose <em>What is it?</em> below.</p>
              )}
            </div>
          )}
          {!typed && !species && (
            <p className="mt-1.5 text-xs text-muted">No idea? Leave it, and the team can help identify it.</p>
          )}
          {species && (
            <div className="mt-3">
              <Label htmlFor="own-name">Name to show (optional)</Label>
              <Input
                id="own-name"
                value={ownName}
                maxLength={200}
                onChange={(e) => setOwnName(e.target.value)}
                placeholder={species.commonName ?? species.scientificName}
              />
              <p className="mt-1 text-xs text-muted">Your own or a local name. The scientific name is always shown with it.</p>
            </div>
          )}
          <div className="mt-3">
            <Label htmlFor="kind">What is it?</Label>
            <select
              id="kind"
              value={kindValue}
              onChange={(e) => {
                setKind(e.target.value as Kind | "");
                setKindTouched(true);
              }}
              className="h-10 w-full rounded-lg border border-line bg-paper px-3 text-sm sm:w-64"
            >
              <option value="">Choose…</option>
              {KIND_CHOICES.map((k) => (
                <option key={k.key} value={k.key}>
                  {k.label}
                </option>
              ))}
            </select>
            {autoKind && !kindTouched && <p className="mt-1 text-xs text-muted">Filled in from the species. Change it if it&apos;s wrong.</p>}
            {(kindValue === "plants" || kindValue === "trees") && (
              <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={medicinal} onChange={(e) => setMedicinal(e.target.checked)} className="h-4 w-4 accent-forest-700" />
                <span>
                  <span aria-hidden>🌿</span> Has medicinal value
                </span>
              </label>
            )}
          </div>
          {named && (
            <div className="mt-3">
              <SureChoice value={sure} onChange={setSure} reviewer={reviewer} />
            </div>
          )}
        </div>

        <div>
          <Label htmlFor="place">Place</Label>
          <PlaceSearch
            value={place}
            onSelect={(p) => {
              touched.current.place = true;
              setPlace(p);
              setPlaceNote(null);
            }}
          />
          {placeNote && place && <p className="mt-1.5 text-xs text-muted">{placeNote}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <div>
            <Label htmlFor="when">Date and time</Label>
            <Input
              id="when"
              type="datetime-local"
              value={when}
              max={toLocalInput(new Date())}
              onChange={(e) => {
                touched.current.when = true;
                setWhen(e.target.value);
              }}
              required
            />
          </div>
          <div>
            <Label htmlFor="count">How many</Label>
            <Input id="count" type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} placeholder="1" />
          </div>
        </div>

        <div>
          <Label htmlFor="notes">Notes</Label>
          <textarea
            id="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            placeholder="What did you see?"
            className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-forest-600 focus:ring-2 focus:ring-forest-100"
          />
        </div>

        <div>
          <button type="button" onClick={() => setShowDetails(!showDetails)} className="text-sm font-medium text-forest-700 hover:underline">
            {showDetails ? "Hide details ▴" : "More details ▾"}
          </button>
          {showDetails && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {whenIso && (
                <div className="sm:col-span-2 grid grid-cols-2 gap-4">
                  <div>
                    <p className="mb-1.5 text-sm font-medium">Month</p>
                    <p className="rounded-lg bg-wash px-3 py-2 text-sm">{monthOf(whenIso)}</p>
                  </div>
                  <div>
                    <p className="mb-1.5 text-sm font-medium">Time of day</p>
                    <p className="rounded-lg bg-wash px-3 py-2 text-sm">{timeOfDayOf(whenIso)}</p>
                  </div>
                  <p className="col-span-2 -mt-2 text-xs text-muted">Filled in from the date and time above.</p>
                </div>
              )}
              {DETAIL_FIELDS.map((f) => (
                <div key={f.name}>
                  <Label htmlFor={f.name}>{f.label}</Label>
                  <Input
                    id={f.name}
                    value={details[f.name] ?? ""}
                    onChange={(e) => setDetails({ ...details, [f.name]: e.target.value })}
                    placeholder={f.placeholder}
                    list={f.name === "weather" ? "weather-choices" : undefined}
                  />
                </div>
              ))}
              <datalist id="weather-choices">
                {WEATHER_CHOICES.map((w) => (
                  <option key={w} value={w} />
                ))}
              </datalist>
            </div>
          )}
        </div>

        {state.error && <p className="text-sm text-red-700">{state.error}</p>}
        {failed && <p className="text-sm text-amber-800">Some uploads failed. Remove them (✕) or try adding them again.</p>}

        {named && sure === null && (
          <p className="text-sm text-amber-800">Please choose &ldquo;I&apos;m sure&rdquo; or &ldquo;Not sure&rdquo; for the species.</p>
        )}
        <Button type="submit" disabled={pending || uploading || (named && sure === null)} className="w-full">
          {uploading ? "Waiting for uploads…" : pending ? "Saving…" : initial ? "Save changes" : "Save observation"}
        </Button>
        {initial && (
          <Link href={`/observations/${initial.id}`} className="block text-center text-sm text-muted hover:underline">
            Cancel
          </Link>
        )}
      </Card>
    </form>
  );
}
