# Drive Ingest Setup — Service Account Path

End-to-end instructions for setting up bulk Google Drive ingestion via a GCP service account, then running `scripts/ingest-drive.ts` against the shared course-documents folder.

## Part 1: Create the GCP project + service account (~5 min)

**1. Go to Google Cloud Console**
https://console.cloud.google.com — sign in with any Google account (your personal or NYU works).

**2. Create a new project**
- Click the project dropdown at the top of the page (next to "Google Cloud" logo)
- Click **New Project**
- Name it something like `eg-platform-ingest`
- Leave organization as-is (or "No organization" if it asks)
- Click **Create** → wait ~30 seconds → select the new project from the dropdown

**3. Enable the Drive API**
- In the search bar at the top, type `Google Drive API`
- Click the result → click the blue **Enable** button
- Wait for it to enable (~10 seconds)

**4. Create the service account**
- In the search bar, type `Service Accounts` → click the result (under IAM & Admin)
- Click **+ Create Service Account** at the top
- **Service account name**: `eg-drive-ingest` (the ID auto-fills)
- **Description**: `Reads course documents from shared Drive folder`
- Click **Create and Continue**
- **Grant this service account access to project**: skip — leave blank, click **Continue**
- **Grant users access**: skip — click **Done**

**5. Copy the service account email**
- You're now back on the Service Accounts list
- Find your `eg-drive-ingest` row, copy the email — looks like `eg-drive-ingest@eg-platform-ingest.iam.gserviceaccount.com`
- **Save this email somewhere — you'll need it in Part 2**

**6. Create a JSON key**
- Click your service account email to open its details page
- Click the **Keys** tab at the top
- Click **Add Key** → **Create new key**
- Choose **JSON** → click **Create**
- A `.json` file downloads to your machine — this is your credentials
- Move it somewhere stable, e.g.:
  ```bash
  mkdir -p ~/.config/eg-platform
  mv ~/Downloads/eg-platform-ingest-*.json ~/.config/eg-platform/drive-sa.json
  chmod 600 ~/.config/eg-platform/drive-sa.json
  ```
- **Treat this file like a password.** Never commit it. Add `*.json` patterns to `.gitignore` if you store it inside the repo.

## Part 2: Share the Drive folder with the service account

**1. Open the shared Drive folder**
In Drive (https://drive.google.com), navigate to the folder of course documents you were shared on.

**2. Share it with the service account**
- Right-click the folder → **Share** (or click the Share icon at the top right when inside the folder)
- In the "Add people, groups, and calendar events" field, paste the service account email from Part 1, step 5
- Set permission to **Viewer** (Reader is enough — we only need to download)
- **Uncheck** "Notify people" (the service account has no inbox, the email would bounce)
- Click **Share** (or **Send**)

If sharing fails with "you don't have permission to share this folder," the owner locked it down — message them and ask to either share it directly with the service account email, or temporarily relax sharing restrictions.

**3. Get the folder ID**
- Open the folder in Drive
- Look at the URL: `https://drive.google.com/drive/folders/1aBcDeFgHiJkLmNoPqRsTuVwXyZ`
- The string after `/folders/` is the folder ID — copy it

## Part 3: Set environment variables

In your project root (`/Users/mickeymouse/projects/eg_platform`), set the following — easiest is to add them to `.env.local` (which Next.js auto-loads, and which the ingest script reads via `process.env`):

```bash
# Path to the JSON key from Part 1
GOOGLE_SERVICE_ACCOUNT_JSON=/Users/mickeymouse/.config/eg-platform/drive-sa.json

# Folder ID from Part 2 step 3
GOOGLE_DRIVE_FOLDER_ID=1aBcDeFgHiJkLmNoPqRsTuVwXyZ

# Shared secret — generate any random string (this gates the ingest mutations)
INGEST_SECRET=<paste-output-of-`openssl rand -hex 32`>

# Should already exist from your dev setup
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
```

Generate the secret:
```bash
openssl rand -hex 32
```

**Push the same secret to Convex** so the server side knows it:
```bash
npx convex env set INGEST_SECRET <same-value-as-above>
```

Verify both sides match:
```bash
npx convex env get INGEST_SECRET
echo $INGEST_SECRET   # after `source .env.local` or in a fresh shell
```

## Part 4: Get your courseId

You need the Convex `_id` of the course you're ingesting into. Easiest:

```bash
npx convex run courses:getActive
```

That prints the active course as JSON — copy the `_id` field (looks like `j97abc123...`).

If you want a different course, list them all:
```bash
npx convex run courses:listAll '{}'
```
(adjust to whatever query you have for listing courses)

## Part 5: Dry run, then real run

**Load env vars in your shell:**
```bash
cd /Users/mickeymouse/projects/eg_platform
set -a; source .env.local; set +a
```
(`set -a` makes every variable in `.env.local` get exported.)

**Dry run** — lists what it would ingest, doesn't upload:
```bash
npx tsx scripts/ingest-drive.ts --course <courseId> --dry-run
```

You should see one line per file in the folder + final tally `(would process N files)`. If you get an auth error, double-check that the service account email is shared on the folder and the JSON key path is correct.

**Real run:**
```bash
npx tsx scripts/ingest-drive.ts --course <courseId>
```

Optionally tag everything with a category:
```bash
npx tsx scripts/ingest-drive.ts --course <courseId> --category Syllabus
```

Each file goes through: download from Drive → upload to Convex storage → insert document row → schedule chunk + embed pipeline. The chunking happens asynchronously inside Convex — you can watch it in the admin Documents page or via:
```bash
npx convex logs --tail
```

## Common gotchas

- **"File not found" or 404 on download** → the folder share didn't propagate to all files inside; re-share with "Apply to all items" if Drive offered that option, or wait a minute and retry.
- **"insufficient authentication scopes"** → the script requests `drive.readonly` scope automatically; this means the JSON key path is wrong or the file got truncated. Re-download it.
- **Google Docs (`.gdoc`) listed but not downloaded** → script handles this by exporting them to PDF via the Drive API. If you see "skipped: unsupported MIME type" for Google Docs, the export step failed — check Drive API is enabled in your GCP project (Part 1 step 3).
- **`INGEST_SECRET mismatch`** → set it in both the shell AND on Convex (`npx convex env set …`). They must match exactly.

## Re-running later (incremental sync)

Just run the script again. The `createFromDrive` mutation dedups on `driveFileId` + `driveModifiedTime`: unchanged files are skipped, modified files have their chunks deleted and re-ingested, new files are added. So re-running is safe and cheap.
