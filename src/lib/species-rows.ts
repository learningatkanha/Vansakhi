import "server-only";
import { createClient } from "@/lib/supabase/server";
import { hindiNameFor, type SpeciesMatch } from "@/lib/gbif";
import { isNameRank } from "@/lib/inat-taxa";
import { taxaWithTrees, taxonColumns } from "@/lib/inat-tree";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The name's row id (species, genus, … family), adding it to the species table first if it's new. */
export async function speciesRowId(supabase: Supabase, s: SpeciesMatch) {
  const find = async () => {
    if (s.inatId) {
      const { data } = await supabase.from("species").select("id").eq("inat_id", s.inatId).maybeSingle();
      if (data) return data.id as number;
    }
    if (s.gbifKey) {
      const { data } = await supabase.from("species").select("id").eq("gbif_key", s.gbifKey).maybeSingle();
      if (data) return data.id as number;
    }
    return null;
  };
  const known = await find();
  if (known) return known;

  // New to the app: look up its family tree, and a Hindi name once, since the search doesn't bring them.
  const [tree, hindiName] = await Promise.all([
    s.inatId ? taxaWithTrees([s.inatId]).then((m) => m.get(s.inatId!)) : Promise.resolve(undefined),
    s.hindiName ? Promise.resolve(s.hindiName) : s.gbifKey ? hindiNameFor(s.gbifKey) : Promise.resolve(null),
  ]);
  const { error } = await supabase.from("species").insert({
    gbif_key: s.gbifKey,
    scientific_name: s.scientificName,
    common_name: s.commonName,
    hindi_name: hindiName,
    group_name: s.group,
    ...(tree ? taxonColumns(tree) : { inat_id: s.inatId, rank: s.rank }),
  });
  // Someone else may have added it a moment ago; either way, look it up again.
  if (error && error.code !== "23505") console.error("species insert:", error.message);
  return find();
}

/** A name chosen in the search box, sent as JSON in a form; null if it's missing or malformed. */
export function speciesFromForm(value: FormDataEntryValue | null): SpeciesMatch | null {
  try {
    return speciesFromJson(JSON.parse(String(value ?? "")));
  } catch {
    return null;
  }
}

/** Checks a name that came from the browser. It needs a scientific name and a GBIF or iNaturalist number. */
export function speciesFromJson(s: unknown): SpeciesMatch | null {
  if (!s || typeof s !== "object") return null;
  const o = s as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null);
  const gbifKey = num(o.gbifKey);
  const inatId = num(o.inatId);
  const scientificName = text(o.scientificName);
  if (!scientificName || (!gbifKey && !inatId)) return null;
  return {
    gbifKey,
    inatId,
    rank: isNameRank(o.rank) ? o.rank : "species",
    scientificName,
    commonName: text(o.commonName),
    hindiName: text(o.hindiName),
    group: text(o.group),
  };
}
