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
import { monthOf, SEASONS, seasonOf, timeOfDayOf } from "@/lib/when";
import {
  ANIMAL_LIFE_STAGES,
  CONDITIONS,
  EMPTY_DETAILS,
  GROWTH_STAGES,
  PHENOLOGY,
  SEXES,
  WEATHER,
  FUNGUS_STAGES,
  SUBSTRATES,
  GROWTH_FORMS,
  detailsForKind,
  hasDetails,
  isFungusKind,
  isPlantKind,
  type Details,
} from "@/lib/detail-fields";
import { ChoiceSelect, MultiSelect } from "@/components/choice-fields";
import { draftPreviews, saveObservation, type ObservationInput, type SaveState } from "./actions";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { clearDraft, draftTime, loadDraft, saveDraft } from "@/lib/draft";

/** "2026-11-14T07:42" in the browser's own time zone, for a datetime-local input. */
function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}


/** What a new sighting's draft keeps on the device: everything typed or chosen, and files already uploaded. */
type SightingDraft = {
  species: SpeciesMatch | null;
  speciesGuess: string;
  ownName: string;
  ownTouched: boolean;
  kind: Kind | "";
  kindTouched: boolean;
  medicinal: boolean;
  sure: boolean | null;
  when: string;
  place: PlaceMatch | null;
  count: string;
  notes: string;
  details: Details;
  heardOnly: boolean;
  media: Omit<UploadItem, "id" | "previewUrl" | "status" | "progress" | "error" | "warning">[];
  calls: { key: string; mime: string; size: number }[];
};

/** A saved sighting, for the edit page. */
export type ObservationInitial = {
  id: string;
  species: SpeciesMatch | null;
  speciesGuess: string; // text to start the species search box with
  ownName: string; // the person's own name for it: shown on the sighting, with or without a species
  kind: Kind | null; // "What is it?"
  medicinal: boolean; // a plant or tree with medicinal value
  sure: boolean | null; // null = the sighting has no name yet
  observedAt: string; // ISO
  place: PlaceMatch | null;
  count: number | null;
  notes: string;
  details: Details;
  media: UploadItem[]; // photos and videos
  calls: CallItem[]; // recordings of calls and sounds
  heardOnly: boolean; // heard but not seen
};

