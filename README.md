# Snowflakes

Every name grows its own snowflake on a hexagon pixel grid. Save it as a looping GIF to text, or as a print-ready SVG or PNG card.

```sh
npm install
npm run dev      # local page with live reload
npm test
npm run build    # one self-contained file: dist/index.html
```

## How it fits together

| File | What it does |
| --- | --- |
| `src/flake.ts` | Seed to snowflake design, then to lit hexagons. Pure and deterministic |
| `src/card.ts` | Places flake and background on one grid, with the greeting as smooth type; `frameGrid(scene, t)` gives any moment of the loop |
| `src/gif.ts` | Animated GIF encoder, no dependencies |
| `src/text.ts` | Sets the greeting in Inter Tight and traces it to outlines (needs a browser) |
| `src/outline.ts` | Outline tracing and filling, no DOM |
| `src/settings.ts` | Settings, defaults and greeting rules |
| `src/save.ts` | Browser download, or Claude's download prompt when run as an artifact |
| `src/main.ts` | Page controls, preview, gallery and exports |

## Changing the animation

`TIMELINE` in `src/card.ts` sets when the flake shimmers away and regrows, as fractions of the loop. `LOOP` and `FPS` in `src/main.ts` set its length and speed. Backgrounds must look the same at `t = 0` and `t = 1`; the tests check this.
