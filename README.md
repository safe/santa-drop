# Santa Drop

A mobile-first web game for iPhone (portrait and landscape): fly Santa's sleigh over a sleeping town and drop presents down
chimneys before dawn. HTML5 Canvas + TypeScript, bundled with [Vite](https://vite.dev). No runtime dependencies.

## Requirements

- Node.js 20+ (Vite 8 needs 20.19+ or 22.12+) and npm

## Develop

```sh
cd santa-drop
npm install
npm run dev
```

`npm run dev` starts Vite with `--host`, so it prints both a `Local` and a `Network` URL. To test on an iPhone,
connect it to the same Wi-Fi as your computer, open the `Network` URL (e.g. `http://192.168.1.20:5173/`) in Safari,
and play in either orientation. Edits hot-reload.

## Build

```sh
npm run typecheck   # tsc --noEmit only
npm run build       # type-check, then bundle into dist/
npm run preview     # serve dist/ locally (also on your network) to check the production build
```

## Controls

- Touch: drag on the left side of the screen to fly up/down; tap DROP (or the right side) to drop.
- Two difficulty modes that play identically (same steering, physics, chimney size, wind, birds, planes and
  penalties). The only difference: Elf mode (default, for kids) draws the aim guide, a dotted line showing where a
  present dropped now would land; Santa mode has no aim line. The aim guide can also be switched off on the How-to screen.
- Naughty houses (they want coal) have a red NAUGHTY sign in the front yard and a red pennant on the roof.
- Present/coal toggle next to DROP. Pause settings include a left-handed swap (mirrors DROP and the toggle).
- Portrait and landscape both work, and you can rotate mid-level. Landscape shows a 390-unit-tall slice of the world.
  Portrait shows a 440-unit-wide slice with extra sky above the town, and in a level the town sits on a band of
  snow that holds DROP, the toggle and the altitude strip, so no control covers a house. It also runs the simulation at 0.72x pace,
  because less of the town is visible ahead. Arcs, scoring and level length are the same in game time.
  Rotating during a level pauses it, and Resume continues the same run in the new layout.
- Keyboard: Arrow keys / W / S fly, Space drops, C toggles coal, P or Esc pauses. Mouse works too.

## Code layout

- `index.html`: Vite entry; screens and HUD markup (DOM, scaled to a 390px-tall design space in landscape and a
  375px-wide one in portrait; `@media (orientation: portrait)` in `style.css` reflows every screen)
- `src/style.css`: UI styles (imported from `main.ts`)
- `src/main.ts`: canvas sizing, fixed-timestep loop (120 Hz, interpolated render), screens, HUD, saving
- `src/game.ts`: gameplay, collisions and scoring
- `src/levels.ts`: level data, mode tuning, scoring values
- `src/theme.ts`: every canvas colour in one place
- `src/types.ts`: shared interfaces (level data, house, present, particles, save data, settings, theme)
- `src/entities/*.ts`: one draw (and update) module per entity: sleigh, house, present, effects, backdrop,
  powerup (gift-bubble pickups), hazard (birds, planes), fog (fog layer + glowing-nose spotlight)
- `src/input.ts`, `src/audio.ts` (WebAudio synth + music + vibration), `src/save.ts` (localStorage)
- `public/`: copied verbatim into `dist/`: `manifest.webmanifest`, `icons/`, and `_headers`
  (Cloudflare Pages headers: hashed `/assets/*` cached for a year, `index.html` and the manifest `no-cache`)

## Deploy on Cloudflare Pages

Connect the Git repository in Cloudflare Pages (Workers & Pages > Create > Pages > Connect to Git) and use:

| Setting                | Value                         |
| ---------------------- | ----------------------------- |
| Framework preset       | None (or Vite)                |
| Build command          | `npm run build`               |
| Build output directory | `dist`                        |
| Root directory         | *(leave blank)*               |
| Environment variable   | `NODE_VERSION` = `20` (or `22`) |

Every push to the production branch rebuilds and deploys; other branches get preview URLs. The `_headers` file in
`dist/` is picked up automatically.
