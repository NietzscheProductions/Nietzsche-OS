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

## In-app replies

**Copy & open ChatGPT** works without this setup. **Ask here** uses the OpenAI Responses API, billed separately from ChatGPT. Only the designated verified account can use the function.

1. In Appwrite Functions, use `nietzsche-openai` with Python 3.12, entrypoint `main.py` and a 30-second timeout. Deploy the contents of `functions/ai` with `main.py` at the archive root. It uses only the Python standard library. The function ID must match `config.aiFunctionId` in `index.html`.
2. Grant execute access only to the individual owner's Appwrite user ID. Leave API scopes empty and turn off execution logging. Do not allow public execution.
3. In the function's **Settings → Environment variables**, set `NIETZSCHE_OWNER_ID` to that same user ID. Add [an OpenAI project key](https://platform.openai.com/api-keys) as `OPENAI_API_KEY`. Mark both variables **Secret**. Keep keys out of the browser and repository. Optional `OPENAI_MODEL` defaults to `gpt-5.4-mini`.
4. Redeploy the function after changing variables. Sign in as the owner and select **AI → Check**. This checks configuration without contacting OpenAI. Use **Ask here** for a real request, which uses API credits.

The function verifies the signed-in user with Appwrite before sending a request to OpenAI. It accepts the prompt, optional workspace excerpt and up to three recent exchanges. It sends `store: false`. See the [OpenAI data controls](https://platform.openai.com/docs/guides/your-data) for retention details.

## Reference

- [Email OTP](https://appwrite.io/docs/products/auth/email-otp)
- [Session management](https://appwrite.io/docs/products/auth/security)
- [TablesDB permissions](https://appwrite.io/docs/products/databases/tablesdb/permissions)
- [Appwrite function variables](https://appwrite.io/docs/products/functions/environment-variables)
- [OpenAI Responses API](https://platform.openai.com/docs/api-reference/responses/create)
