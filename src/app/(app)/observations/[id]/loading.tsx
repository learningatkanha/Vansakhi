/** Shown the moment a sighting is tapped, while it loads: the outline of a sighting page (photo, then details). */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Opening sighting" className="animate-pulse motion-reduce:animate-none">
      <div className="mb-2 h-8 w-64 max-w-full rounded-lg bg-line/70" />
      <div className="mb-6 h-4 w-48 rounded bg-line/50" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="aspect-[4/3] rounded-xl bg-wash" />
        <div className="space-y-3">
          <div className="h-24 rounded-xl bg-wash" />
          <div className="h-4 w-3/4 rounded bg-line/50" />
          <div className="h-4 w-1/2 rounded bg-line/50" />
          <div className="h-4 w-2/3 rounded bg-line/50" />
        </div>
      </div>
    </div>
  );
}
