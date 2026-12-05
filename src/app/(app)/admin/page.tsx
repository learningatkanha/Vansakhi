import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { serviceStatus } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "@/components/ui";
import { changeRole, fillFamilyTrees, makePhotoPreviews } from "./actions";
import { createAdminClient } from "@/lib/supabase/admin";
import { InviteForm } from "./invite-form";
import { ResetPasswordButton } from "./reset-button";
import { BlockButton } from "./block-button";
import { RemoveButton } from "./remove-button";

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const previews = sp.previews;
  const trees = sp.trees;
  const adminDb = createAdminClient();
  const [{ count: photosWithoutPreview }, { count: namesWithoutTree }] = await Promise.all([
    adminDb.from("media").select("id", { count: "exact", head: true }).eq("media_type", "photo").is("thumb_key", null),
    adminDb.from("species").select("id", { count: "exact", head: true }).is("classified_at", null),
  ]);
  const supabase = await createClient();
  const { data: members } = await supabase
    .from("profiles")
    .select("id, email, name, role, created_at, blocked_at")
    .is("removed_at", null)
    .order("created_at");

  return (
    <>
      <PageHeader title="Admin" />
      <p className="-mt-4 mb-6 text-sm">
        <Link href="/admin/reports" className="font-medium text-forest-700 hover:underline">
          Reports and held photos
        </Link>
      </p>

      <section className="mb-8">
        <h2 className="mb-3 font-medium">Add someone to the team</h2>
        <Card>
          <InviteForm />
        </Card>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 font-medium">Team ({members?.length ?? 0})</h2>
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {(members ?? []).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
                <div>
                  <p className="text-sm font-medium">
                    {m.name ?? "Not signed in yet"}
                    {m.blocked_at && (
                      <span className="ml-2 rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-800">Blocked</span>
                    )}
                  </p>
                  <p className="text-xs text-muted">{m.email}</p>
                </div>
                {m.id === me.id ? (
                  <span className="text-sm text-muted">Admin (you)</span>
                ) : (
                  <div className="flex flex-wrap items-center gap-4">
                  {!m.blocked_at && <ResetPasswordButton id={m.id} email={m.email} />}
                  <form action={changeRole} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={m.id} />
                    <select
                      name="role"
                      defaultValue={m.role}
                      className="h-9 rounded-lg border border-line bg-paper px-2 text-sm"
                      aria-label={`Role for ${m.email}`}
                    >
                      <option value="observer">Observer</option>
                      <option value="researcher">Researcher</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button type="submit" className="text-sm text-forest-700 hover:underline">
                      Save
                    </button>
                  </form>
                  <BlockButton id={m.id} email={m.email} blocked={Boolean(m.blocked_at)} />
                  {m.id !== me.id && <RemoveButton id={m.id} label={m.name ?? m.email} />}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 font-medium">Photo previews</h2>
        <Card className="flex flex-wrap items-center gap-4 text-sm">
          <p className="flex-1 text-muted">
            Small previews make Home and Explore load much faster on phones. New photos get one automatically.{" "}
            {photosWithoutPreview ? `${photosWithoutPreview} older photos still need one: press until this reaches 0.` : "All photos have one."}
          </p>
          {Boolean(photosWithoutPreview) && (
            <form action={makePhotoPreviews}>
              <button type="submit" className="rounded-lg bg-forest-700 px-4 py-2 font-medium text-white hover:bg-forest-800">
                Make photo previews
              </button>
            </form>
          )}
          {typeof previews === "string" && <p className="w-full text-forest-700">Made {previews} previews.</p>}
        </Card>
      </section>

      <section className="mb-8">
        <h2 className="mb-3 font-medium">Family trees</h2>
        <Card className="flex flex-wrap items-center gap-4 text-sm">
          <p className="flex-1 text-muted">
            Each name keeps its family tree (order, family, subfamily, genus), so Explore can find sightings by family. New
            names get theirs automatically.{" "}
            {namesWithoutTree ? `${namesWithoutTree} older names still need one: press until this reaches 0.` : "All names have one."}
          </p>
          {Boolean(namesWithoutTree) && (
            <form action={fillFamilyTrees}>
              <button type="submit" className="rounded-lg bg-forest-700 px-4 py-2 font-medium text-white hover:bg-forest-800">
                Fill in family trees
              </button>
            </form>
          )}
          {typeof trees === "string" && <p className="w-full text-forest-700">Filled in {trees} family trees.</p>}
        </Card>
      </section>

      <section>
        <h2 className="mb-3 font-medium">Setup checklist</h2>
        <Card className="p-0">
          <ul className="divide-y divide-line">
            {serviceStatus().map((s) => (
              <li key={s.name} className="flex items-center justify-between px-6 py-3 text-sm">
                <span>{s.name}</span>
                <span className={s.ok ? "text-forest-700" : "text-amber-700"}>{s.ok ? "Connected" : "Not set up"}</span>
              </li>
            ))}
          </ul>
        </Card>
        <p className="mt-2 text-xs text-muted">Shows which keys are filled in. See SETUP.md for each step.</p>
      </section>
    </>
  );
}
