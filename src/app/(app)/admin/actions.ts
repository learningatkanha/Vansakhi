"use server";

import { readObject, thumbKeyFor, writeObject } from "@/lib/r2";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, roleFrom } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { passwordProblem, temporaryPassword } from "@/lib/passwords";
import { findTaxon, taxaWithTrees, taxonColumns } from "@/lib/inat-tree";
import type { InatTaxon } from "@/lib/inat-taxa";

export type InviteState = { ok?: string; password?: string; error?: string; emailed?: boolean };

export async function inviteMember(_prev: InviteState, formData: FormData): Promise<InviteState> {
  await requireAdmin();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  const role = roleFrom(formData.get("role"));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Please enter a valid email address." };
  const sendEmail = formData.get("sendEmail") === "on";
  // Without a name they'd be asked for one first and could miss choosing a password.
  if (sendEmail && !name) return { error: "Please add their name, so the invitation can greet them." };
  const admin = createAdminClient();

  // Someone added before who has never signed in (e.g. their invitation email failed) can be added again.
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).is("removed_at", null).maybeSingle();
  if (existing) {
    const { data: u } = await admin.auth.admin.getUserById(existing.id);
    if (u.user?.last_sign_in_at) return { error: "That person is already on the team." };
  }

  let userId: string;
  let password: string | undefined;
  if (sendEmail) {
    // Supabase emails them a link (sent through the Gmail account set up in Supabase -> SMTP).
    // The link opens /auth/confirm, which signs them in and asks them to choose a password.
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { name } });
    if (error) {
      console.error("invite member:", error.message);
      return {
        error:
          "Could not send the invitation email. Check the email settings in Supabase, or untick \"Email them an invitation\" to get a temporary password instead.",
      };
    }
    userId = data.user.id;
  } else {
    // The admin passes on a temporary password; they change it after signing in.
    password = temporaryPassword();
    if (existing) {
      const { error } = await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true });
      if (error) {
        console.error("re-add member:", error.message);
        return { error: "Could not add them." };
      }
      userId = existing.id;
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
      if (error) {
        console.error("add member:", error.message);
        return { error: /already|exists|registered/i.test(error.message) ? "That person is already on the team." : "Could not add them." };
      }
      userId = data.user.id;
    }
  }

  const { error: roleError } = await admin.from("profiles").update({ role, ...(name ? { name } : {}) }).eq("id", userId);
  revalidatePath("/admin");
  if (roleError) {
    console.error("set role:", roleError.message);
    const added = sendEmail ? `Invitation sent to ${email}, but` : `Added ${email}, but`;
    return {
      error: `${added} their role could not be set to ${role} (has database update 0008 been run in Supabase?). Change it in the team list once it has.`,
      ...(password ? { password } : {}),
    };
  }
  if (sendEmail) return { ok: `Invitation sent to ${email}. They'll get an email with a link to choose their password.`, emailed: true };
  return { ok: `Added ${email}. Send them the address ${siteUrl()}/login and this temporary password:`, password };
}

export type ResetState = { password?: string; error?: string };

export async function resetPassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing member." };

  const password = temporaryPassword();
  if (passwordProblem(password)) return { error: "Could not make a password." };
  // Also confirm their email: someone invited by email who never clicked the link can't sign in otherwise.
  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password, email_confirm: true });
  if (error) {
    console.error("reset password:", error.message);
    return { error: "Could not reset the password." };
  }
  return { password };
}

export async function changeRole(formData: FormData) {
  const me = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const role = roleFrom(formData.get("role"));
  if (!id || id === me.id) return; // admins can't demote themselves, so there is always one admin

  const { error } = await createAdminClient().from("profiles").update({ role }).eq("id", id);
  if (error) console.error("change role:", error.message, "(has database update 0008 been run?)");
  revalidatePath("/admin");
}

export type BlockState = { error?: string };

/**
 * Blocks or unblocks a member. Blocking bans their login (Supabase Auth) and marks them blocked, which the
 * database rules treat as "not on the team", so an open session loses access straight away too.
 * Their sightings and journal entries stay; the admin can delete any of them.
 */
export async function setBlocked(_prev: BlockState, formData: FormData): Promise<BlockState> {
  const me = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const block = formData.get("block") === "1";
  if (!id) return { error: "Missing member." };
  if (id === me.id) return { error: "You can't block yourself." };

  const admin = createAdminClient();
  const { error: authError } = await admin.auth.admin.updateUserById(id, { ban_duration: block ? "876000h" : "none" });
  if (authError) {
    console.error("block member (auth):", authError.message);
    return { error: block ? "Could not block them." : "Could not unblock them." };
  }
  const { error } = await admin.from("profiles").update({ blocked_at: block ? new Date().toISOString() : null }).eq("id", id);
  if (error) {
    console.error("block member (profile):", error.message);
    return { error: "Their login was changed, but the team list could not be updated. Please try again." };
  }
  revalidatePath("/admin");
  return {};
}

