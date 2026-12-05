import { test as setup } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { AUTH_FILE, type Role } from "./helpers";

/**
 * Prepares the TEST database for a run: makes sure the test logins exist with fresh passwords and the right
 * roles, and clears what earlier runs left behind. Refuses to touch a project that isn't marked as the test one.
 */
setup("prepare test logins and clear old test data", async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Test database keys missing (NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY).");
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) {
    throw new Error(
      `The test database address should look like https://abcd1234.supabase.co, with nothing after ".co" (no /rest/v1/, no slash). It is: ${url.replace(/^(https:\/\/[^.]{4})[^.]*/, "$1…")}`,
    );
  }
  if (process.env.E2E_CONFIRM_TEST_PROJECT !== url) {
    throw new Error("Safety stop: E2E_CONFIRM_TEST_PROJECT must equal the test project's URL. Never run these tests on the real project.");
  }
  const admin = createClient(url, key, { auth: { persistSession: false } });

  const people: Record<Role, { email: string; name: string }> = {
    admin: { email: "e2e-admin@example.com", name: "Test Admin" },
    researcher: { email: "e2e-researcher@example.com", name: "Test Researcher" },
    observer: { email: "e2e-observer@example.com", name: "Test Observer" },
    helper: { email: "e2e-helper@example.com", name: "Test Helper" }, // a second observer, e.g. a third reporter
    leaver: { email: "e2e-leaver@example.com", name: "Test Leaver" }, // an observer the members test blocks and removes
  };

  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  const logins: Record<string, { email: string; password: string; name: string; id: string }> = {};
  for (const [role, p] of Object.entries(people) as [Role, { email: string; name: string }][]) {
    const password = `e2e-${randomBytes(9).toString("hex")}`;
    const found = list.users.find((u) => u.email === p.email);
    let id: string;
    if (found) {
      const { error } = await admin.auth.admin.updateUserById(found.id, { password, email_confirm: true, ban_duration: "none" });
      if (error) throw error;
      id = found.id;
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email: p.email, password, email_confirm: true, user_metadata: { name: p.name } });
      if (error) throw error;
      id = data.user.id;
    }
    const { error: roleError } = await admin
      .from("profiles")
      .update({ role: role === "helper" || role === "leaver" ? "observer" : role, name: p.name, removed_at: null, blocked_at: null })
      .eq("id", id);
    if (roleError) throw roleError;
    logins[role] = { ...p, password, id };
  }

  // Clear what earlier runs made (their rows cascade to links, media links and so on).
  const ids = Object.values(logins).map((l) => l.id);
  await admin.from("reports").delete().in("reporter_id", ids);
  await admin.from("journal_entries").delete().in("owner_id", ids);
  await admin.from("explorations").delete().in("author_id", ids);
  await admin.from("questions").delete().in("asker_id", ids);
  await admin.from("creations").delete().in("author_id", ids);
  await admin.from("observations").delete().in("observer_id", ids);

  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  fs.writeFileSync(AUTH_FILE, JSON.stringify(logins, null, 2));
});
