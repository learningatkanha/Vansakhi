import { PageHeader } from "@/components/ui";
import type { SpeciesMatch } from "@/lib/gbif";
import { AddForm } from "./add-form";
import { getCurrentMember } from "@/lib/auth";
import { isReviewerRole } from "@/lib/id-status";
import { speciesFromJson } from "@/lib/species-rows";
import { BackButton } from "@/components/back-button";

/** A name handed over from the Explore page (?species=<json>), checked before use. */
function parseSpecies(raw: string | string[] | undefined): SpeciesMatch | null {
  if (typeof raw !== "string") return null;
  try {
    return speciesFromJson(JSON.parse(raw));
  } catch {
    return null;
  }
}

export default async function AddPage({ searchParams }: PageProps<"/add">) {
  const [{ species }, member] = await Promise.all([searchParams, getCurrentMember()]);
  return (
    <>
      <BackButton fallback="/" className="mb-4" />
      <PageHeader title="Add observation" />
      <AddForm startSpecies={parseSpecies(species)} reviewer={isReviewerRole(member.role)} draftKey={`add-sighting:${member.id}`} />
    </>
  );
}