export type RemoveState = { error?: string };

/**
 * Removes a member for good: their login is deleted (they can never sign in again and their email can be
 * invited afresh), but their profile stays, renamed "Name (former member)", so all their work stays.
 * Needs database update 0010 (before it, deleting a login deleted everything they added).
 */
export async function removeMember(_prev: RemoveState, formData: FormData): Promise<RemoveState> {
  const me = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Missing member." };
  if (id === me.id) return { error: "You can't remove yourself." };

  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("name, email, removed_at").eq("id", id).maybeSingle();
  if (!profile || profile.removed_at) return { error: "That person is not on the team." };

  // Keep the profile (and so their work) but mark it, and free their email for a fresh invitation later.
  const label = `${profile.name?.trim() || profile.email.split("@")[0]} (former member)`;
  const { error: profileError } = await admin
    .from("profiles")
    .update({ name: label, email: `removed-${id}@former.member`, removed_at: new Date().toISOString(), blocked_at: new Date().toISOString() })
    .eq("id", id);
  if (profileError) {
    console.error("remove member (profile):", profileError.message);
    return { error: "Could not remove them. Has database update 0010 been run in Supabase?" };
  }
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) {
    console.error("remove member (login):", error.message);
    return { error: "They are blocked and marked as a former member, but their login could not be deleted. Please try again." };
  }
  revalidatePath("/admin");
  return {};
}

/**
 * Makes small previews (about 480 px) for photos uploaded before previews existed, a batch at a time so each
 * press finishes quickly. New photos get theirs when uploaded.
 */
export async function makePhotoPreviews() {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin.from("media").select("id, file_key").eq("media_type", "photo").is("thumb_key", null).limit(25);
  const sharp = (await import("sharp")).default;
  let made = 0;
  for (const m of (data ?? []) as { id: string; file_key: string }[]) {
    try {
      const original = await readObject(m.file_key);
      const small = await sharp(original).rotate().resize(480, 480, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
      const key = thumbKeyFor(m.file_key);
      await writeObject(key, small, "image/jpeg");
      await admin.from("media").update({ thumb_key: key }).eq("id", m.id);
      made++;
    } catch (e) {
      console.error("photo preview:", m.file_key, e instanceof Error ? e.message : e);
      // e.g. a HEIC photo this server can't read: mark it so it isn't retried, cards use the full photo.
      await admin.from("media").update({ thumb_key: m.file_key }).eq("id", m.id);
    }
  }
  revalidatePath("/");
  redirect(`/admin?previews=${made}`);
}

/**
 * Fills in the family tree (order, family, subfamily, genus) for names saved before trees were kept, a batch per
 * press. Names already carrying iNaturalist's number are looked up together; older ones by their scientific name.
 */
export async function fillFamilyTrees() {
  await requireAdmin();
  const admin = createAdminClient();
  const { data } = await admin.from("species").select("id, inat_id, scientific_name, rank").is("classified_at", null).limit(15);
  const rows = (data ?? []) as { id: number; inat_id: number | null; scientific_name: string; rank: string }[];
  const byId = await taxaWithTrees(rows.flatMap((r) => (r.inat_id ? [r.inat_id] : [])));
  let filled = 0;
  for (const r of rows) {
    let taxon: InatTaxon | null | undefined = r.inat_id ? byId.get(r.inat_id) : null;
    if (!taxon) {
      taxon = await findTaxon(r.scientific_name, r.rank || "species");
      // Older names only carry a scientific name; a few need the tree in a second step.
      if (taxon && !taxon.ancestors) taxon = (await taxaWithTrees([taxon.id])).get(taxon.id) ?? taxon;
    }
    const now = new Date().toISOString();
    if (!taxon) {
      // iNaturalist doesn't know the name: mark it done so it isn't retried; it simply shows no tree.
      await admin.from("species").update({ classified_at: now }).eq("id", r.id);
      continue;
    }
    const cols = taxonColumns(taxon);
    let { error } = await admin.from("species").update(cols).eq("id", r.id);
    // Another row already has this iNaturalist number (the same name saved twice): keep the tree without it.
    if (error?.code === "23505") {
      const { inat_id: _drop, ...rest } = cols;
      void _drop;
      ({ error } = await admin.from("species").update(rest).eq("id", r.id));
    }
    if (error) console.error("family tree:", r.scientific_name, error.message);
    else filled++;
  }
  revalidatePath("/");
  redirect(`/admin?trees=${filled}`);
}

