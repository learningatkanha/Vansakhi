# Setting up Vansakhi

About 45 minutes, once. You need accounts with four free services. Keep a notes file open: each step gives you
one or two keys to paste into `.env.local` (on your laptop) and later into Vercel.

```bash
cp .env.example .env.local
```

## 1. Supabase (database and login) — done

The database, privacy rules, "sign-ups off" and the login address for your laptop are already set up on the
**Vansakhi** project. What's left:

1. **Project Settings → API Keys**: copy
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL` (`https://bqutrkpzjixdetxrjdti.supabase.co`)
   - Publishable key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - Secret key → `SUPABASE_SECRET_KEY` (never share this one)
2. **Add yourself:** Authentication → Users → **Add user → Create new user**, enter your email, tick
   **Auto Confirm User**, any password. Then make yourself admin in the SQL Editor:

   ```sql
   update public.profiles set role = 'admin' where email = 'your@email.com';
   ```

3. Sign in at the app's login page with that email and password. Add everyone else from the app's
   **Admin** page: it gives you a temporary password to pass on, and they change it under their account menu.
   Forgotten passwords: Admin → **Reset password**, or "Email me a sign-in link" on the login page.

> Supabase's built-in email sender allows only a few emails an hour. Fine for 5 people; if sign-in emails
> stop arriving, wait an hour or connect a free email service under Authentication → Emails → SMTP.

## 2. Cloudflare R2 (photo and video storage)

