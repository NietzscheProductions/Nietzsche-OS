# Nietzsche OS cloud setup

GitHub Pages serves the browser app. The existing site uses Appwrite for email codes, identity and workspace storage. Supabase is separate and is not queried by the site.

## For a separate installation

1. Serve the app over HTTPS. In Appwrite, register the exact hostname as a Web platform. Enable the Account and TablesDB services and email OTP authentication.
2. Create a TablesDB table with row security enabled. Grant only `create("users/verified")` at table level. Keep table-wide read, update and delete permissions empty. Use three required columns.

   | Column | Type |
   | --- | --- |
   | `ownerId` | Varchar, 64 characters |
   | `updatedAt` | Varchar, 40 characters |
   | `state` | Medium text |

3. Set the public `config` values in `index.html` to the regional endpoint, project ID, database ID and table ID. Keep server keys out of the repository. The web SDK is pinned to 23.0.0 with a subresource integrity check. When upgrading the SDK, update both the URL and integrity value.
4. Sign in using an address you control. A new workspace row is created on the first edit. Its ID and owner field match the authenticated user ID. The app sets read and update permissions for that owner. Check that another account starts with a separate workspace before using real data.
5. The app stores a random browser-draft key in the owner's Appwrite preferences under `nietzscheDraftKeyV1`. Preserve that preference when updating account settings. Losing the key makes pending drafts and local recovery snapshots unreadable. Protect Appwrite administrative access.

## Optional AI

Configure the Python function at `functions/ai/main.py` with restricted execution permissions. Set `GEMINI_API_KEY` in the function environment and optionally set `GEMINI_MODEL`. Enter its public function ID in the site configuration and deploy the updated HTML. Sending a message shares the prompt, project names, progress, open task titles and counts with that function and the configured AI provider.

## Reference

- [Email OTP](https://appwrite.io/docs/products/auth/email-otp)
- [Session management](https://appwrite.io/docs/products/auth/security)
- [TablesDB permissions](https://appwrite.io/docs/products/databases/tablesdb/permissions)
