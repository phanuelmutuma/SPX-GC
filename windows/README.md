# SPX on the church Windows PCs

Each church PC runs its own copy of SPX, taken from this GitHub repository.
Changes are made on the main (Mac) machine, committed and pushed to GitHub,
and each church PC picks them up with one double-click.

## First-time setup (once per PC)

1. Copy `Install SPX.bat` to the PC (USB stick, or download it from this
   folder on GitHub) and double-click it.
   - It installs Git and Node.js if they are missing (using `winget`), downloads
     SPX into `C:\SPX-GC`, installs its packages, and puts **Start SPX** and
     **Update SPX** shortcuts on the desktop.
   - If the repository is private, Git opens a GitHub sign-in window the first
     time. Sign in once and it is remembered.
2. Double-click **Start SPX** on the desktop.
   - The first time, Windows Firewall may ask about Node.js. Allow it on
     **private networks** if CasparCG, OBS or another PC needs to reach SPX.

## Every service

- Double-click **Start SPX**. A black "SPX server" window opens. **Keep it
  open**. The browser opens the **Service Rundown** after a few seconds.
- The loop (items that play one after another) only runs while the controller
  page is open in the browser.
- To shut down, close the "SPX server" window.

## The rundown: Loop, Sermon, Scripture

- **Loop pill:** press PLAY once and it stays on, moving through its messages
  (welcome, socials, announcements). To change them, open the item and edit
  *Messages*: one per line, written as `Tab text | Main text`.
- **Sermon pill:** press PLAY when the sermon starts. The loop pauses and the
  pill moves between the sermon title and who is ministering. Press STOP (or
  let it time out) and the loop carries on.
- *Show each message for* and *Between messages* set the speed, and whether
  the text just changes, animates out and in, or hides for a while.

## Scripture during the sermon (Scripture desk)

The **SCRIPTURE** box under the preview puts Bible verses on air.

- **Before the service:** click **EDIT** under *Sermon verses*, paste the
  pastor's verses (e.g. `John 3:16; Romans 8:28; Zaburi 23`) and click **DONE**.
- **During the sermon:** press **↓** (or click a verse in the list) to put the
  next verse on air. Long passages are split into screens: **→** / **←** move
  through them. **Esc** takes the verse off and the loop carries on.
- **Unplanned verse:** type it (e.g. `Isaiah 1:18`), press **Enter** to check
  it, and **Enter** again to put it on air.
- The version box (KJV / Swahili / Kikuyu) switches the language, even while a
  verse is on air. **BROWSE** opens the whole Bible for reading, word search and
  installing your own Bible (JSON or XML) on this PC.

## Getting the latest changes

1. Close the "SPX server" window (Update refuses to run while SPX is open).
2. Double-click **Update SPX**.
3. Start SPX again.

The update replaces this PC's projects and rundowns with the latest ones from
GitHub, so the main machine is the place to make lasting changes. Before
updating, the PC's current projects are backed up to
`%USERPROFILE%\SPX-backups\DATAROOT-<date-time>`. New rundowns created only on
this PC are kept.

## Showing the graphics

- **SPX's own renderer, OBS or vMix browser source:** use
  `http://localhost:5656/renderer` (or the PC's IP address instead of
  `localhost` from another machine).
- **CasparCG:** add the server under SPX's application config as usual.
  CasparCG 2.4 or newer is recommended for the Pill / News lower thirds.
