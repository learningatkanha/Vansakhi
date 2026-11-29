import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { getQuestion, summaryHistory } from "@/lib/curiosity";
import { formatWhen } from "@/lib/media";

/** Every version of a question's answer summary, newest first. */
export default async function SummaryHistoryPage({ params }: PageProps<"/curiosity/[id]/history">) {
  const { id } = await params;
  const [found, versions] = await Promise.all([getQuestion(id), summaryHistory(id)]);
  if (!found) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/curiosity/${id}`} className="text-sm text-muted hover:text-ink">
        ← Back to the question
      </Link>
      <PageHeader title="Versions of the answer" />
      <p className="-mt-4 mb-6 font-serif text-lg">{found.question.question}</p>
      <ol className="space-y-4">
        {versions.map((v, i) => (
          <li key={v.id} className="rounded-xl border border-line bg-paper p-4">
            <p className="text-sm text-muted">
              {i === 0 ? "Current version" : `Version ${versions.length - i}`}: {v.editor?.name ?? "a teammate"}, {formatWhen(v.edited_at, true)}
            </p>
            {v.summary ? (
              <div className="mt-2 whitespace-pre-line font-serif text-[17px] leading-relaxed">{v.summary}</div>
            ) : (
              <p className="mt-2 italic text-muted">The answer was cleared.</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
