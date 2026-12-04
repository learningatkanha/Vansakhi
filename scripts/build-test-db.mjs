// Joins every migration (0001, 0002, …) into one file, supabase/test-database.sql, to run once in a fresh
// Supabase project (the test environment). Run: node scripts/build-test-db.mjs
import fs from "node:fs";
import path from "node:path";

const dir = "supabase/migrations";
const files = fs.readdirSync(dir).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
const parts = files.map((f) => `-- =====================================================================\n-- ${f}\n-- =====================================================================\n${fs.readFileSync(path.join(dir, f), "utf8").trim()}\n`);
const header = `-- Vansakhi: the whole database in one go, for a NEW, EMPTY Supabase project (the test environment).
-- Made from supabase/migrations/${files[0]} to ${files.at(-1)} by scripts/build-test-db.mjs. Do not edit by hand.
-- Supabase -> SQL Editor -> New query -> paste all of this -> Run. Never run it on the real project.
`;
fs.writeFileSync("supabase/test-database.sql", `${header}\n${parts.join("\n")}`);
console.log(`supabase/test-database.sql: ${files.length} migrations`);
