import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getCurrentMember } from "@/lib/auth";
import { getQuestion } from "@/lib/curiosity";
import { toDaySighting } from "@/lib/journal";
import { listObservations } from "@/lib/observations";
import { QuestionForm } from "../../question-form";
import { AdminEditingHint } from "@/components/admin-editing-hint";
import { BackButton } from "@/components/back-button";

export default async function EditQuestionPage({ params }: PageProps<"/curiosity/[id]/edit">) {
  const member = await getCurrentMember();
  const { id } = await params;
  const found = await getQuestion(id);
  if (!found) notFound();
  const q = found.question;
  if (q.asker_id !== member.id && member.role !== "admin") redirect(`/curiosity/${id}`);
  const sightings = await listObservations({ ids: q.sightingIds }, 20);
  return (
    <>
      <BackButton fallback={`/curiosity/${q.id}`} className="mb-4" />
      <PageHeader title="Edit question" />
      {q.asker_id !== member.id && <AdminEditingHint author={q.asker?.name} />}
      <QuestionForm
        initial={{ id: q.id, question: q.question, details: q.details ?? "", topics: q.topics, noticedAt: q.noticed_at, sightings: sightings.map((s) => toDaySighting(s, member.id)) }}
      />
    </>
  );
}
