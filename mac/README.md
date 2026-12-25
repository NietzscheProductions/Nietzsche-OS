# Nietzsche Studio for Apple silicon

The browser launches the [signed-in ML desktop](https://nietzscheproductions.github.io/Nietzsche-OS/#studio). Each tab is a separate WebKit view. Only the bundled toolbar can send native messages. Web pages have no native message bridge. The app is a development preview with a local signature and no Apple notarization. If software installation is restricted, use the web desktop.

## Controls

- Command-T opens a tab. Command-L focuses the address bar. Command-W closes a tab. Shift-Command-T reopens the last closed address in this session.
- Command-D saves or edits a bookmark. Shift-Command-B opens bookmarks. Change search providers on the start page.
- New top-level external sites prompt for access. Cancel leaves the site closed. Open once accepts a visit within that tab until it changes sites. Always allow remembers the scheme, host and port. Use Sites → Forget to revoke permission.
- The workspace is built in. These controls govern navigation inside the application. A redirect can contact a destination before WebKit asks to display its response. Embedded resources, other applications and external browsers are outside this control.
- Bookmarks and approvals use the macOS user profile. Device users sharing a profile also share these settings. Sign out of the workspace on shared machines.

## Build

Run `sh mac/build.sh` at the repository root with Xcode command line tools and Python 3. The output is `build/Nietzsche.app` for macOS 13 or newer on Apple silicon. The test in `tests/WebKitSmoke.m` uses a disposable CI user profile. It exercises the app’s own WebKit code with scripted response choices. It makes no changes to a live workspace.
