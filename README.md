# Nietzsche OS 2.6.0

[Open Nietzsche OS on GitHub Pages](https://nietzscheproductions.github.io/Nietzsche-OS/)

Enter your email address and select **Send sign-in code**. Type the six digits from your email into Nietzsche OS. The same email opens the same workspace on another device. A new account starts with an empty workspace. Use **Account → Sign out** when you finish on a shared device.

## How access works

Anyone can visit the sign-in page. Workspaces require an active Appwrite session with a verified email address. The app checks the account before loading data, when restoring a tab and periodically while open. If it cannot verify the session, it locks the workspace. An internet connection is required to open the app.

Appwrite stores one row per account. New browser drafts and the previous recovery snapshot are encrypted with Web Crypto. The draft key is retrieved from account preferences after authentication. This protects the browser copy after sign-out. The server stores the workspace JSON and the key, so this is not end-to-end encryption. Appwrite may remember an active session until you sign out.

## Moving existing work

The app leaves older browser data untouched. Earlier local workspaces do not have verified owners and cannot be automatically assigned to whoever signs in first. If you have a JSON backup, open **Settings → Import JSON** after signing in. If you used the standalone 2.2 file, open that original copy in its original browser and select **Settings → Export JSON** first.

Import replaces the current workspace after confirmation. Export important work first. The previous snapshot can be restored in the same browser. JSON downloads contain readable data. Keep them private.

## Saving

The status button opens Settings. **Cloud synced** means Appwrite confirmed the latest read or write. **Saved here · pending** means the latest edits are in an encrypted browser draft. Reopen the same account in this browser to resume. **Sync paused** lets you retry after a connection problem. If the browser reports a save error, export the workspace before closing.

If the cloud data has changed since the last read, an alert gives you the option to export both copies and choose which to keep. Avoid editing from multiple devices at the same time. The version check and update are separate requests.

## Nietzsche AI

Open **Nietzsche AI** and choose a **Provider**. Sign in with the verified owner account to connect an API. Click **Get key** to open your provider, paste the key into the masked **API key** field and click **Save key**. Choose a **Model** and press **Send** to test it. No deployment is needed to add keys to the existing site.

Your browser encrypts the key before sending it to Appwrite. The key is stored separately from workspace data and backups. **Replace key** and **Disconnect** are available beside a saved connection. Use the provider's own console to revoke a credential. Keep keys out of chat prompts.

The selected model appears below Nietzsche AI. Your selection syncs with your workspace. Switch back to a model to resume its conversation in the same tab. Each provider and model combination has separate history. Switching preserves the question you are typing and unchecks workspace details.

- **Copy & open** copies your prompt and opens the selected website. Paste and choose a model there. The web app controls which models you can use. Copilot and Meta AI are web shortcuts only. If copying is blocked, open **Preview prompt** and select the text manually.
- **Send** appears for the verified owner after [connecting a provider](APPWRITE-SETUP.md#in-app-replies). The picker controls in-app requests. Each answer shows the provider's reported model ID when available, otherwise the requested ID. Provider access, usage limits, and prices depend on your API account.
- **OpenRouter** offers several model families with one key. Choose **More models by ID…** to enter another text model from its [catalog](https://openrouter.ai/models). Select **Use model** to apply it.

Project names and progress, open tasks and due dates are optional. **Preview prompt** shows the current question plus any selected details. In-app requests also include up to three recent exchanges from the same conversation. Earlier answers can contain previously shared details. **New chat** resets the current model's thread. Reload or sign out to clear all in-app conversations. The app does not save chat text in the workspace. The clipboard and external providers have separate histories.

## Running and testing

No build step is needed. See [Appwrite setup](APPWRITE-SETUP.md) for hosting requirements. Run `node --test tests/workspace.test.cjs` on Node.js 24 and `python3 -B tests/test_ai.py` on Python 3.12 after installing `functions/ai/requirements.txt` in your Python environment. These offline tests simulate Appwrite, provider responses, browser storage and DOM controls. No credentials are required.

File entries contain text or metadata. Reminders run inside the app.
