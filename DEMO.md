# CampusDrive walkthrough · 2 minutes 40 seconds

Before recording, prepare two different workspaces in separate browser profiles and four small PDFs with the same filename but visibly different contents. Create a share link at least ten minutes before recording and retain that file. Hide all credentials and invite codes during recording.

- 0:00–0:20 Show the live app, health JSON and matching GitHub commit. Point out the four layers in the architecture.
- 0:20–0:40 Create a workspace. Explain how an owner gives a member the invite code and how returning users sign in with the ID.
- 0:40–1:10 Upload four versions. Open history, restore an older version and preview it. Upload the same bytes with a different name and show unchanged usage.
- 1:10–1:35 Show an over-quota rejection with exact numbers. Remove an unshared file and point to the new remaining space.
- 1:35–2:00 Open a fresh share in a private window. Show the earlier expired link returning 410. Show the guest download in Activity.
- 2:00–2:25 Show the second tenant’s separate list and the isolation test in vault.test.js. Explain why knowing a file ID is insufficient.
- 2:25–2:40 Show the usage chart and explain why a Render restart preserves cloud data. Mention AI assistance and your own contributions.

## Viva practice

1. Change minutes in config.js locally. Explain why existing links keep their stored expiry.
2. Explain how a revision conflict prevents simultaneous uploads from silently exceeding quota.
3. Trace an upload from public/app.js through server.js to store.js and schema.sql.
4. Explain why object deletion waits for the final reference and why a failed cleanup can leave unreferenced bytes.
5. Explain the 800-user bottleneck using the README calculation.
