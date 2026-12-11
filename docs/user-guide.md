# IIC Reading Tools: user and installation guide (#45)

For students, lecturers and testers using the extension in Chrome. Developer setup is in [dev.md](../dev.md); how the parts fit together is in [release-candidate.md](release-candidate.md).

Reading Tools changes how a web page is *shown to you*: spacing, one section at a time, a ruler, less motion and so on. It never changes what the page *says*, never submits a form, and never sends anything off your computer. You do not need to have, or tell anyone about, a disability to use it. Use whatever helps.

## 1. Install (Chrome 120 or newer, on a computer)

1. Download `iic-reading-tools-<version>.zip` from the latest [release](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/releases) and unzip it. You get a `dist` folder.
2. In Chrome, go to `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `dist` folder (the one with `manifest.json` inside).
5. Optional: click the puzzle-piece icon in Chrome's toolbar and pin **IIC Reading Tools** so its icon is always visible.

To update, unzip the new release over the old folder and press the reload arrow on the extension's card in `chrome://extensions`.

## 2. Open the tools

| Where you are | How to open |
|---|---|
| The demo course site (`http://localhost:4173/`) | A round green **Aa** button is already in the bottom corner. Click it, or Tab to it and press Enter. |
| Any other website | Click the extension's icon in Chrome's toolbar, or press **Alt+Shift+A**. The tools run only on pages where you do this. |

You can change the shortcut at `chrome://extensions/shortcuts`.

**Using the keyboard.** When the panel opens, focus moves to its **✕ Close** button. Tab and Shift+Tab move between controls. Enter or Space presses a button, and the Left and Right arrow keys move a slider. **Escape** closes the panel and puts you back where you were on the page. While you type in a box on the page, the tools never take your keys.

**Tip:** the **Aa** button is the last thing on the page you can Tab to. One more Tab leaves the page for Chrome's own toolbar.

## 3. Find your way around the panel

From top to bottom:

1. **Your progress** appears at the top of the panel when **Show progress** is on. While the panel is closed, a thin bar runs across the top of the page instead.
2. **Messages** appear just below. These include the result of **Check this page** and warnings such as "Reading mode couldn't find the main text on this page". Each has a **Dismiss** button.
3. **Quick switches** (in a green frame) are the three most used tools: **Reading mode**, **Stop motion** and **Reading ruler**. Press one to turn it on or off.
4. **More settings** holds every other feature, grouped as *Reading*, *Focus* and *Tools*. A feature's sliders and menus appear only once you turn it on. Each feature has a **Reset this feature** button.
5. **At the bottom:**
   - **Dock toolbar Left / Right** chooses which side of the screen the panel sits on. On a wide screen, the page moves aside instead of being covered.
   - **Reset all settings** asks you first, then turns everything off.
   - **Turn off on this site** removes the tools from this website until you open them again.

Your choices are saved on this computer and come back the next time you open the tools.

## 4. The features

| Feature | What it does | How to use it |
|---|---|---|
| **Reading mode** | Shows only the main text in one calm column, keeping headings, lists, tables, links and image descriptions. | Quick switch. You stay at the paragraph you were reading when you turn it on and off. |
| **Stop motion** | Pauses animations, moving images and videos that play by themselves, where the browser allows it. | Quick switch. If nothing on the page is moving, it tells you, and stops anything that starts moving later. |
| **Reading ruler** | Highlights the line you are reading. | Quick switch. It follows the mouse, or press the **Up / Down** arrow keys after clicking into the text. |
| **Split into sections** | Shows one section of a long reading at a time. A form, video or note box shows with the section it belongs to, and anything you typed is kept. | More settings → Focus. Move with **Previous / Next** in the progress area at the top of the panel. |
| **Hide distractions** | Dims menus, sidebars and banners so the reading stands out. Nothing is removed. | More settings → Focus. |
| **Spotlight** | Keeps the paragraph you are reading clear and greys out the rest. | More settings → Focus. Move with the **Up / Down** arrow keys. If the reading ruler is also on, the arrows move the ruler instead. |
| **Text spacing** | More space between lines, letters, words and paragraphs, a shorter line width, and a clearer font if you want one. | More settings → Reading. Turn it on, then use the sliders. It changes reading text and form labels, not buttons or menus, so a page that is mostly buttons (a sign-in page, say) changes little, and the tools tell you so. |
| **Show progress** | How far through the reading you are, and roughly how long is left. | More settings → Tools. Set **Reading speed** to your own pace. The time is an estimate, not a judgement of how fast anyone *should* read. |
| **Show steps as a checklist** | Turns numbered or "first… then… finally" instructions into a checklist you can tick off. It never invents or rewrites a step. | More settings → Tools. |
| **Show sound alerts** | Shows a visible message when the page starts playing sound, and marks videos that have no captions. | More settings → Tools. If something is already playing when you turn it on, it tells you straight away. It can't hear videos embedded from other websites. |
| **Check this page** | For lecturers and course authors: lists barriers on the page that only its author can fix, such as a video with no captions, sound that plays by itself, a time limit, instructions written as one long paragraph, or lines that look like headings but aren't marked as headings. | More settings → Tools → **Check this page**. The result appears under the progress area, near the top of the panel. It reads the page only and changes nothing. |

## 5. Undo anything

- **Turn a feature off** with its own switch. The page goes back to how it was, at the same place.
- **Reset this feature** puts that one feature back to its default settings.
- **Reset all settings** turns every feature off. It asks you to confirm first.
- **Turn off on this site** removes the tools from this website. Click the extension icon or press Alt+Shift+A to bring them back.

## 6. Privacy

- Everything runs on your computer and works offline. There is no account, no tracking and no AI service.
- The extension saves only your settings, plus the names of websites where you chose **Turn off on this site**, in Chrome's local storage. It does not save what pages you read, who you are, or anything about a disability.
- It asks Chrome for three permissions only: `storage` (to save settings), `activeTab` and `scripting` (to run on the page you opened it on, only when you ask). It does **not** ask to read every website. Details: [privacy and permissions](testing/42-privacy-and-permissions.md).

## 7. What it can't do

- **It can't fix the page itself.** If a video has no captions, a picture has no description or a quiz has a timer, the tools can point it out (**Check this page**) but cannot invent the missing content. The page's author has to fix it.
- **It can't run everywhere.** Chrome blocks extensions on `chrome://` pages, the Chrome Web Store and its PDF viewer. You'll see "Reading tools can't run on this page".
- **Some sites don't cooperate fully:**
  - Reading mode looks for one main article, so it works best on readings and course pages, not on feeds or web apps.
  - Videos embedded from another site (for example YouTube) can't be inspected.
  - Moving images from other websites can't always be paused.
- **No captions or transcripts.** The tools flag missing captions but do not create them.
- **Desktop Chrome only.** Not tested in other browsers or on phones.
- **This build has Company B's reading tools only.** Text size, contrast and read-aloud come from Company A's module. The combined build is on Company A's [`integration/classroom-access`](https://github.com/Patience3/IIC-Visual-Plugin/tree/integration/classroom-access) branch; it is not in the releases here.

## 8. Something went wrong?

- **A feature seems to do nothing:** look for a message near the top of the panel. It usually says why, for example that there's no main text, or that it's a short reading.
- **The page looks odd:** turn the feature off, or use **Reset all settings**. Everything the tools changed is undone.
- **Still stuck:** reload the page. Your settings are kept.
