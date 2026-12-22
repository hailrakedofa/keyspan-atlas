# Keyspan Atlas

Keyspan Atlas is a **free offline moving timeline and checklist planner**. Enter the day you receive new keys, move, and return old keys. A two-lane access map shows days with both homes, days with neither, and tasks scheduled where you no longer have access.

[![Keyspan Atlas demo: a hatched two-day gap separates the old and new key windows](assets/moving-window.jpg)](assets/moving-window.jpg)

## Try it in one minute

1. [Open the offline HTML on GitHub](dist/KeyspanAtlas.html), choose **Download raw file**, then open the downloaded file in your browser. No installation, sign-in, or internet connection is needed.
2. Review the sample. The old keys are due June 16 and new keys arrive June 19, so **June 17–18 are two full days without either home**. The moving-day box pickup, scheduled one day before June 19, is flagged because it needs the old home.
3. Move **Move day** to June 17 to see the box pickup follow to June 16. Notice that the lift booking on June 17 stays fixed. The diagram also shows that the new move day itself now has access to neither home; this is a scenario to solve, not a suggestion to move that day.
4. For a viable alternative, keep the move on June 19 and edit box pickup to **Old keys due / 0**. That puts it on June 16 without changing moving day. Consider separate storage or another access arrangement for the two-day gap.
5. Use **Start blank** for your own move. Use **Save plan** to keep an editable JSON file that **Open plan** can reopen.

## Outputs

| Output | What's included |
| --- | --- |
| Plan JSON | Your dates, tasks, notes, and completion states. The page does not store them automatically. |
| Checklist CSV | All tasks, their date and timing rule, completion status, and access flags. |
| Calendar ICS | The three anchor dates and open, conflict-free tasks as all-day entries. No invitations or alarms. Import into a temporary calendar first if you want to keep scenario changes separate. Re-import behavior depends on your calendar app. |
| Print checklist | The whole dated checklist, regardless of the on-screen filter. Save as a PDF with your browser's Print dialog if desired. |

[![Checklist with one flagged pickup and a fixed booking date](assets/checklist.jpg)](assets/checklist.jpg)

[Phone-size screenshot](assets/mobile.jpg) · [Download the HTML](dist/KeyspanAtlas.html)

## Planning boundaries

- Dates are **calendar days**. If two handovers occur on one day, the map treats that as one shared day. Confirm actual times yourself before relying on it.
- The map shows the three anchor dates and nearby task dates. The checklist records every task, up to 90.
- Choose **Needs access to → Both homes** for a direct transfer, such as taking a sofa from the old flat straight to the new one. The editor shows the shared dates (or explains there are none). If the old keys are due June 16 and the new keys arrive June 19, June 16 is too early at the destination, June 19 is too late at the origin, and June 17–18 have neither key. Change a handover or plan separate pickup and delivery with storage in between.
- A direct transfer stays **one task**. If either key is unavailable it appears under **Needs attention** and in the CSV, but not in the calendar. When both keys are available, the open task exports once. Completed tasks are not calendar events.
- Existing plan JSON files still open. A saved plan with a **Both homes** task uses format 2 and needs this version of the app; plans without such tasks still save in format 1. Access flags reflect the key dates only, not appointments, travel times or storage.
- Your plan is only in the current tab unless you download it. Opening, replacing, or reloading the tab does not sync data anywhere. Nothing is submitted on your behalf.

## Build and test

Node.js 22+:

```sh
npm run build
npm test
npm ci
npx playwright install chromium
npm run test:browser
```

The build concatenates the source into a single HTML file, with no runtime dependencies or external requests. To verify a downloaded copy, pass its path to `node tests/browser.cjs /path/to/KeyspanAtlas.html`. Set `CHROMIUM_BIN` when using an already-installed executable. The suite exercises the file offline and checks responsive layout, keyboard and touch interactions, imports, exports, accessibility, and print rendering.

To run just the direct-transfer workflow on a downloaded file, use `node tests/shared-access.cjs /path/to/KeyspanAtlas.html`. For this smaller suite, `BROWSER` can be `chromium`, `firefox` or `webkit`; `BROWSER_PATH` optionally selects an installed executable.

## Share

Keyspan Atlas shows how your new and old key dates fit together. Spot days without access, catch tasks scheduled at the wrong home, and take the checklist with you. One file, offline.
