# Nietzsche OS v2.1.0 — Appwrite

This build removes Firebase. It uses Appwrite's Web SDK from a CDN, so the browser app does not require Node.js. Appwrite's current web quick start documents CDN loading and browser use of Client, Account, and TablesDB.

## Console setup
1. Open https://cloud.appwrite.io/console and create a project.
2. Add a **Web** platform and add your hostname. `localhost` is supported for local testing.
3. Create a database, e.g. ID `nietzsche`.
4. Create a table, e.g. ID `workspace`.
5. Create columns:
   - `ownerId` (Varchar/Text)
   - `state` (Text)
   - `updatedAt` (Varchar/Text)
6. Enable **Row security**. At table level, allow authenticated users to CREATE rows. Keep broad READ/UPDATE/DELETE off. The app sets per-user row permissions when creating a workspace row.
7. Optionally create a Storage bucket such as `files`. Enable file security for per-file permissions.
8. Enable email/password authentication.

## Connect the app
Open `index.html` → Settings → Appwrite and enter the endpoint, project ID, database ID, table ID, optional bucket ID, and optional AI Function ID.

## Admin role
For the browser prototype, the Admin Console checks whether the current Appwrite user has the label `admin`. Add that label through a trusted Appwrite administration workflow. Do not add privileged labels from browser code. Appwrite labels are part of its user organization/permission model.

## AI
Create an Appwrite Function in the Appwrite Console. Functions can be created from the Console and support multiple runtimes, including Python. Set the function to allow authenticated users to execute it. Add `GEMINI_API_KEY` as a protected environment variable and use `functions/ai/main.py`. The browser calls the Appwrite Function; the Gemini key stays server-side.

The included AI function accepts JSON `{ "prompt": "...", "context": "..." }` and returns `{ "text": "..." }`.

## No local Node
You can keep using the standalone `index.html`. You only need Appwrite's browser SDK and Appwrite Cloud.
