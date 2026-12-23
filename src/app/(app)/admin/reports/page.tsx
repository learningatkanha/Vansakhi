import Link from "next/link";
import { Card, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { formatWhen } from "@/lib/media";
import { flaggedPhotos, openReports } from "@/lib/moderation";
import { HIDE_AFTER, reasonLabel } from "@/lib/report-reasons";
import { BlockButton } from "../block-button";
import { ConfirmButton } from "./confirm-button";
import { deletePhoto, deleteReported, dismissReports, releasePhoto } from "./actions";
import { BackButton } from "@/components/back-button";

const TYPE_LABEL = { observation: "Sighting", creation: "Adda creation", question: "Curiosity question", exploration: "Curiosity answer" } as const;

/** Admin: reported items and photos held by the on-device check, with what to do about each. */
export default async function ReportsPage() {
  const me = await requireAdmin();
  const [items, photos] = await Promise.all([openReports(), flaggedPhotos()]);

  return (
    <div className="max-w-3xl">
      <BackButton fallback="/admin" className="mb-4" />
      <PageHeader title="Reports" />
      <p className="-mt-4 mb-6 text-sm text-muted">
        Things the team has reported, and photos the automatic check held back. An item reported by {HIDE_AFTER} different people is hidden
        until you decide.
      </p>

      <h2 className="mb-3 font-serif text-xl font-medium">Reported</h2>
      {items.length === 0 ? (
        <Card className="mb-10 py-8 text-center text-sm text-muted">Nothing reported. All clear.</Card>
      ) : (
        <ul className="mb-10 space-y-4">
          {items.map((it) => (
            <li key={`${it.type}:${it.id}`} className="rounded-xl border border-line bg-paper p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-forest-700">{TYPE_LABEL[it.type]}</span>
                {it.hidden && <span className="specimen-tag bg-meadow-50 text-meadow-800 ring-1 ring-inset ring-meadow-100">Hidden</span>}
                <span className="text-muted">
                  {it.reports.length} report{it.reports.length > 1 ? "s" : ""}
                </span>
              </div>
              {it.exists ? (
                <p className="mt-1 font-serif text-lg font-semibold">
                  <Link href={it.href} className="hover:text-forest-700 hover:underline">
                    {it.title}
                  </Link>
                </p>
              ) : (
                <p className="mt-1 text-muted">This item has already been deleted.</p>
              )}
              {it.authorName && <p className="text-sm text-muted">Posted by {it.authorName}</p>}
              <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
                {it.reports.map((r, i) => (
                  <li key={i}>
                    <span className="font-medium">{reasonLabel(r.reason)}</span>
                    <span className="text-muted">
                      , by {r.reporter ?? "a teammate"}, {formatWhen(r.created_at)}
                    </span>
                    {r.note && <p className="text-ink/80">&ldquo;{r.note}&rdquo;</p>}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-line pt-3 text-sm">
                {it.exists && (
                  <ConfirmButton
                    action={deleteReported}
                    fields={{ type: it.type, id: it.id }}
                    message={`Delete this ${TYPE_LABEL[it.type].toLowerCase()} for good? This can't be undone.`}
                    className="font-medium text-red-700 hover:underline"
                  >
                    Delete it
                  </ConfirmButton>
                )}
                <form action={dismissReports}>
                  <input type="hidden" name="type" value={it.type} />
                  <input type="hidden" name="id" value={it.id} />
                  <button type="submit" className="font-medium text-forest-700 hover:underline">
                    {it.hidden ? "It's fine: show it again" : "It's fine: dismiss"}
                  </button>
                </form>
                {it.authorId && it.authorId !== me.id && it.authorEmail && (
                  <span className="ml-auto">
                    <BlockButton id={it.authorId} email={it.authorEmail} blocked={false} />
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mb-3 font-serif text-xl font-medium">Photos held by the automatic check</h2>
      {photos.length === 0 ? (
        <Card className="py-8 text-center text-sm text-muted">No photos held.</Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {photos.map((p) => (
            <li key={p.id} className="overflow-hidden rounded-xl border border-line bg-paper">
              <details>
                <summary className="cursor-pointer bg-wash px-4 py-10 text-center text-sm text-muted">Show the photo</summary>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.url && <img src={p.url} alt="Held photo" className="max-h-80 w-full object-contain" />}
              </details>
              <div className="space-y-2 p-3 text-sm">
                <p className="text-muted">
                  Uploaded by {p.ownerName ?? p.ownerEmail}, {formatWhen(p.created_at)}
                  {p.where && (
                    <>
                      {" "}
                      <Link href={p.where} className="text-forest-700 hover:underline">
                        (open)
                      </Link>
                    </>
                  )}
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  <form action={releasePhoto}>
                    <input type="hidden" name="id" value={p.id} />
                    <button type="submit" className="font-medium text-forest-700 hover:underline">
                      It&apos;s fine: release
                    </button>
                  </form>
                  <ConfirmButton action={deletePhoto} fields={{ id: p.id }} message="Delete this photo for good?" className="font-medium text-red-700 hover:underline">
                    Delete
                  </ConfirmButton>
                  {p.ownerId && p.ownerId !== me.id && (
                    <span className="ml-auto">
                      <BlockButton id={p.ownerId} email={p.ownerEmail} blocked={false} />
                    </span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
