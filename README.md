# Nietzsche OS 2.17.0

[Open Nietzsche OS on GitHub Pages](https://nietzscheproductions.github.io/Nietzsche-OS/)

Enter your email address and select **Send sign-in code**. Type the six digits from your email into Nietzsche OS. The same email opens the same workspace on another device. A new account starts with an empty workspace. Use **Account → Sign out** when you finish on a shared device.

## Automations

[Open Automations](https://nietzscheproductions.github.io/Nietzsche-OS/?v=217#automations) and select a template or **New automation**. Choose a trigger and action, then review the live preview. Clear **Enable on save** to keep a rule paused. Existing reminders continue to work. Templates stay inactive until you save and enable them.

- Match task deadlines or completions, calendar dates, deal stages, deals without open follow-ups, contact statuses, due CRM follow-ups or evaluated runs saved in ML Studio. The live Training Monitor feed stays separate. Filter by text or source project where available.
- Show a reminder on the dashboard, create a task, schedule an event or raise an open task’s priority. A task created for a CRM record is a linked follow-up. Task and event titles accept `{name}`, `{date}`, `{project}` and, for saved evaluations, `{epoch}`. Tasks are created immediately with the selected due date.
- Use daily, weekday or weekly schedules in the current device’s local time. Checks run at sign-in, on edits, when the tab becomes visible and about once a minute while it is visible. Keep the app open and signed in. A late start can run today’s schedule, but past days are skipped. There is no background service or external messaging.
- **Preview** shows matches without changing them. **Run now** applies pending actions once, even for a paused rule. **Check now** evaluates all active rules. **Run history** links to the resulting task or event. Reminders display current matches without adding history entries.

A rule acts once per matching record and occurrence, such as a due date, deal stage, evaluated epoch or scheduled day. Renaming an item or reloading the app does not replay that action. Generated tasks and events can appear in reminders but cannot trigger further writes. More than 25 pending actions for a rule require review. Open **Preview** to apply a batch of 25 and pause for review, or narrow the rule. A sync conflict pauses automatic changes. Importing a JSON file pauses rules that can make changes until you explicitly enable them again.

## CRM

[Open CRM](https://nietzscheproductions.github.io/Nietzsche-OS/?v=215#crm) after signing in. Each account uses its existing private workspace. Older contacts keep their details and custom statuses. Matching company names are grouped without regard to case or extra spaces.

1. Choose **New contact** or **Import CSV**. Type a company name to create it or choose an existing one. Open a contact or company to edit it, review related deals, record a call, email, meeting or note, and schedule a follow-up. You can also find records with Command-K or Ctrl-K.
2. Choose **New deal**, link a contact or company, and enter a USD value. Drag a deal between open stages or use its stage menu to mark it won or lost. **Pipeline → List** includes closed deals. Stage changes set a default probability, which you can adjust in **Edit** for an open deal. Forecast adds each open amount multiplied by its probability. Win rate uses only closed deals. These metrics cover the whole workspace. Deal values do not create Finance entries.
3. **Follow-ups** use the same records as Tasks. Open follow-ups also appear on Calendar. Edit or complete one from any of those views. A contact shows activity on its deals, and a company includes activity for linked contacts and deals. Logging an email or a call records it manually. No messages or automated reminders are sent.

For contact import, use a comma-separated file with a header row and a Name column. Optional fields are Company, Job title, Email, Phone, Status, Source, Tags and Notes. Review the preview before confirming. Imports skip invalid rows, matching email addresses, and matching names plus company when email is blank. The limit is 1,000 rows and 1 MB per import.

**Export CSV** downloads the filtered contacts, companies or deals. Use **Settings → Export JSON** for a full backup with relationships, tasks and history. Keep exported files private.

## ML Studio

[Open the desktop](https://nietzscheproductions.github.io/Nietzsche-OS/#studio) or select **Studio** after signing in. Start in Personal lab or use **+** to create a project. Its records belong to your account. Use the dock to switch tools. Drag a window by its title bar, resize from its lower corner or use **Arrange**. On a phone, each tool fills the desktop.

**Runs** connects automatically to the owner-private Training Monitor. If prompted, choose **Sign in** for the monitor, return to [ML Studio](https://nietzscheproductions.github.io/Nietzsche-OS/?v=2160#studio) and select **Refresh**. Studio checks for updates every five seconds while Runs or Compare is open and the workspace is visible. It reconnects after the workspace verifies your session again.

- **Auto** follows the active model and **Latest evaluation** follows its latest scores. Choose a version or epoch to hold it in view. **Earlier results** loads older reports. Live training loss, the latest checkpoint in Drive and the selected evaluation can refer to different epochs.
- **Checkpoint folder** opens the model’s Drive folder. Model weights stay in Drive. The feed is read-only across projects. **Review & save** opens a copy of the selected results for this project. Only choosing **Save run** stores that copy. Future updates leave it unchanged.
- **Compare** includes saved monitor evaluations alongside your project runs. To calculate changes, review and save two runs with matching, nonempty evaluation set and tokenizer IDs. Confirm the scoring method and test examples yourself. Accuracy changes are in percentage points.
- **Log run** records a planned, running, paused or evaluated experiment. Import a JSON evaluation and review the selected epoch before saving. The importer accepts a single object or a report containing rows or scores. Use fractions for accuracy, percentages for accuracy_percent, and JSON numbers for loss and perplexity. No prompts, raw reports or weights are uploaded by the importer. Checkpoint references and dataset IDs visible in the form are part of the saved record.
- **Datasets** records source paths, versions and split notes. **Lab book** keeps observations tied to a project.
- **Research** stays in the Studio dock and shows **Coming soon**, like Nietzsche AI. Opening it leaves your workspace and bookmarks unchanged.
- **Training Monitor** is a native OS page: its charts, telemetry, checkpoint tables, quality gates and comparisons render in the Nietzsche OS DOM, not an embedded website. [Open the monitor](https://nietzscheproductions.github.io/Nietzsche-OS/#monitor). The separate owner-private Training Monitor service supplies read-only projected JSON through a hidden authenticated data connection restricted to the Nietzsche OS origin. The feed keeps private results in memory. Raw reports, model files and credentials stay out of workspace saves and source control. If authentication is required, use the dashboard’s Sign in link and Refresh; the native page stays in the OS. Browser sign-in still controls access to the private data. The native monitor retries interrupted iframe connections with bounded backoff. If Safari or another browser blocks cross-site sign-in, select Connect data window in the monitor notice. The small first-party authenticated data-only window must remain open while monitoring. An isolated MessagePort is paired to the exact Nietzsche OS origin; its opener is disconnected after pairing. No credentials, private training data, or dashboard UI are shown in that window.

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

No build step is needed. See [Appwrite setup](APPWRITE-SETUP.md) for hosting requirements. Run `node --test tests/*.test.cjs` on Node.js 24. These offline tests simulate Appwrite, browser storage and DOM controls. No credentials are required. With Python Playwright and its Chromium and WebKit browsers installed, run `python3 tests/web_tabs.py` for offline browser tests.

Run `python3 tests/automations_browser.py` for the automation editor, preview, CRM follow-ups, reminders, schedule, run history and backup import checks. Run `python3 tests/crm_browser.py` with Python Playwright and Chromium to exercise CRM in a simulated signed-in workspace. Set `CHROMIUM_PATH` if using a local browser executable.

Run `python3 tests/studio_training.py` with Python Playwright for the automatic feed, history, private sign-in and workspace cleanup tests. Set `CHROMIUM_PATH` for a local executable and `WEBKIT_PATH` to include WebKit. The tests simulate both accounts and all training data.

File entries contain text or metadata. Reminders run inside the app.
