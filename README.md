# Nietzsche OS 2.2.0

[Open Nietzsche OS on GitHub Pages](https://nietzscheproductions.github.io/Nietzsche-OS/)

By default, edits stay in the browser you use to open the site. To bring in work from a local file, export JSON from that copy and import it through **Settings** on the site. Back up any existing work on the site before importing. For optional cross-device sync, see the [Appwrite setup guide](APPWRITE-SETUP.md).

Open `index.html` in a browser. Local mode works without a server, installer or package manager. The separate standalone HTML download contains the same app. Choose one copy and keep opening it in the same browser and location.

## Moving from 2.1

1. Keep your old file. Export your current workspace first if available. Running this copy does not update a hosted installation.
2. Open the new app. If you used a website, its browser data is associated with that original site and browser profile. Local files may also have separate storage for each file path. If you see sample projects, check the original location before entering new data.
3. On the same origin, the app can copy a local `nietzscheOS` workspace into a separate 2.2 key. The original key is left intact. If the old browser had Appwrite settings, the legacy key may contain a signed-in account's data. In that case use **Settings → Export v2.1 browser copy** for your own records, then import the JSON into the intended workspace.
4. For cloud data, connect to the original Appwrite project and sign in to the same account. A new account opens an empty workspace. To transfer local work deliberately, export the local JSON first and import it while signed in. Import replaces the open workspace after confirmation. It does not merge records.

If the old app lacks an export button, its `adminExport()` function downloads the currently displayed workspace as JSON when run from the browser console on your own old page. Check the projects in the backup before importing. A different browser profile or file location cannot read the original browser storage.

## Saving and recovery

Select the save indicator at the top to open Settings.

- **Saved in browser** means this browser holds the local workspace. Keep a separate JSON backup before changing devices, browser settings or file locations.
- **Saved here · pending** means the browser has a draft for the current user. Edits are grouped for 550 ms and written one at a time. Reopen the same account on the same browser to resume an unfinished save.
- **Cloud synced** means the last read or write was confirmed by Appwrite. Changes from another device are checked when connecting and before writing. There is no live multi-user editing. Use one editing tab or device at a time. The read and update are separate requests, so truly simultaneous writes can still race.
- **Sync paused** means the browser has a copy but the cloud operation failed. Check connectivity and use **Retry**. An unavailable SDK or unverified login opens the separate local workspace. Retry the connection to resume the account draft.
- **Sync conflict** lets you export both copies and choose which one to keep. A missing cloud row requires explicit confirmation before recreation if the app had already loaded it.
- **Browser save failed** or **Not saved** means edits may exist only in memory. Export JSON before closing. For a second-tab warning, export current edits before reloading.
- **Restore previous snapshot** restores the single backup kept before the last import or conflict choice for the current workspace. A new restore, import or conflict resolution replaces this recovery slot. It is not a history of all edits.

Local storage has a size limit and browser policies can block it. Cached data remains on this device after sign-out. Use a private browser profile on a trusted device. Backups are plain JSON and may contain private data.

## Other changes

- Calendar follows the current month and supports month navigation and editable events. New tasks have real due dates and editable status. Task checkboxes work without dragging.
- Project links open the chosen note or file. Notes save as you type. Folder navigation goes up one level.
- Files can store and download text. Older metadata-only entries have no original file bytes. Binary uploads are outside this release.
- Finance uses your own USD ledger. Automations shows optional in-app reminders for events and tasks when you open the dashboard or notifications. No background scheduler is included.
- AI is optional and uses the Appwrite function. Sending a prompt shares project names, progress, task titles and counts with that function and its AI provider.

## Verification

The tests run the inline application code with simulated browser storage, DOM controls, timers and an Appwrite test double. Run `node --test tests/workspace.test.cjs` from this directory on Node.js 24 to repeat them. Node is only needed for these tests. They do not contact an external account or confirm browser layout.

For a manual check, use a separate test profile and a test Appwrite account. Create a note, reload it, and confirm the text. After signing in, check that local notes remain separate. Save a test note, wait for Cloud synced, then reload. Pause network access, edit again, reconnect and choose Retry. Confirm the last edit after a reload. Export and verify the JSON before using the app with important data.
