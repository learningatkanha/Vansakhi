import { PageHeader } from "@/components/ui";
import { getCurrentMember } from "@/lib/auth";
import { toDaySighting } from "@/lib/journal";
import { getObservation } from "@/lib/observations";
import { QuestionForm } from "../question-form";

/** Ask a question. ?obs=<sighting> starts with the sighting that raised it. */
export default async function NewQuestionPage({ searchParams }: PageProps<"/curiosity/new">) {
  const member = await getCurrentMember();
  const { obs } = await searchParams;
  const sighting = typeof obs === "string" && /^[0-9a-f-]{36}$/i.test(obs) ? await getObservation(obs).catch(() => null) : null;
  return (
    <>
      <PageHeader title="What made you wonder?" />
      <QuestionForm initial={{ question: "", details: "", topics: [], sightings: sighting ? [toDaySighting(sighting, member.id)] : [] }} />
    </>
  );
}
