import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { viewUrls } from "@/lib/media";
import type { ReportTarget } from "@/lib/report-reasons";

/** For the admin: open reports grouped by item, and photos held by the on-device check. (Admin key: sees everything.) */

export type ReportedItem = {
  type: ReportTarget;
  id: string;
  title: string;
  href: string;
  authorId: string | null;
  authorName: string | null;
  authorEmail: string | null;
  hidden: boolean;
  exists: boolean;
  reports: { reason: string; note: string | null; reporter: string | null; created_at: string }[];
};

export async function openReports(): Promise<ReportedItem[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("reports")
    .select("target_type, target_id, reason, note, created_at, reporter:reporter_id (name)")
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(500);
  type R = { target_type: ReportTarget; target_id: string; reason: string; note: string | null; created_at: string; reporter: { name: string | null } | null };
  const groups = new Map<string, ReportedItem>();
  for (const r of (data ?? []) as unknown as R[]) {
    const key = `${r.target_type}:${r.target_id}`;
    if (!groups.has(key))
      groups.set(key, { type: r.target_type, id: r.target_id, title: "", href: "#", authorId: null, authorName: null, authorEmail: null, hidden: false, exists: false, reports: [] });
    groups.get(key)!.reports.push({ reason: r.reason, note: r.note, reporter: r.reporter?.name ?? null, created_at: r.created_at });
  }
  const items = [...groups.values()];
  const idsOf = (t: ReportTarget) => items.filter((i) => i.type === t).map((i) => i.id);
  const [obs, cre, que, exp] = await Promise.all([
    idsOf("observation").length
      ? admin.from("observations").select("id, hidden_at, species_guess, species:species_id (common_name, scientific_name), author:observer_id (id, name, email)").in("id", idsOf("observation"))
      : { data: [] },
    idsOf("creation").length ? admin.from("creations").select("id, hidden_at, title, author:author_id (id, name, email)").in("id", idsOf("creation")) : { data: [] },
    idsOf("question").length ? admin.from("questions").select("id, hidden_at, question, author:asker_id (id, name, email)").in("id", idsOf("question")) : { data: [] },
    idsOf("exploration").length
      ? admin.from("explorations").select("id, hidden_at, body, question_id, author:author_id (id, name, email)").in("id", idsOf("exploration"))
      : { data: [] },
  ]);
  type Author = { id: string; name: string | null; email: string } | null;
  const fill = (type: ReportTarget, id: string, title: string, href: string, hidden: string | null, author: Author) => {
    const it = groups.get(`${type}:${id}`);
    if (!it) return;
    Object.assign(it, { title, href, hidden: Boolean(hidden), exists: true, authorId: author?.id ?? null, authorName: author?.name ?? null, authorEmail: author?.email ?? null });
  };
  for (const o of (obs.data ?? []) as unknown as { id: string; hidden_at: string | null; species_guess: string | null; species: { common_name: string | null; scientific_name: string } | null; author: Author }[])
    fill("observation", o.id, o.species_guess || o.species?.common_name || o.species?.scientific_name || "Sighting", `/observations/${o.id}`, o.hidden_at, o.author);
  for (const c of (cre.data ?? []) as unknown as { id: string; hidden_at: string | null; title: string; author: Author }[])
    fill("creation", c.id, c.title, `/adda/${c.id}`, c.hidden_at, c.author);
  for (const q of (que.data ?? []) as unknown as { id: string; hidden_at: string | null; question: string; author: Author }[])
    fill("question", q.id, q.question, `/curiosity/${q.id}`, q.hidden_at, q.author);
  for (const e of (exp.data ?? []) as unknown as { id: string; hidden_at: string | null; body: string; question_id: string; author: Author }[])
    fill("exploration", e.id, e.body.slice(0, 140), `/curiosity/${e.question_id}`, e.hidden_at, e.author);
  return items;
}

export type FlaggedPhoto = { id: string; url: string | null; created_at: string; ownerId: string; ownerName: string | null; ownerEmail: string; where: string | null };

export async function flaggedPhotos(): Promise<FlaggedPhoto[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("media")
    .select("id, file_key, media_type, created_at, owner:owner_id (id, name, email), observation_media (observation_id), creation_media (creation_id)")
    .not("flagged_at", "is", null)
    .order("created_at", { ascending: false })
    .limit(100);
  type R = {
    id: string;
    file_key: string;
    media_type: string;
    created_at: string;
    owner: { id: string; name: string | null; email: string } | null;
    observation_media: { observation_id: string }[];
    creation_media: { creation_id: string }[];
  };
  const rows = (data ?? []) as unknown as R[];
  const withUrls = await viewUrls(rows.map((r) => ({ id: r.id, file_key: r.file_key, media_type: r.media_type })));
  return rows.map((r, i) => ({
    id: r.id,
    url: withUrls[i]?.url ?? null,
    created_at: r.created_at,
    ownerId: r.owner?.id ?? "",
    ownerName: r.owner?.name ?? null,
    ownerEmail: r.owner?.email ?? "",
    where: r.observation_media[0] ? `/observations/${r.observation_media[0].observation_id}` : r.creation_media[0] ? `/adda/${r.creation_media[0].creation_id}` : null,
  }));
}

/** How many things wait for the admin: reported items plus held photos. */
export async function moderationWaiting(): Promise<number> {
  const admin = createAdminClient();
  const [{ data: reps }, { count: photos }] = await Promise.all([
    admin.from("reports").select("target_type, target_id").eq("status", "open").limit(1000),
    admin.from("media").select("id", { count: "exact", head: true }).not("flagged_at", "is", null),
  ]);
  const items = new Set(((reps ?? []) as { target_type: string; target_id: string }[]).map((r) => `${r.target_type}:${r.target_id}`));
  return items.size + (photos ?? 0);
}