export function AddForm({
  initial,
  startSpecies,
  reviewer = false,
  draftKey,
}: {
  initial?: ObservationInitial;
  startSpecies?: SpeciesMatch | null;
  reviewer?: boolean;
  draftKey?: string; // new sightings only: where this person's unsaved sighting is kept on the device
}) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveObservation, {});
  const [media, setMedia] = useState<UploadItem[]>(initial?.media ?? []);
  const [calls, setCalls] = useState<CallItem[]>(initial?.calls ?? []);
  const [callsBusy, setCallsBusy] = useState(false);
  const [heardOnly, setHeardOnly] = useState(initial?.heardOnly ?? false);
  const callsRef = useRef<HTMLDivElement>(null);
  const [showCalls, setShowCalls] = useState((initial?.calls.length ?? 0) > 0 || (initial?.heardOnly ?? false));
  const [species, setSpecies] = useState<SpeciesMatch | null>(initial?.species ?? startSpecies ?? null);
  const [speciesGuess, setSpeciesGuess] = useState(initial?.speciesGuess ?? "");
  const [sure, setSure] = useState<boolean | null>(initial?.sure ?? null);
  const [ownName, setOwnName] = useState(initial?.ownName ?? "");
  const [kind, setKind] = useState<Kind | "">(initial?.kind ?? "");
  const [kindTouched, setKindTouched] = useState(Boolean(initial?.kind));
  const [medicinal, setMedicinal] = useState(initial?.medicinal ?? false);
  // "Name to show" is always there. While it hasn't been typed in, it follows what's typed in the search box, so a
  // name that isn't picked from the list is kept as the person's own name.
  const [ownTouched, setOwnTouched] = useState(Boolean(initial?.ownName));
  // For a typed name that isn't picked, the closest species is offered as a suggestion, never attached by itself.
  const [match, setMatch] = useState<{ for: string; species: SpeciesMatch | null } | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const typed = speciesGuess.trim();
  useEffect(() => {
    if (species || typed.length < 3) return;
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
  }, [typed, species]);
  const suggestion = !species && match?.for === typed && dismissed !== typed ? match.species : null;
  const sameName = (a: string, b: string | null) => !!b && a.toLowerCase() === b.toLowerCase();
  // The name shown on the sighting: your own wording, unless it simply repeats the species' name.
  const own = ownName.trim();
  const nameToSave = species && sameName(own, species.commonName) ? "" : own;
  const autoKind = species ? kindOfGroup(species.group) : null;
  const kindValue: Kind | "" = kindTouched ? kind : (autoKind ?? kind);
  const named = Boolean(species || nameToSave);
  const [place, setPlace] = useState<PlaceMatch | null>(initial?.place ?? null);
  const [placeNote, setPlaceNote] = useState<string | null>(null);
  const [when, setWhen] = useState(() => toLocalInput(initial ? new Date(initial.observedAt) : new Date()));
  const [count, setCount] = useState(initial?.count ? String(initial.count) : "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [details, setDetails] = useState<Details>(initial?.details ?? EMPTY_DETAILS);
  const [showDetails, setShowDetails] = useState(() => hasDetails(initial?.details ?? EMPTY_DETAILS));
  const setDetail = <K extends keyof Details>(key: K, value: Details[K]) => setDetails((d) => ({ ...d, [key]: value }));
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
    species,
    speciesGuess: nameToSave,
    kind: kindValue || null,
    medicinal: (kindValue === "plants" || kindValue === "trees") && medicinal,
    sure: sure === true,
    observedAt: whenIso,
    place,
    count: count ? Number(count) : null,
    notes,
    details: detailsForKind(details, kindValue),
    media: [
      ...media
        .filter((m) => m.status === "done" && m.key)
        .map((m) => ({ key: m.key!, kind: m.kind, mime: m.mime, size: m.size, takenAt: m.takenAt, lat: m.lat, lng: m.lng, mediaId: m.mediaId, flagged: m.flagged, thumbKey: m.thumbKey })),
      ...calls.map((c) => ({ key: c.key, kind: "audio" as const, mime: c.mime, size: c.size, mediaId: c.mediaId })),
    ],
    heardOnly,
  };

  // Unsaved work: ask before leaving, and (for a new sighting) keep a draft on this device.
  const [interacted, setInteracted] = useState(false);
  useLeaveWarning(interacted);
  const [offer, setOffer] = useState<(SightingDraft & { savedAt: string }) | null>(null);
  const [restoredMedia, setRestoredMedia] = useState<UploadItem[] | null>(null);
  const [round, setRound] = useState(0); // remounts the uploader and species box after a draft is restored
  useEffect(() => {
    if (!draftKey) return;
    const d = loadDraft<SightingDraft>(draftKey);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the device after the page loads
    if (d) setOffer(d);
  }, [draftKey]);
  const doneMedia = media.filter((m) => m.status === "done" && m.key);
  const hasWork =
    doneMedia.length > 0 || calls.length > 0 || Boolean(species || speciesGuess.trim() || ownName.trim() || notes.trim() || count) || hasDetails(details) || heardOnly;
  useEffect(() => {
    // Don't overwrite an older draft while its "Continue it / Start fresh" question is still showing.
    if (!draftKey || offer || !interacted) return;
    const t = setTimeout(() => {
      if (!hasWork) return clearDraft(draftKey);
      saveDraft<SightingDraft>(draftKey, {
        species, speciesGuess, ownName, ownTouched, kind, kindTouched, medicinal, sure, when, place, count, notes, details, heardOnly,
        media: doneMedia.map(({ name, kind, key, mime, size, takenAt, lat, lng, flagged, thumbKey }) => ({ name, kind, key, mime, size, takenAt, lat, lng, flagged, thumbKey })),
        calls: calls.map((c) => ({ key: c.key, mime: c.mime, size: c.size })),
      });
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, offer, interacted, media, calls, species, speciesGuess, ownName, ownTouched, kind, kindTouched, medicinal, sure, when, place, count, notes, details, heardOnly, state]);

  async function continueDraft(d: SightingDraft) {
    setOffer(null);
    setInteracted(true);
    const keys = [...d.media.map((m) => m.thumbKey ?? m.key!), ...d.calls.map((c) => c.key)];
    const urls = keys.length ? await draftPreviews(keys).catch(() => ({}) as Record<string, string>) : ({} as Record<string, string>);
    const items: UploadItem[] = d.media.map((m) => ({ ...m, id: crypto.randomUUID(), previewUrl: urls[m.thumbKey ?? m.key!] ?? "", status: "done", progress: 100 }));
    touched.current = { when: true, place: true };
    setRestoredMedia(items);
    setMedia(items);
    setCalls(d.calls.map((c) => ({ ...c, url: urls[c.key] ?? "" })));
    if (d.calls.length || d.heardOnly) setShowCalls(true);
    setSpecies(d.species);
    setSpeciesGuess(d.speciesGuess);
    setOwnName(d.ownName);
    setOwnTouched(d.ownTouched);
    setKind(d.kind);
    setKindTouched(d.kindTouched);
    setMedicinal(d.medicinal);
    setSure(d.sure);
    setWhen(d.when);
    setPlace(d.place);
    setCount(d.count);
    setNotes(d.notes);
    setDetails(d.details);
    if (hasDetails(d.details)) setShowDetails(true);
    setHeardOnly(d.heardOnly);
    setRound((r) => r + 1);
  }

  const submitDisabled = pending || uploading || (named && sure === null);
  const submitLabel = uploading ? "Waiting for uploads…" : pending ? "Saving…" : initial ? "Save changes" : "Save observation";

  return (
    <form
      action={action}
      onChange={() => setInteracted(true)}
      onSubmit={() => draftKey && clearDraft(draftKey)}
    >
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <Card className="max-w-2xl space-y-6">
        {offer && (
          <div className="rounded-lg border border-forest-600 bg-forest-50 p-3 text-sm">
            <p className="font-medium text-forest-800">
              You have an unsaved sighting from {draftTime(offer.savedAt)}
              {offer.media.length + offer.calls.length > 0 &&
                ` (${offer.media.length + offer.calls.length} file${offer.media.length + offer.calls.length === 1 ? "" : "s"} already uploaded)`}
              .
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" onClick={() => void continueDraft(offer)}>
                Continue it
              </Button>
              <Button
                type="button"
                variant="quiet"
                onClick={() => {
                  if (draftKey) clearDraft(draftKey);
                  setOffer(null);
                }}
              >
                Start fresh
              </Button>
            </div>
          </div>
        )}
        {/* Save at the top too, so a long form doesn't need scrolling to the end. */}
        <div className="flex justify-end">
          <Button type="submit" disabled={submitDisabled} className="h-9 px-4">
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
        <MediaUploader
          key={round}
          onChange={(items) => {
            setInteracted(true);
            onMediaChange(items);
          }}
          initial={restoredMedia ?? initial?.media}
          extraButton={
            <button
              type="button"
              onClick={() => {
                setShowCalls(true);
                // Bring the sounds box into view, also when it's already open.
                setTimeout(() => callsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
              }}
              className="inline-flex h-9 cursor-pointer items-center rounded-full border border-line bg-paper px-4 text-sm font-medium hover:bg-wash"
            >
              🎙️ Record a sound
            </button>
          }
        />

        {/* Calls and sounds: a bird's call, a frog, a barking deer. Optional, so folded away until wanted. */}
        {showCalls && (
          <div ref={callsRef}>
            <p className="mb-1.5 text-sm font-medium">
              Calls and sounds <span className="font-normal text-muted">(optional)</span>
            </p>
            <CallsInput
              calls={calls}
              onChange={(c) => {
                setInteracted(true);
                setCalls(c);
              }}
              onBusy={setCallsBusy}
            />
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={heardOnly} onChange={(e) => setHeardOnly(e.target.checked)} className="h-4 w-4 accent-forest-600" />
              Heard only, not seen
            </label>
          </div>
        )}

        <div>
          <Label htmlFor="species">Species</Label>
          <SpeciesSearch
            key={round}
            value={species}
            onSelect={(s) => {
              setSpecies(s);
              // Picking from the list: the search words were a search, not a name, unless typed in on purpose.
              if (!ownTouched) setOwnName("");
            }}
            onQueryChange={(q) => {
              setSpeciesGuess(q);
              if (!ownTouched) setOwnName(q);
            }}
            initialQuery={round ? speciesGuess : initial?.speciesGuess}
          />
          {!species && typed.length >= 3 && suggestion && (
            <div className="mt-2 rounded-lg border border-forest-100 bg-forest-50 p-3 text-sm">
              <p>
                Closest match: <strong>{suggestion.commonName ?? suggestion.scientificName}</strong>,{" "}
                <em className="font-serif">{suggestion.scientificName}</em>
                {suggestion.rank !== "species" ? ` (${suggestion.rank})` : ""}. Is that it?
              </p>
              <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setSpecies(suggestion);
                    if (!ownTouched) {
                      // Keep the person's wording as the name, unless it's just the species' own name.
                      setOwnName(sameName(typed, suggestion.commonName) ? "" : typed);
                      setOwnTouched(true);
                    }
                  }}
                  className="font-medium text-forest-700 hover:underline"
                >
                  Yes, use it
                </button>
                <button type="button" onClick={() => setDismissed(typed)} className="font-medium text-forest-700 hover:underline">
                  No, keep just my name
                </button>
              </p>
            </div>
          )}
          {!typed && !species && (
            <p className="mt-1.5 text-xs text-muted">No idea? Leave it, and the team can help identify it.</p>
          )}
          <div className="mt-3">
            <Label htmlFor="own-name">Name to show{species ? " (optional)" : ""}</Label>
            <Input
              id="own-name"
              value={ownName}
              maxLength={200}
              onChange={(e) => {
                setOwnName(e.target.value);
                setOwnTouched(true);
              }}
              placeholder={species ? (species.commonName ?? species.scientificName) : "What you think it is, in your words"}
            />
            <p className="mt-1 text-xs text-muted">
              {species
                ? "Your own or a local name, if you like. The species is always shown with it."
                : "Your name for it, even a guess: saved as it is. Pick from the list above only if it's right."}
            </p>
          </div>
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
                <div className="sm:col-span-2 grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <div>
                    <p className="mb-1.5 text-sm font-medium">Month</p>
                    <p className="rounded-lg bg-wash px-3 py-2 text-sm">{monthOf(whenIso)}</p>
                  </div>
                  <div>
                    <p className="mb-1.5 text-sm font-medium">Time of day</p>
                    <p className="rounded-lg bg-wash px-3 py-2 text-sm">{timeOfDayOf(whenIso)}</p>
                  </div>
                  <div>
                    <label htmlFor="season" className="mb-1.5 block text-sm font-medium">
                      Season
                    </label>
                    <select
                      id="season"
                      value={details.season || seasonOf(whenIso)}
                      onChange={(e) => setDetail("season", e.target.value === seasonOf(whenIso) ? "" : e.target.value)}
                      className="h-9 w-full rounded-lg border border-line bg-paper px-2 text-sm outline-none focus:border-forest-600"
                    >
                      {SEASONS.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <p className="col-span-2 -mt-2 text-xs text-muted sm:col-span-3">
                    Filled in from the date and time above. Change the season if this year was different.
                  </p>
                </div>
              )}
              {isPlantKind(kindValue) ? (
                <>
                  <ChoiceSelect id="life_stage" label="Growth stage" choices={GROWTH_STAGES} value={details.life_stage} onChange={(v) => setDetail("life_stage", v)} />
                  <MultiSelect id="weather" label="Weather" choices={WEATHER} value={details.weather} onChange={(v) => setDetail("weather", v)} />
                  <div className="sm:col-span-2">
                    <MultiSelect id="phenology" label="Flowering and fruiting" choices={PHENOLOGY} value={details.phenology} onChange={(v) => setDetail("phenology", v)} />
                  </div>
                  <div className="sm:col-span-2">
                    <MultiSelect id="condition" label="Condition" choices={CONDITIONS} value={details.condition} onChange={(v) => setDetail("condition", v)} />
                  </div>
                  <div>
                    <Label htmlFor="height_m">Height (metres)</Label>
                    <Input id="height_m" type="number" inputMode="decimal" min="0.1" max="150" step="0.1" value={details.height_m} onChange={(e) => setDetail("height_m", e.target.value)} placeholder="about 12" />
                  </div>
                  {kindValue === "trees" && (
                    <div>
                      <Label htmlFor="girth_cm">Girth at chest height (cm)</Label>
                      <Input id="girth_cm" type="number" inputMode="decimal" min="1" max="3000" step="1" value={details.girth_cm} onChange={(e) => setDetail("girth_cm", e.target.value)} placeholder="about 180" />
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <Label htmlFor="visitors">Visitors</Label>
                    <Input id="visitors" value={details.visitors} maxLength={500} onChange={(e) => setDetail("visitors", e.target.value)} placeholder="bees on the flowers, langurs eating the fruit…" />
                  </div>
                </>
              ) : isFungusKind(kindValue) ? (
                <>
                  <ChoiceSelect id="life_stage" label="Growth stage" choices={FUNGUS_STAGES} value={details.life_stage} onChange={(v) => setDetail("life_stage", v)} />
                  <ChoiceSelect id="growth_form" label="Growth form" choices={GROWTH_FORMS} value={details.growth_form} onChange={(v) => setDetail("growth_form", v)} />
                  <div className="sm:col-span-2">
                    <MultiSelect id="substrate" label="Growing on" choices={SUBSTRATES} value={details.substrate} onChange={(v) => setDetail("substrate", v)} />
                  </div>
                  <div>
                    <Label htmlFor="cap_cm">Cap width (cm)</Label>
                    <Input id="cap_cm" type="number" inputMode="decimal" min="0.1" max="300" step="0.1" value={details.cap_cm} onChange={(e) => setDetail("cap_cm", e.target.value)} placeholder="about 8" />
                  </div>
                  <div>
                    <Label htmlFor="height_cm">Height (cm)</Label>
                    <Input id="height_cm" type="number" inputMode="decimal" min="0.1" max="300" step="0.1" value={details.height_cm} onChange={(e) => setDetail("height_cm", e.target.value)} placeholder="about 5" />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="host">Host tree</Label>
                    <Input id="host" value={details.host} maxLength={200} onChange={(e) => setDetail("host", e.target.value)} placeholder="sal, teak… if it grows on a tree or log" />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="texture">Texture and smell</Label>
                    <Input id="texture" value={details.texture} maxLength={300} onChange={(e) => setDetail("texture", e.target.value)} placeholder="hard and woody, slimy, spongy; smells of…" />
                  </div>
                  <MultiSelect id="weather" label="Weather" choices={WEATHER} value={details.weather} onChange={(v) => setDetail("weather", v)} />
                </>
              ) : (
                <>
                  <ChoiceSelect id="life_stage" label="Life stage" choices={ANIMAL_LIFE_STAGES} value={details.life_stage} onChange={(v) => setDetail("life_stage", v)} />
                  <ChoiceSelect id="sex" label="Sex" choices={SEXES} value={details.sex} onChange={(v) => setDetail("sex", v)} />
                  <MultiSelect id="weather" label="Weather" choices={WEATHER} value={details.weather} onChange={(v) => setDetail("weather", v)} />
                  <div className="sm:col-span-2">
                    <Label htmlFor="behaviour">Behaviour</Label>
                    <Input id="behaviour" value={details.behaviour} maxLength={500} onChange={(e) => setDetail("behaviour", e.target.value)} placeholder="grazing, calling, crossing road…" />
                  </div>
                </>
              )}
              <div className="sm:col-span-2">
                <Label htmlFor="habitat">Habitat</Label>
                <Input id="habitat" value={details.habitat} maxLength={500} onChange={(e) => setDetail("habitat", e.target.value)} placeholder="sal forest, meadow, stream bank…" />
              </div>
            </div>
          )}
        </div>

        {state.error && <p className="text-sm text-red-700">{state.error}</p>}
        {failed && <p className="text-sm text-amber-800">Some uploads failed. Remove them (✕) or try adding them again.</p>}

        {named && sure === null && (
          <p className="text-sm text-amber-800">Please choose &ldquo;I&apos;m sure&rdquo; or &ldquo;Not sure&rdquo; for the species.</p>
        )}
        <Button type="submit" disabled={submitDisabled} className="w-full">
          {submitLabel}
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
