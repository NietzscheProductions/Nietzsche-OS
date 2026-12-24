# Optional Appwrite setup

The browser app loads the pinned 23.0.0 Appwrite Web SDK from jsDelivr only when a project is configured. Local mode works without the SDK.

## Existing workspace

Use your existing Appwrite project, endpoint, database, table and account. No migration script or server-side data changes are required. Confirm your saved workspace before importing a JSON backup.

## New workspace

1. Serve the HTML from a trusted HTTPS origin, or use localhost for development. Register the hostname as a Web platform in Appwrite. A local file can run in browser-only mode. Cloud sessions may fail on file URLs.
2. Turn on email/password authentication. Create a database and a table, for example `nietzsche` and `workspace`.
3. Add string columns `ownerId` and `updatedAt` with room for the account ID and an ISO timestamp. Add a `state` text column large enough for the entire workspace JSON. Check row and column limits before using large documents.
4. Enable row security. Grant authenticated users table-level create access only. Leave broad read, update and delete permissions off. The browser creates each row with the account ID as the row ID and permissions for that owner. Review existing permissions before using an existing table.
5. In **Settings**, enter the project endpoint, project ID, database ID and table ID. Choose **Connect Appwrite**, then **Sign in / Sign up**. Use the regional endpoint shown by your project.
6. The first change in a new account creates the workspace row. Test sign-out and sign-in with a sample record before using important data. Keep API keys out of browser settings.

The optional bucket ID is retained for compatibility. This edition stores text files inside the workspace JSON. The admin view displays diagnostics for accounts with a server-assigned `admin` or `administrator` label. Server-side permissions control access to data.

## AI function

The included `functions/ai/main.py` is unchanged from 2.1. For optional AI, configure a Python function with this entry point and restrict execution to signed-in users. Set `GEMINI_API_KEY` in the function environment. You can set `GEMINI_MODEL` to a model available to your account. Add the function ID in Settings. Never put the provider key in the HTML.

## Reference

- [Web SDK setup](https://appwrite.io/docs/quick-starts/web)
- [Account API](https://appwrite.io/docs/references/cloud/client-web/account)
- [TablesDB API](https://appwrite.io/docs/references/cloud/client-web/tablesDB)
- [Functions API](https://appwrite.io/docs/references/cloud/client-web/functions)
- [Response codes](https://appwrite.io/docs/apis/response-codes)
