# Nietzsche OS 2.13.1

[Open Nietzsche OS on GitHub Pages](https://nietzscheproductions.github.io/Nietzsche-OS/)

Enter your email address and select **Send sign-in code**. Type the six digits from your email into Nietzsche OS. The same email opens the same workspace on another device. A new account starts with an empty workspace. Use **Account → Sign out** when you finish on a shared device.

## ML Studio

[Open the desktop](https://nietzscheproductions.github.io/Nietzsche-OS/#studio) or select **Studio** after signing in. Start in Personal lab or use **+** to create a project. Its records belong to your account. Use the dock to switch tools. Drag a window by its title bar, resize from its lower corner or use **Arrange**. On a phone, each tool fills the desktop.

- **Runs** logs a planned, running, paused or evaluated experiment. Import a JSON evaluation and review the selected epoch before saving. The importer accepts a single object or a report containing rows or scores. Use fractions for accuracy, percentages for accuracy_percent, and JSON numbers for loss and perplexity. No prompts, raw reports or weights are uploaded by the importer. Checkpoint references and dataset IDs visible in the form are part of the saved record.
- **Datasets** records source paths, versions and split notes. **Lab book** keeps observations tied to a project.
- **Compare** shows changes from a baseline only for distinct runs with matching nonempty evaluation set and tokenizer IDs. Accuracy changes are percentage points. Confirm the scoring method and test examples yourself.
- **Research** stays in the Studio dock and shows **Coming soon**, like Nietzsche AI. Opening it leaves your workspace and bookmarks unchanged.
- **Training Monitor** opens the existing private Nietzsche dashboard as a standard OS page. [Open the monitor page](https://nietzscheproductions.github.io/Nietzsche-OS/#monitor). Training Monitor opens as its own standard sidebar page, next to Tasks and the other OS pages. The ML Studio dock shortcut opens that same page. The private dashboard is embedded directly in the content area, with no browser toolbar or nested Studio window. If ChatGPT sign-in is required, select Sign in, then reload the monitor from the same OS page. It retains its separate ChatGPT authentication and Google Drive authorization; Nietzsche OS never receives telemetry or connector credentials. If embedded authentication is blocked by the browser, use **Sign in** to access the private dashboard in its own top-level page.

If a previously loaded monitor link shows “Maximum call stack size exceeded”, open the [refreshed dashboard](https://nietzscheproductions.github.io/Nietzsche-OS/?v=2131) in the same browser and select **Training Monitor**. Keep the browser’s site data so any pending drafts remain available.

### Browsing controls

[Open the standalone browser](https://nietzscheproductions.github.io/Nietzsche-OS/browser/) to browse sites or access existing bookmarks. Choose **+** to open a tab or use the star to bookmark the starting link. Reloading or closing the browser ends those tabs.

**Open once** allows a visit. **Always allow** remembers that exact scheme, hostname and port. Use **Sites → Forget** to ask again on the next visit. Approvals, bookmarks and search preferences stay in this browser profile and are shared by people using it. Avoid saving private links on a shared computer. Web search starts with Bing unless you have a saved preference. The start page also offers Wikipedia, Google and DuckDuckGo.

- Supported HTTPS pages load in separate sandboxed frames. The exact private training monitor origin can use its own origin for authenticated API calls, while all other websites use the existing more restrictive sandbox. A per-tab content policy restricts the page to the approved origin. Redirects or links to another site may be blocked. When only a destination origin is available, Nietzsche offers its home page. Paste an exact link into the address bar to request it directly. The site may still load resources from elsewhere.
- Other sites can disable embedding. GitHub and Hugging Face offer optional public repository or model searches here. Submitting one sends the query to the indicated catalog after site approval. The full sites, Colab, Kaggle and some search engines may require an external browser. Choose **Open externally** only if you want to leave Nietzsche.
- Some blocked pages look blank because browsers hide loading details. Use **Page not showing?** to see options. Sign-in, storage, pop-ups and downloads can be limited inside tabs. The address bar, history, reload, star and external link refer to the addresses opened through Nietzsche. Links followed inside another site's page can change its contents without reporting the new URL.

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

No build step is needed. See [Appwrite setup](APPWRITE-SETUP.md) for hosting requirements. Run `node --test tests/workspace.test.cjs` on Node.js 24. These offline tests simulate Appwrite, browser storage and DOM controls. No credentials are required. With Python Playwright and its Chromium and WebKit browsers installed, run `python3 tests/web_tabs.py` for offline browser tests.

File entries contain text or metadata. Reminders run inside the app.
