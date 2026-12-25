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

**Copy & open** works without setup. **Send** uses the selected provider's API and may incur charges. Only the designated verified account can use the configured keys. For the existing site, the function and owner permissions are already in place.

### Connect a provider

1. In Nietzsche AI choose a provider, then expand **Connect**. The table below links to each provider's developer console. Create only the keys you plan to use. An OpenRouter key can access multiple model families.
2. In Appwrite, select **Functions → Nietzsche AI → Settings → Environment variables**. Create the corresponding variable and mark it **Secret**. Enter the key there. Keep keys out of the site, repository, model picker, chat and workspace data.
3. Redeploy the function. In Nietzsche AI select **Check**. It checks which keys are configured without calling a provider. A configured key can still be invalid, out of credits or lack model access.
4. Pick a model and press **Send** to use the API. If a provider fails, the draft stays available. The app never retries with a different provider.

| API provider | Appwrite secret | Presets |
| --- | --- | ---: |
| [OpenAI](https://platform.openai.com/api-keys) | `OPENAI_API_KEY` | 6 |
| [Anthropic](https://platform.claude.com/settings/keys) | `ANTHROPIC_API_KEY` | 4 |
| [Google](https://aistudio.google.com/apikey) | `GEMINI_API_KEY` | 5 |
| [xAI](https://console.x.ai/) | `XAI_API_KEY` | 2 |
| [DeepSeek](https://platform.deepseek.com/api_keys) | `DEEPSEEK_API_KEY` | 2 |
| [Mistral](https://console.mistral.ai/) | `MISTRAL_API_KEY` | 2 |
| [Perplexity](https://www.perplexity.ai/account/api/keys) | `PERPLEXITY_API_KEY` | 2 |
| [Groq](https://console.groq.com/keys) | `GROQ_API_KEY` | 3 |
| [OpenRouter](https://openrouter.ai/settings/keys) | `OPENROUTER_API_KEY` | 9 |

OpenRouter also accepts additional text model IDs in `publisher/model` format, optionally ending in `:free`. Automatic routers are excluded. With third-party services such as OpenRouter, prompts can be processed by an upstream model host. Check the chosen provider's pricing and data handling before sharing workspace details.

### Deploy the function for another installation

1. Create an Appwrite function named **Nietzsche AI**. The existing ID `nietzsche-openai` is retained for compatibility. Match it to `config.aiFunctionId` in `index.html`. Use Python 3.12, entrypoint `main.py` and a 30-second timeout. Deploy both `main.py` and `providers.json` from `functions/ai` at the archive root. No packages are required.
2. Grant execute access only to the individual owner's Appwrite user ID. Leave API scopes empty, disable execution logging and keep public execution off.
3. Set `NIETZSCHE_OWNER_ID` as a secret with that same Appwrite user ID. Add the provider keys as described above, then redeploy. The function verifies the account and email status with Appwrite before calling a provider.
4. If changing the preset list, keep `functions/ai/providers.json` and the embedded `aiProviders` array in `index.html` identical. Run the tests in the README. Provider endpoints and request formats are fixed in `main.py`. The browser cannot supply an endpoint or override a key.

## Reference

- [Email OTP](https://appwrite.io/docs/products/auth/email-otp)
- [Session management](https://appwrite.io/docs/products/auth/security)
- [TablesDB permissions](https://appwrite.io/docs/products/databases/tablesdb/permissions)
- [Appwrite function variables](https://appwrite.io/docs/products/functions/environment-variables)
- [OpenAI Responses API](https://platform.openai.com/docs/api-reference/responses/create)
- [Anthropic Messages API](https://platform.claude.com/docs/en/api/messages/create)
- [Gemini API compatibility](https://ai.google.dev/gemini-api/docs/openai)
- [OpenRouter models](https://openrouter.ai/models)
