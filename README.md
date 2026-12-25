# Nietzsche OS 2.9.0

[Open Nietzsche OS on GitHub Pages](https://nietzscheproductions.github.io/Nietzsche-OS/)

Enter your email address and select **Send sign-in code**. Type the six digits from your email into Nietzsche OS. The same email opens the same workspace on another device. A new account starts with an empty workspace. Use **Account → Sign out** when you finish on a shared device.

## ML Studio

[Open the desktop](https://nietzscheproductions.github.io/Nietzsche-OS/#studio) or select **Studio** after signing in. Start in Personal lab or use **+** to create a project. Its records belong to your account. Use the dock to switch tools. Drag a window by its title bar, resize from its lower corner or use **Arrange**. On a phone, each tool fills the desktop.

- **Runs** logs a planned, running, paused or evaluated experiment. Import a JSON evaluation and review the selected epoch before saving. The importer accepts a single object or a report containing rows or scores. Use fractions for accuracy, percentages for accuracy_percent, and JSON numbers for loss and perplexity. No prompts, raw reports or weights are uploaded by the importer. Checkpoint references and dataset IDs visible in the form are part of the saved record.
- **Datasets** records source paths, versions and split notes. **Lab book** keeps observations tied to a project.
- **Compare** shows changes from a baseline only for distinct runs with matching nonempty evaluation set and tokenizer IDs. Accuracy changes are percentage points. Confirm the scoring method and test examples yourself.
- **Research** launches Colab, Kaggle, GitHub, Hugging Face, arXiv and other sites. The desktop records results manually or from JSON. It does not start training jobs or monitor external accounts.

### Browsing controls

[Search and bookmarks](https://nietzscheproductions.github.io/Nietzsche-OS/browser/) opens in an ordinary browser. New external sites launched from Studio ask for permission. **Open once** authorizes one launch. **Always allow** remembers the exact scheme, host and port. Use **Sites → Forget** to withdraw approval. Approvals, bookmarks and search preferences are local to the browser profile and shared by people who use it. Avoid saving private links on a shared computer. In the web version, later navigation and redirects in the external tab are under that browser’s control.

The experimental [Mac browser branch](https://github.com/NietzscheProductions/Nietzsche-OS/tree/browser-preview) adds top-level site checks inside its own WebKit tabs. A one-time approval covers that tab’s current visit. The checks do not filter subresources or replace network controls.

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

The Nietzsche AI tab displays **Coming soon**. Opening it makes no provider requests and does not change your workspace.

## Running and testing

No build step is needed. See [Appwrite setup](APPWRITE-SETUP.md) for hosting requirements. Run `node --test tests/workspace.test.cjs` on Node.js 24. These offline tests simulate Appwrite, browser storage and DOM controls. No credentials are required.

File entries contain text or metadata. Reminders run inside the app.
