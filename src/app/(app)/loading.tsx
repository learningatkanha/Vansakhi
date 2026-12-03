/** Shown the moment a tab is tapped, while the page's data arrives: the outline of a page of cards. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-pulse motion-reduce:animate-none">
      <div className="mb-6 h-9 w-56 rounded-lg bg-line/70" />
      <div className="mb-6 flex gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-9 w-24 rounded-t-lg bg-line/60" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="overflow-hidden rounded-md border border-line bg-paper">
            <div className="aspect-[4/5] bg-wash" />
            <div className="space-y-2 p-3">
              <div className="h-4 w-3/4 rounded bg-line/70" />
              <div className="h-3 w-1/2 rounded bg-line/50" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
