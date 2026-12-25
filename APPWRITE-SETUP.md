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

1. Sign in as the verified owner. Open **Nietzsche AI** and choose a provider. **Get key** opens that provider's developer console.
2. Paste the API key into the masked field and select **Save key**. No Appwrite console steps are needed on the existing site.
3. **Key saved** confirms storage. Choose a model and send a message to test provider access. This may incur usage charges. The app never retries with a different provider.
4. Use **Replace key** to change the credential. **Disconnect** asks for confirmation, then clears the saved value for that provider. Revoke keys at the provider if you no longer need them.

The **Check** button refreshes saved connections without calling any AI provider. Legacy keys set as Appwrite function secrets remain managed there. They take precedence and cannot be replaced through the site.

| API provider | Optional server setting | Presets |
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

1. Create an Appwrite function named **Nietzsche AI** with ID `nietzsche-openai`. Match it to `config.aiFunctionId` in `index.html`. Use Python 3.12, entrypoint `main.py`, build command `pip install -r requirements.txt` and a 30-second timeout. Include `main.py`, `providers.json` and `requirements.txt` at the archive root.
2. Restrict execution to the individual owner's Appwrite user ID, set that ID as the secret `NIETZSCHE_OWNER_ID`, leave API scopes empty and disable logging. The function verifies the caller's session and email before accessing the connection table or calling a provider.
3. Create a separate `ai_connections` table with a required `sealed` varchar column of 1,024 characters. Turn row security off. Grant table-level create, read and update only to that same individual user. Grant no other permissions. Match `CONNECTIONS` in `main.py` to your database and table IDs. The function accesses rows with the signed-in owner's Appwrite JWT.
4. Generate a 4096-bit RSA key pair in a trusted environment. Save the Base64-encoded PKCS#8 DER private key only as the function secret `NIETZSCHE_KEY_PRIVATE`. Redeploy after configuring these secrets. Treat this key as permanent for this installation. Losing or replacing it makes existing connections unreadable and requires re-entering provider keys.
5. The browser uses Web Crypto with RSA-OAEP and SHA-256, binding each key to the owner and provider. Only ciphertext is stored in the dedicated table. The function decrypts a submitted key to check its format and later to make provider requests. The browser cannot retrieve saved plaintext through the app. Protect the Appwrite project and the account that publishes this site.
6. Keep `functions/ai/providers.json` and the embedded `aiProviders` array in `index.html` identical when changing models. Run the tests in the README. The function sets all provider endpoints.

## Reference

- [Email OTP](https://appwrite.io/docs/products/auth/email-otp)
- [Session management](https://appwrite.io/docs/products/auth/security)
- [TablesDB permissions](https://appwrite.io/docs/products/databases/tablesdb/permissions)
- [Appwrite function variables](https://appwrite.io/docs/products/functions/environment-variables)
- [OpenAI Responses API](https://platform.openai.com/docs/api-reference/responses/create)
- [Anthropic Messages API](https://platform.claude.com/docs/en/api/messages/create)
- [Gemini API compatibility](https://ai.google.dev/gemini-api/docs/openai)
- [OpenRouter models](https://openrouter.ai/models)
