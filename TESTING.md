# Testing Vansakhi

Vansakhi is tested in a real browser, at a laptop size and a phone size, by **Playwright**. The tests run on
GitHub after every push (and whenever you start them), against a **separate test database**, so the real app and
its data are never touched.

Each run:
1. creates three test logins (Test Admin, Test Researcher, Test Observer) with fresh passwords, and clears what
   earlier runs made;
2. builds and starts a private copy of Vansakhi connected to the test database;
3. goes through the app like a person would, checking each step;
4. keeps a report, with screenshots and a short video of anything that failed.

## Setting up the test environment (once)

### 1. Create the test database
1. Go to supabase.com → **New project**. Name it `vansakhi-test`, choose the region **South Asia (Mumbai)**, set a
   database password (keep it somewhere safe), and create it. The free plan is fine.
2. When it's ready: **SQL Editor** → **New query** → paste the whole of `supabase/test-database.sql` → **Run**.
   (This builds every table and rule in one go. Run it only once, and **never** on the real project.)
3. **Authentication → URL Configuration**: set **Site URL** to `http://localhost:3000` and save.

### 2. Give GitHub the test database's keys
In the test project: **Project Settings → API Keys** (and **Data API** for the URL).
Then on GitHub: your Vansakhi repository → **Settings → Secrets and variables → Actions → New repository secret**,
three times:

| Name | Value |
| --- | --- |
| `TEST_SUPABASE_URL` | the test project's URL, like `https://abcd1234.supabase.co` |
| `TEST_SUPABASE_PUBLISHABLE_KEY` | the test project's publishable key (`sb_publishable_…`) |
| `TEST_SUPABASE_SECRET_KEY` | the test project's secret key (`sb_secret_…`) |

Make sure these are the **test** project's keys, not the real one's. As a safety catch, the tests refuse to run
unless the URL they're given is the one in `TEST_SUPABASE_URL`.

Photo and video tests (coming next) will also need the storage keys `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY` and `R2_BUCKET`, and `http://localhost:3000` added to the R2 bucket's CORS rules.

### 3. Switch the tests on
Move the file `e2e.yml` (it's in the Incoming folder) to `.github/workflows/e2e.yml` and push.

## Running the tests and reading the results
- They run by themselves after each push. To run them by hand: GitHub → **Actions** → **App tests** → **Run workflow**.
- A green tick means everything passed. A red cross means something failed: open the run. Its summary page lists
  each failed test and its error (readable without signing in). For more, scroll to **Artifacts**, download
  **test-report**, unzip it and open `index.html`: each failure shows the step, a screenshot and a video.

## What's tested so far
Every test runs twice: at a laptop size and a phone size (except blocking and removing, which runs once). Two more
logins: Test Helper (a second observer) is the third person in the report test, and Test Leaver is the member who
gets blocked and removed. Both are made afresh each run.

- **Signing in**: wrong password, signed-out visitors, each role reaching Home, only the admin reaching Admin.
- **Sightings**: a name typed but not picked from the list is kept as "Name to show", with no species attached
  (the app only suggests one), and appears on Home; "Name to show" is always there and is kept alongside a species
  picked from the list; a sighting needs a photo, recording or name.
- **Top add button**: "+ Add sighting" shows on Home and Explore and opens the form; it's hidden on Journal, Adda,
  Curiosity and the account page, which have their own add buttons.
- **Naming and review**: "Not sure" on a real species shows as Named and a researcher verifies it; a typed name with
  no species offers "Name & verify" instead; an observer's "I'm sure" is
  Self-confirmed; a researcher's is Verified straight away; observers don't get the review box.
- **Journal privacy**: a private entry is seen only by its writer and the admin (under "Private entries");
  a shared entry reaches teammates under Everyone.
- **Creative Adda**: a Hindi story with an English translation, the English title under the Hindi one, the
  हिंदी / English switch, both titles and the language pill on the Adda card, and "This moved me".
- **Curiosity**: topics light up from the question's words, the Topic filter, adding an exploration, and pinning
  it as "Best so far".
- **Reports**: you can't report your own post; two reports leave it visible; three hide it from others (its author
  still sees it with a note); the admin finds it under Reports and shows it again.
- **Admin edits**: other members can't edit a teammate's entry; the admin can, it stays the author's, and shows
  "Edited by the admin".
- **Tabs and search**: a bird is under Birds and not Mammals; Explore finds it this year but not in a 2020 date
  range; a tree marked 🌿 medicinal shows the mark, sits under Trees, and the word "medicinal" finds it.

- **Journal links**: an entry written from a sighting is linked both ways; a sighting found by search is linked
  and the link undone from the sighting; an existing entry is added from the sighting's page.
- **Editing and deleting**: a sighting, a journal entry, an Adda story and a Curiosity question are each edited,
  then deleted, after which their page is gone.
- **Blocking and removing**: the admin blocks a member (they are signed out and can't sign in), unblocks them (they
  can again), then removes them (gone from the team list, login no longer works).

- **Names to family level**: the name search offers a family (jewel beetles, Buprestidae) marked "Family"; the
  sighting shows "Named, to family" and its family tree; a researcher verifies it ("Verified, to family"); Explore
  finds it by the family's and the order's scientific names.

- **Calls**: "🔊 Add a call or sound" opens recording and uploading; a bird marked "Heard only, not seen" shows so on
  its page and its card, and editing keeps the tick. (Playing an actual recording waits for the upload tests.)

- **More details**: a tree gets growth stage, flowering and fruiting, condition (with "Other…"), height, girth and
  visitors, shown on its page; an animal gets life stage, sex and behaviour instead; a fungus gets growth stage,
  growing on, growth form, cap width, host tree and texture.

Still to come: photo, video and voice-note uploads (they need the storage keys in the test setup).

The tests live in `tests/e2e/`. The database for the test project is rebuilt from the migrations with
`node scripts/build-test-db.mjs`, which writes `supabase/test-database.sql`.
