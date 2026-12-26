# Snowflakes

Vite and TypeScript, no framework and no runtime dependencies. See README.md for the file map.

- Seeds are a promise: the same name must always give the same flake. In `src/flake.ts`, adding, removing or reordering random calls changes every flake. If the "names keep their snowflakes" snapshot fails, treat it as a bug unless the change was intended.
- `flake.ts`, `card.ts` and `gif.ts` stay free of DOM code so they run in tests and scripts.
- Everything is one ink on one paper colour. Make lighter tones by dithering with `thresh()`, not with opacity or extra colours. The one exception is the hidden message, which fades.
- Every animated background must match at `t = 0` and `t = 1`.
- Run `npm test` and `npm run build` before calling a change done.

Read HANDOFF.md for current state, past decisions and next steps.
