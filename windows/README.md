# SPX on the church Windows PCs

Each church PC runs its own copy of SPX, taken from this GitHub repository.
Changes are made on the main (Mac) machine, committed and pushed to GitHub,
and each church PC picks them up with one double-click.

## First-time setup (once per PC)

1. Copy `Install SPX.bat` to the PC (USB stick, or download it from this
   folder on GitHub) and double-click it.
   - It installs Git and Node.js if they are missing (using `winget`), downloads
     SPX into `C:\SPX-GC`, installs its packages, and puts **CFF SPX**,
     **Stop CFF SPX** and **Update CFF SPX** shortcuts on the desktop.
   - If the repository is private, Git opens a GitHub sign-in window the first
     time. Sign in once and it is remembered.
2. Double-click **CFF SPX** on the desktop.
   - The first time, Windows Firewall may ask about Node.js. Allow it on
     **private networks** if CasparCG, OBS or another PC needs to reach SPX.

## Every service

- Double-click **CFF SPX** (the black CFF SPX icon). There is no black window:
  the **CFF SPX icon appears next to the clock** and a note says "Starting...".
  It stops any SPX that is running, gets the latest SPX from GitHub (skipped when
  there is no internet), starts SPX and opens the **Service Rundown**.
- **Right-click the icon next to the clock** for:
  - **Open Service Rundown** (or double-click the icon)
  - **Restart** - stop, update and start again
  - **Stop CFF SPX** - shuts SPX down and removes the icon
  - **Show log** - what happened, if something went wrong
- On Windows 11 a new icon may be hidden under the **^** arrow next to the
  clock. Drag it onto the taskbar to keep it in sight.
- If SPX stops by itself, the icon stays and shows a warning: choose **Restart**.
- Double-clicking **CFF SPX** while it is already running does the same as
  **Restart**: it stops SPX, updates and starts it again.
- CFF SPX keeps this PC's projects and rundowns as they are (they are backed
  up to `%USERPROFILE%\SPX-backups` before each update).
- If another program (e.g. an older SPX) is using SPX's port, CFF SPX closes
  it, closes it again if it reopens, and stops it if it is a Windows service.
- **Stop CFF SPX** on the desktop also shuts SPX down (and removes the icon).

## The rundown: Loop, Sermon, Scripture

- **Loop pill** (blue, the first pill): press PLAY once and it stays on, moving
  through its messages (welcome, socials, announcements). To change them, open the item and edit
  *Messages*: one per line, written as `Tab text | Main text`.
- **Sermon pill** (gold): press PLAY when the sermon starts. It replaces the
  loop on screen and moves between the sermon title and who is ministering.
  When you STOP it, press PLAY on the Loop pill to bring the loop back.
- *Show each message for* and *Between messages* set the speed, and whether
  the text just changes, animates out and in, or hides for a while.

## Scripture during the sermon (Scripture desk)

The **SCRIPTURE** box under the preview puts Bible verses on air.

- **Type a verse** (e.g. `Isaiah 1:18`). Suggestions appear as you type: use
  **↓ / ↑** and **Enter** (or click) to pick one. The card shows **READY**;
  press **Enter** (or click the card) to put it on air.
- Long passages are split into screens: **→** / **←** move through them.
  **Esc** takes the verse off (press PLAY on the Loop pill to bring it back).
- **RECENT** keeps the verses already shown. Click one to put it on air again.
- The version box switches the Bible, even while a verse is on air.
  **Manage Bibles…** at the bottom of that box (or **BROWSE → BIBLES**) adds a
  Bible from a JSON or XML file, removes it, hides it from the list, or changes
  its short name (the name shown on air). Bibles you add stay on this PC only.

## Songs (SONGS tab)

The **SONGS** tab next to **SCRIPTURE** puts song lyrics on air, two lines at a
time, as a lower third that follows the SHOW LOOK. Songs, the set list and the
Bibles come from the church presenter's online library.

- **Sign in once per PC:** open **SONGS → SIGN IN** (the church library
  address is already filled in), type your email, press **SEND CODE**, then
  type the 6-digit code from the email. The PC stays signed in and gets the
  latest songs every minute (**⟳** gets them now). Songs are kept on the PC, so
  they still work without internet.
- Type a title or a few words of the lyrics in the search box to find a song.
- A song's lines are listed by Verse / Chorus / Bridge. Click lines (or press
  **Enter**) to put them on air; **↓ / ↑** move to the next / previous lines.
  **Esc** takes them off.
- If the rundown has no **SONG** item, press **ADD A SONG ITEM**.
- **Look** (bottom of the tab) picks how lyrics show: **Auto** (a white bar, or
  the dark bar with the Christmas themes), **White bar**, **Dark bar**,
  **Full-width band** or **Lyrics only** (no box). It changes the graphic at
  once, even while it is on air. The tab colours follow the SHOW LOOK card.
- Bibles from the library appear in the Scripture version box too.

## Getting the latest changes

**CFF SPX** already gets the latest SPX every time. **Update CFF SPX** does the
same update without starting SPX (use it if CFF SPX will not start).

**This PC's projects and rundowns are always kept**: loop messages, the sermon
and anything else typed on this PC stay as they are after every update. New
projects and rundowns added on GitHub are added. Before each update the PC's
projects are also backed up to `%USERPROFILE%\SPX-backups\DATAROOT-<date-time>`.

To get back text that an older update replaced, copy the rundown file from the
newest backup made before that update (for example
`DATAROOT-...\CFF Thika Kisii Estate\data\Service Rundown.json`) into
`C:\SPX-GC\DATAROOT\CFF Thika Kisii Estate\data\` while SPX is stopped.

## Showing the graphics

- **SPX's own renderer, OBS or vMix browser source:** use
  `http://localhost:5656/renderer` (or the PC's IP address instead of
  `localhost` from another machine).
- **CasparCG:** add the server under SPX's application config as usual.
  CasparCG 2.4 or newer is recommended for the Pill / News lower thirds.
