# Feature team: what Core has ready

Company A has not agreed the shared plan yet. Build against it anyway.

The toolbar you see is still a placeholder. The real toolbar belongs to the UI team. Your reading mode is not registered yet. That is your work.

## What you can use

Your feature is one object with `init`, `apply`, and `teardown`. The toolbar draws your controls from the `settings` and `controls` you declare. You do not build a second toolbar. You do not save settings yourself.

Ask for the text you should change with `contentRoot()`. That is the original reading, until you open a clean copy. `mainContent()` always stays the original page.

When the clean copy is on the page, tell everyone:

```ts
ctx.bus.emit('view:changed', { root: view });
```

`view` must already be on the page. When you close the copy:

```ts
ctx.bus.emit('view:changed', { root: null });
```

`apply` already keeps the reader on the same paragraph. You do not add your own scroll for that. Number the blocks with `blocksIn` from `@iic/core`, and pass it the original reading from `mainContent()`. Do not pass the whole page. A course menu outside that reading is not a block, and counting it would land the reader on the wrong paragraph. On the clean copy only, stamp each block with `data-iic-anchor`. The value is that block's place in the `blocksIn` list, starting at 0. The same function counts `h1`, `h2`, `h3`, `h4`, `h5`, `h6`, `p`, `li`, `blockquote`, `pre`, `table`, and `figure`. Do not write that attribute on the live page. Put `data-iic-reading-view` on the copy itself.

Change the page only through `ctx.style`. `setToken(name, null)` removes a token. `addRules` and `removeRules` turn a style sheet on and off. Core deletes what you added when the feature stops.

You may set these tokens:

```txt
--iic-font-family
--iic-line-height
--iic-letter-spacing
--iic-word-spacing
--iic-paragraph-spacing
--iic-max-line-length
--iic-motion
```

You may read Company A tokens. You may not set them:

```txt
--iic-font-scale
--iic-fg
--iic-bg
--iic-link
--iic-contrast-mode
```

Put `!important` on any property that must beat the page. Core wraps your rules in `@layer iic`.

There is no font menu yet. The permission is open. Your spacing feature adds the control.

## How to connect your feature

1. Put the package at `modules/b-cognitive`. Name it `@iic/b-cognitive`. Depend on `@iic/core` with `workspace:*`. Export the feature from `src/index.ts`.
2. In `extension/package.json`, add `"@iic/b-cognitive": "workspace:*"`.
3. In `extension/src/modules.ts`, import it and add it to `MODULES`. Leave the line spacing sample in the list until your spacing feature replaces it.

```ts
import { readingMode } from '@iic/b-cognitive';

export const MODULES: IicModule[] = [lineSpacingStub, readingMode];
```

4. From the repo folder, run `pnpm install`.
5. Put tests in `modules/b-cognitive/test`. They run with `pnpm test`.

The id looks like `b.reading-mode`. `owner` is `'B'`. `apiVersion` is `1`. The title says what the feature does, never who it is for.

## Test it in Chrome

From the repo folder, with Node 24 and pnpm ready:

```sh
pnpm install
pnpm build
pnpm demo
```

Leave `pnpm demo` running. The page is http://localhost:4173/

In Chrome:

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Click Load unpacked and choose the `dist` folder in this repo. If it is already loaded, click the reload icon on that card.
4. Open http://localhost:4173/
5. A green **Reading tools** button sits at the bottom right. Click it.
6. The panel says it is a development build. Turn **Wider line spacing** on. The lines of the reading get taller. Drag **Line spacing** and the lines change while you drag.
7. Click **Reset this feature**. Wider line spacing turns off, the lines return to normal, and a note in the panel says the feature was reset.
8. Turn wider line spacing on again. Scroll until paragraph 12 is at the top of the window. Paragraph 12 stays at the top.
9. Click **Reset all settings**, then **Yes, reset everything**. Paragraph 12 stays at the top, and the lines return to normal.

The paragraph that stays is the one at the top of the window.

## Limits

`preservePlace` only scrolls the window. If the reading scrolls inside a box, the reader is not kept on the same paragraph yet.

Then stop the demo with Control C and run:

```sh
pnpm test
pnpm test:e2e
```

You should see 37 passed, then 4 passed.
