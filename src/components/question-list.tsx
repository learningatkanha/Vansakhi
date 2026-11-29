import Link from "next/link";
import { inspiringSightings } from "@/lib/creations";
import type { Question } from "@/lib/curiosity";
import { topicLabel } from "@/lib/curiosity-topics";
import { formatWhen } from "@/lib/media";
import { StatusTag } from "@/app/(app)/curiosity/status-tag";

/** Questions as a list: sighting photo, status, the question, the start of its answer, who and when. */
export async function QuestionList({ questions }: { questions: Question[] }) {
  const sightings = await inspiringSightings([...new Set(questions.map((x) => x.sightingIds[0]).filter(Boolean))]);
  const photoOf = new Map(sightings.map((s) => [s.id, s.photo]));
  return (
    <ul className="divide-y divide-line">
      {questions.map((x) => {
        const photo = x.sightingIds[0] ? photoOf.get(x.sightingIds[0]) : null;
        return (
          <li key={x.id}>
            <Link href={`/curiosity/${x.id}`} className="group flex gap-4 py-4">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt="" className="h-16 w-16 shrink-0 rounded-md object-cover sm:h-20 sm:w-20" />
              ) : (
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-wash font-serif text-3xl text-muted sm:h-20 sm:w-20" aria-hidden>
                  ?
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <StatusTag status={x.status} />
                  {x.checked_at && <span className="text-xs text-forest-700">✓ Checked by a researcher</span>}
                </span>
                <span className="mt-1 block font-serif text-lg font-semibold leading-snug group-hover:text-forest-700">{x.question}</span>
                {x.summary && <span className="mt-0.5 line-clamp-2 block text-sm text-ink/80">{x.summary}</span>}
                <span className="mt-1 block text-xs text-muted">
                  {x.asker?.name ?? "A teammate"}, {formatWhen(x.created_at, false)}
                  {x.explorationCount ? `. ${x.explorationCount} exploration${x.explorationCount > 1 ? "s" : ""}` : ""}
                  {x.topics.length ? `. ${x.topics.map(topicLabel).join(", ")}` : ""}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
