import { PageHeader } from "@/components/ui";
import { getCurrentMember } from "@/lib/auth";
import { toDaySighting } from "@/lib/journal";
import { getObservation } from "@/lib/observations";
import { QuestionForm } from "../question-form";
import { BackButton } from "@/components/back-button";

/** Ask a question. ?obs=<sighting> (one or more) starts with the sightings it's about. */
export default async function NewQuestionPage({ searchParams }: PageProps<"/curiosity/new">) {
  const member = await getCurrentMember();
  const { obs } = await searchParams;
  const ids = [...new Set((Array.isArray(obs) ? obs : [obs]).filter((o): o is string => typeof o === "string" && /^[0-9a-f-]{36}$/i.test(o)))].slice(0, 20);
  const found = await Promise.all(ids.map((id) => getObservation(id).catch(() => null)));
  return (
    <>
      <BackButton fallback="/curiosity" className="mb-4" />
      <PageHeader title="What made you wonder?" />
      <QuestionForm initial={{ question: "", details: "", topics: [], sightings: found.flatMap((s) => (s ? [toDaySighting(s, member.id)] : [])) }} />
    </>
  );
}
