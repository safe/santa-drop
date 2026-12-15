# Santa Drop

A mobile-first (iPhone landscape) web game: fly Santa's sleigh over a sleeping town and drop presents down
chimneys before dawn. Plain HTML5 Canvas + vanilla ES modules, no build step, no dependencies.

## Run locally

ES modules need to be served over HTTP (opening `index.html` from `file://` will not work):

```sh
cd santa-drop
python3 -m http.server 8000
# open http://localhost:8000 (on a phone: http://<your-computer-ip>:8000, then rotate to landscape)
```

## Controls

- Touch: drag on the left side of the screen to fly up/down; tap DROP (or the right side) to drop;
  present/coal toggle next to DROP. Pause settings include a left-handed swap.
- Keyboard: Arrow keys / W / S fly, Space drops, C toggles coal, P or Esc pauses. Mouse works too.

## Code layout

- `index.html`, `css/style.css`: screens and HUD (DOM, scaled to a 390px-tall design space)
- `js/main.js`: canvas sizing, fixed-timestep loop (120 Hz, interpolated render), screens, HUD, saving
- `js/game.js`: gameplay, collisions and scoring
- `js/levels.js`: level data, mode tuning, scoring values
- `js/theme.js`: every canvas colour in one place
- `js/entities/*.js`: one draw (and update) module per entity: sleigh, house, present, effects, backdrop
- `js/input.js`, `js/audio.js` (WebAudio synth + music + vibration), `js/save.js` (localStorage)
