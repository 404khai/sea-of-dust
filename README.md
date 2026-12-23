# Sea of Dust

A desert airship racing game and the workbench it grew out of. Everything runs in the browser with no
build step and no network assets: three.js is vendored, the dunes and sand shaders are generated in
code, and the ships are baked `.bin` sculpts with real cloth membranes.

| Path | What it is |
| --- | --- |
| [`game/`](game/) | **Dune Regatta**: seven ships, Race and Lone modes, four regions, tornadoes, storms, six AI rivals |
| [`airships/`](airships/) | **Wind tunnel**: one ship at a time, cloth sails and wings running on the real wind field |
| [`airships/gallery.html`](airships/gallery.html) | **Gallery**: the seven ships beside the concept art they were modelled from |
| `index.html` | Landing page that opens the race |

## Run locally

Requires Node 18+ (only for the static server; the apps themselves are plain files).

```bash
node game/serve.mjs            # serves the repo root on http://localhost:5320
```

- Race: <http://localhost:5320/game/>
- Wind tunnel: <http://localhost:5320/airships/>
- Gallery: <http://localhost:5320/airships/gallery.html>

`node game/serve.mjs <port> <host>` changes the port and bind address. The server only needs to serve
the repo root, because `game/` reaches `../airships/vendor/three` for its import map.

Deep links work on every route: `?ship=dauntless` preselects a ship in the race and in the wind tunnel.

## Race controls

| | Sand (surfing) | Air (flight) |
| --- | --- | --- |
| A / D, mouse X | carve | bank and turn |
| W / ↑ | hop the hull off the sand | climb |
| S / ↓ | tuck down onto the sand | dive |
| E | pump the sails (accelerate) | — |
| Space or Shift | take off above take-off speed | hold to flap |
| F | — | fold the wings and land |

R resets to the last gate, C cycles cameras, M mutes, I inverts mouse Y, H hides the controls card,
Esc pauses. Gamepad: left stick, A flap/take off, RT pump, LT brake, B fold. See
[`game/README.md`](game/README.md) for the internals and URL flags.

## Tests

```bash
node game/test/controls.mjs              # all seven ships
node game/test/controls.mjs manta shark  # a subset
```

```bash
node game/test/live.mjs                      # checks the deployed site
node game/test/live.mjs http://localhost:5320
```

Production smoke test: loads every route of the deployed site in headless Chrome and fails on any 4xx
response, any console error, a missing menu or gallery, or a screenshot whose pixels show a blank canvas.
Run it after each deploy.

Headless Chrome drives the real input path — keyboard, arrows, mouse and a fake gamepad — and asserts
that right input turns right in surf and flight, and that surfing reaches take-off speed within 5 s.
Needs a local Chrome; set `CHROME=/path/to/chrome` if it isn't on the usual path.

## Deploy

The site is static, so Vercel serves the repository as-is:

1. Import the repo at <https://vercel.com/new>.
2. Framework preset: **Other**. Build command: none. Output directory: `.` (the repo root).
3. Deploy. `vercel.json` already sets the output directory, keeps `/game` and `/airships` resolving to
   their `index.html`, and caches the vendored three.js and baked `.bin` sculpts for a year while HTML
   revalidates on every request.

Any static host works the same way: publish the repository root and make sure directory routes resolve
to `index.html`.

## Repo notes

Nothing here needs secrets or environment variables. The only generated files that are committed are
`airships/ships/baked/*.bin` (ship sculpts), `airships/gallery/*.png` (reference/model pairs) and their
440 px thumbnails in `airships/gallery/thumbs/`.
