import { rankLabel, type TreeStep } from "@/lib/inat-taxa";

/**
 * A name's family tree as one quiet line of everyday names ("Insects › Butterflies and Moths › Brush-footed
 * Butterflies"); tap it to see every step with its scientific name. Shows nothing until the tree is filled in.
 */
export function FamilyTree({ tree, rank }: { tree: TreeStep[]; rank: string }) {
  // The line leads up to the name itself, which is already the page's title.
  const above = tree.filter((s) => s.rank !== rank);
  if (above.length === 0) return null;
  const plain = (s: TreeStep) => s.common ?? s.name;
  return (
    <details className="group mt-1.5 text-sm text-muted">
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="hover:text-ink">{above.map(plain).join(" › ")}</span>
        <span className="ml-1 text-xs text-forest-700 group-open:hidden">(family tree)</span>
      </summary>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md border border-line bg-paper p-3 text-[13px]">
        {tree.map((s) => (
          <div key={s.rank} className="contents">
            <dt className="text-muted">{rankLabel(s.rank) ?? "Species"}</dt>
            <dd className="text-ink">
              <i>{s.name}</i>
              {s.common && <span className="text-muted"> · {s.common}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
