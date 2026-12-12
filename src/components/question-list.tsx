import Link from "next/link";
import { inspiringSightings } from "@/lib/creations";
import type { Question } from "@/lib/curiosity";
import { topicLabel } from "@/lib/curiosity-topics";
import { formatWhen } from "@/lib/media";
import { StatusTag } from "@/app/(app)/curiosity/status-tag";

/**
 * Questions as a list: a sighting photo (with "+N" when there are more sightings), status, the question, the start
 * of its "Best so far" answer, who and when, and how many sightings and answers.
 */
export async function QuestionList({ questions }: { questions: Question[] }) {
  const sightings = await inspiringSightings([...new Set(questions.map((x) => x.allSightingIds[0]).filter(Boolean))]);
  const photoOf = new Map(sightings.map((s) => [s.id, s.photo]));
  return (
    <ul className="divide-y divide-line">
      {questions.map((x) => {
        const first = x.allSightingIds[0];
        const photo = first ? photoOf.get(first) : null;
        const more = x.allSightingIds.length - 1;
        const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
        const counts = [
          x.allSightingIds.length ? plural(x.allSightingIds.length, "sighting") : null,
          x.explorationCount ? plural(x.explorationCount, "answer") : null,
        ].filter(Boolean);
        return (
          <li key={x.id}>
            <Link href={`/curiosity/${x.id}`} className="group flex gap-4 py-4">
              {photo ? (
                <span className="relative shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo} alt="" className="h-16 w-16 rounded-md object-cover sm:h-20 sm:w-20" />
                  {more > 0 && (
                    <span className="absolute bottom-1 right-1 rounded-full bg-black/65 px-1.5 text-xs font-medium text-white" aria-label={`${more} more sighting${more === 1 ? "" : "s"}`}>
                      +{more}
                    </span>
                  )}
                </span>
              ) : (
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-md bg-wash font-serif text-3xl text-muted sm:h-20 sm:w-20" aria-hidden>
                  ?
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <StatusTag status={x.status} />
                </span>
                <span className="mt-1 block font-serif text-lg font-semibold leading-snug group-hover:text-forest-700">{x.question}</span>
                {x.pinned && <span className="mt-0.5 line-clamp-2 block text-sm text-ink/80">★ {x.pinned.body}</span>}
                <span className="mt-1 block text-xs text-muted">
                  {x.asker?.name ?? "A teammate"}, noticed {formatWhen(x.noticed_at, false)}
                  {counts.length ? `. ${counts.join(", ")}` : ""}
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
