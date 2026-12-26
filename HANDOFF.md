# Handoff

Where this project stood when it moved here from a Claude chat on 25 December 2026. README.md has the file map, CLAUDE.md has the rules.

## Goal

Pixelated snowflakes, one per name, sent as looping GIFs on iMessage. It began as printed Christmas cards, so SVG, PNG and bleed export still work, but the GIF is now the main output.

## State

Working: flakes, five background choices, greeting, animated preview, names gallery, GIF, SVG and PNG export. Tests, type check and build passed in the chat's Linux workspace.

Not checked yet:
- `npm install` and `npm run dev` on this Mac
- A GIF sent through iMessage to a real phone
- Greetings in non-Latin scripts, very long names, and small or landscape card formats with a greeting

There is no git repository yet.

## Decisions, and what was tried first

- **Hexagon pixels.** Square pixels gave 8-point stars. 60 degree rhombus pixels looked beaded at low resolution and messy at high resolution.
- **Draw branches, then fill nearby hexagons.** Neighbour-counting growth rules stalled or filled into blobs.
- **Shared outline, growth stages, tapering, ridged plates.** Independent random branch lengths looked ugly.
- **Ink range (`MIN`, `MAX` in `src/flake.ts`).** Sparse designs get more branching and dense ones get less, until they fall in range.
- **Shade by branch level.** Dithering edges alone lost the spine and twig hierarchy. A dithered halo outside strokes brought the blobs back.
- **Ordered dither on straight rows and columns.** Random noise looked dirty. Indexing on the slanted hex axes made diagonal streaks.
- **Lower resolution, around 40 to 70.** The dither pattern is more interesting when each hexagon is visible.
- **Digital only.** Cards will be texted, not printed, so design for the GIF on a phone. The print exports still work but don't drive decisions.
- **Smooth greeting, Inter Tight SemiBold.** Lettering built from hexagons looked rough. It is traced to outlines, so SVGs don't need the font.
- **GIF over MP4.** It loops inline in iMessage, and two colours suit the format.
- **First frame is the finished card.** Still previews then show the full flake.
- **Falling flakes dissolve near text and the main flake.** Clipping them left fragments that looked like stray letters.

## Hosted copy

A private copy runs as a Claude artifact: https://claude.ai/artifact/3jbNu49ovNqBAsTP99dHL3

It does not sync with this folder. To update it, run `npm run build` and replace its page with `dist/index.html`. Saving there relies on the artifact's `downloads` capability, handled in `src/save.ts`.

## Next

1. Run it on this Mac and text a GIF to a phone.
2. Save a GIF for every name in the gallery at once, probably as one zip.
