# Nietzsche OS 2.4.0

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

## Ask ChatGPT

Open **AI** and write a question. Project names and progress, open tasks and due dates are optional. Both choices start off. Use **Preview what gets copied** to review the text. **Copy & open ChatGPT** puts it on the clipboard and opens [ChatGPT](https://chatgpt.com/) in another tab. Paste, review and send. This works without an API key. If copying is blocked, select and copy the preview manually.

**Ask here** appears for the designated owner once the [Appwrite function](APPWRITE-SETUP.md#in-app-replies) is configured. This sends your question, selected details and up to three recent exchanges through Appwrite to the OpenAI API. Earlier answers may mention previously shared details. Choose **New chat** to start without that history. In-app chat history stays in tab memory and clears on reload or sign-out. Text copied to the clipboard and conversations in ChatGPT are separate.

## Running and testing

No build step is needed. See [Appwrite setup](APPWRITE-SETUP.md) for hosting requirements. Run `node --test tests/workspace.test.cjs` on Node.js 24 and `python3 -B tests/test_ai.py` on Python 3.12. These offline tests simulate Appwrite, OpenAI, browser storage and DOM controls. No credentials are required.

File entries contain text or metadata. Reminders run inside the app.