1. Sign up at [cloudflare.com](https://dash.cloudflare.com), open **R2 Object Storage**, and add a payment card
   (the first 10 GB a month are free).
2. **Create bucket** named `kanha-media`. → `R2_BUCKET`
3. Your **Account ID** is shown on the R2 overview page. → `R2_ACCOUNT_ID`
4. **Manage API tokens → Create API token**: permission **Object Read & Write**, limited to the `kanha-media`
   bucket. Copy the **Access Key ID** → `R2_ACCESS_KEY_ID` and **Secret Access Key** → `R2_SECRET_ACCESS_KEY`.
5. Open the bucket → **Settings → CORS policy** → paste (swap in your own Vercel address if it differs):

   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:3000", "https://vansakhi.vercel.app"],
       "AllowedMethods": ["GET", "PUT"],
       "AllowedHeaders": ["Content-Type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

## 3. Google Maps (place search)

1. Go to [console.cloud.google.com](https://console.cloud.google.com), create a project, and set up billing
   (a card is required; a small team stays inside Google's free monthly usage).
2. **APIs & Services → Library**: enable the **Geocoding API**.
3. **APIs & Services → Credentials → Create credentials → API key**. Edit it: under **API restrictions** choose
   "Restrict key" and tick only **Geocoding API**. → `GOOGLE_MAPS_API_KEY`
4. Optional but wise: **Billing → Budgets & alerts**, set a ₹500 budget with email alerts.

## 4. Run it on your laptop

You need [Node.js 22](https://nodejs.org). Then:

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000, sign in with your email, and check **Admin → Setup checklist**: every service
you've set up shows "Connected".

## 5. Put it online (Vercel)

1. Push this project to a private GitHub repository.
2. Sign up at [vercel.com](https://vercel.com) with GitHub → **Add New → Project** → pick the repository.
3. Under **Environment Variables**, add every line from your `.env.local`. Set `NEXT_PUBLIC_SITE_URL` to
   the address Vercel gives you, e.g. `https://kanha-field-journal.vercel.app`.
4. **Deploy**. Then add that address in three places:
   - Supabase → Authentication → URL Configuration: Site URL, and Redirect URLs (`https://…vercel.app/**`)
   - Cloudflare R2 → bucket CORS policy → `AllowedOrigins`

## Invitation emails from your Gmail

The Admin page can email new people an invitation link (they choose their own password). Supabase sends it
through your Gmail. One-time setup:

1. **Gmail app password:** Google Account -> **Security** -> turn on **2-Step Verification** if it's off. Then
   open https://myaccount.google.com/apppasswords, type the name `Vansakhi`, click **Create**, and copy the
   16-letter password. (It only lets Supabase send email as you; it can't be used to sign in to your account.)
2. **Supabase -> Authentication -> Emails -> SMTP Settings:** turn on **Enable custom SMTP** and fill in:
   sender email `learningatkanha@gmail.com`, sender name `Vansakhi`, host `smtp.gmail.com`, port `465`,
   username `learningatkanha@gmail.com`, password = the app password. **Save**.
3. **Supabase -> Authentication -> URL Configuration:** Site URL must be `https://vansakhi.vercel.app`.
4. **Supabase -> Authentication -> Emails -> Templates -> Invite user:** subject `You've been added to
   Vansakhi`; message body = the contents of `supabase/email-templates/invite.html`. **Save**.

Gmail sends up to about 500 emails a day, plenty for invitations.

## Database updates

When a new file appears in `supabase/migrations/`, open Supabase → **SQL Editor**, paste the file's contents
and **Run**, before the new version of the app goes live. Run each file once, in number order.

- `0005_journal_search.sql` (phase 3, journal): search text, tag index, entry coordinates, and a tighter rule
  for which photos an entry may link to.
- `0006_fix_links_rule.sql` (fix): lets journal entries link to sightings and photos again (the 0005 rule
  looped with the photos rule, so the database refused every link).
- `0007_admin_powers.sql` (admin): admins can read and delete every journal entry (private ones too) and
  any comment, and can block members. A blocked member can't sign in or see anything; their work stays.
- `0008_observer_role.sql` (roles): adds the Observer role (the new default) next to Researcher and Admin.
- `0009_admin_delete_suggestions.sql` (name suggestions): marks suggestions apart from naming history and lets
  the admin delete anyone's suggestion. Safe to run again.
- `0010_remove_members.sql` (removing people): deleting someone's login no longer deletes their work; the
  Admin page's Remove keeps it as "Name (former member)". Safe to run again.
- `0011_review_and_verify.sql` (review): four naming states (Needs ID, Named, Self-confirmed, Verified),
  who verified and when, and the rules that only researchers/admins can verify.
- `0012_creative_adda.sql` (Creative Adda): creations (paintings, stories, poems, recordings), their files,
  the sightings that inspired them, and "This moved me". Safe to run again.
- `0013_curiosity.sql` (Curiosity): questions raised by sightings, explorations with sources and how solid
  they are, answer summaries anyone can improve (every version kept), and researcher checks. Safe to run again.
- `0014_kinds_and_reports.sql` (kinds and reports): a "what is it" kind on each sighting (filled in from the
  species, changeable), the Report button with auto-hide after 3 different reporters, and photos held by the
  on-device check until the admin releases them. Safe to run again.
- `0015_explorations_only.sql` (Curiosity, explorations only): "The answer so far" goes; answers already
  written become explorations by their writers. Researchers pin one exploration as "Best so far". Statuses are
  just Open and Being explored. Safe to run again.
- `0016_admin_edits.sql` (admin edits): the admin can edit anyone's sightings, journal entries, Adda creations,
  Curiosity questions and explorations. Authors stay the authors, and changed items show "Edited by the admin".
  Safe to run again.
- `0017_butterflies.sql` (butterflies & moths): their own tab and "What is it?" choice, apart from insects. Safe to
  run again.
- `0018_translations.sql` (translations): a story or poem in the Adda can carry a second-language version
  (e.g. Hindi and English), with a switch on its page. Safe to run again.
- `0019_trees_medicinal.sql` (trees and medicinal plants): "Plants" becomes "Plants & grasses", a "Trees" tab
  and choice is added, and plant or tree sightings can carry a 🌿 medicinal mark. Safe to run again.
- `0020_curiosity_topics_dates.sql` (Curiosity topics and dates): sixteen topics (old ones carried across),
  filled in automatically from a question's words, and a "noticed" date the When search uses. Safe to run again.
- `0021_thumbnails.sql` (photo previews): small previews for cards so pages load fast. After it's live, press
  "Make photo previews" on the Admin page until it shows 0. Safe to run again.
- `0022_family_trees.sql` (family trees): sightings can be named to a family, subfamily, tribe, genus or species,
  and each name keeps its tree. Run it in the real project **and** the test project. After it's live, press
  "Fill in family trees" on the Admin page until it shows 0. Safe to run again.
- `0023_heard_only.sql` (calls): sightings can carry recordings of calls, and be marked "heard only". Run it in the
  real project **and** the test project. Safe to run again.
- `0024_plant_details.sql` (plant details): flowering and fruiting, condition, height, girth and visitors for plants,
  grasses and trees. Run it in the real project **and** the test project. Safe to run again.
- `0025_fungus_details.sql` (fungus details): what it grows on, growth form, cap width, height, host tree, and texture
  and smell for fungi. Run it in the real project **and** the test project. Safe to run again.
- `0026_season.sql` (season): keeps a sighting's season when someone changes it from the one worked out from the
  date. Run it in the real project **and** the test project. Safe to run again.
- `0027_answer_media.sql` (files on answers): photos, videos and sound on Curiosity answers, each with what it shows.
  Run it in the real project **and** the test project **before** pushing the code that uses it. Safe to run again.
- `0028_answer_sighting_captions.sql` (sightings in answers): a "What does it show?" line for each sighting attached
  to a Curiosity answer. Run it in the real project **and** the test project **before** pushing. Safe to run again.
- `0029_answer_without_words.sql` (evidence-only answers): lets a Curiosity answer be only photos, videos, sound or
  sightings when nobody knows the answer yet. Run it in the real project **and** the test project **before** pushing.
- `0030_notes_to_journal.sql` (no more Notes): copies each sighting's notes into a shared journal entry by the person
  who saw it, linked to that sighting. The old notes stay in the database, unused. Run it in the real project **and**
  the test project **before** pushing. Safe to run again: each sighting's notes are copied only once.
- `0031_creation_note_and_sources.sql` (Note and Sources on Adda pieces): adds two optional boxes to a creation, a note
  for readers (the scientific disclaimer) and the sources read. Run it in the real project **and** the test project
  **before** pushing. Safe to run again.
- `0032_recording_in_two_languages.sql` (audio stories in two languages): marks each recording on a creation as the
  original or the translation. Run it in the real project **and** the test project **before** pushing. Safe to run
  again. (Until it's run, a second recording is saved but shows as the only one.)
- `0033_photo_captions_and_dates.sql` (a caption and a date for each photo on a sighting): adds both to each photo
  or video of a sighting. Run it in the real project **and** the test project **before** pushing. Safe to run again.
  (Until it's run, photos show their camera dates and captions aren't kept.)

## Later phases

- **Phase 5 (species ID):** create a key at [console.anthropic.com](https://console.anthropic.com) →
  `ANTHROPIC_API_KEY`.
- **Phase 3 (voice notes):** a speech-to-text key will be added then.

## Android app

The Android app lives in `mobile/` and is built automatically on GitHub. See `mobile/README.md` for how to
add the signing key (once) and where to download the app.

## Backups

Supabase's free plan keeps no backups, so Vansakhi backs itself up to this computer.

- **Run it now:** double-click `scripts\backup.cmd`. Everything goes to the `Vansakhi Backups` folder next to the
  Vansakhi folder: the database as `.json` (complete) and `.csv` (opens in Excel), and every photo, video and sound,
  named by date, name and who took it (`media\Sightings\2026-12\2026-12-10  Swift butterfly  (Samiksha)  1.jpg`).
- **Make it automatic:** double-click `scripts\backup-setup.cmd` once. Windows then copies the database and any new
  photos, videos and sound every day at 1:30 pm (a missed run happens when the laptop next starts).
- **Keep a copy in Google Drive:** in Google Drive for desktop, Preferences → My Laptop → Add folder → choose
  `Vansakhi Backups` → Sync with Google Drive.
- It uses the keys in `.env.local` and sends nothing anywhere else. The last 30 database copies are kept.
- Logins (passwords) are not in the backup: after a restore, members would be invited again.
