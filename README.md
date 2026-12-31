# Biyahe Pinas

An original 3D property trading game for one shared screen, with phones as controllers. Built for Cloudflare Workers.

    npm install
    npm run dev       # local preview at http://localhost:8787
    npm test          # rules and face-geometry tests, including hundreds of simulated games
    npm run deploy    # needs a Cloudflare login

Open the deployed address on the TV or laptop and choose "Play with phones". Phones scan the QR code.
Phone cameras and shake-to-roll need https, which the deployed address has. Without motion access, players swirl the dice with a finger.

If you deployed the earlier version as `deed-rush`, this one deploys as a new Worker called `biyahe-pinas`.

## Layout
- `src/worker.js` creates rooms. Each room is a Durable Object that owns the game, the dice and the deal codes.
- `public/js/engine.js` rules, board checker and auto-player, shared by the server, the host and the phones.
- `public/js/byahe.js` converts Biyahe Pinas style board files.
- `public/js/main.js` host screen. `public/play/` phone controller. `public/js/net.js` reconnecting socket.
- `public/js/world.js` shared scenery. `public/js/pinas.js` Philippine landmarks, homes, pieces and boats.
- `public/js/director.js` cameras. `dice.js`, `pieces.js`, `paint.js`, `sound.js`, `kit.js` the rest.
- `public/js/land.js` landmarks for the extra levels. `looks.js` their skies, corners, scenery and pieces.
- `public/js/surface.js` procedural materials (wood, brick, thatch, leaves and so on), soft edges, baked contact shadows and sky reflections.
- `public/boards/` the ten levels; `index.json` lists them. `scripts/make-levels.mjs` writes eight of them. `scripts/make-pinas.mjs` rebuilds the Philippine one from `scripts/byahe-source.json`.

- `public/js/bots.js` computer players: moves, bids and which deals they accept.
- `public/js/cast.js`, `cast.json` ready-made characters (an invented face, nobody's scan).
- `public/play/shake.js` the dice on the phone: motion sensor, finger swirl, throw.
- `public/fonts/` Barlow, Barlow Semi Condensed, Gabarito and Alfa Slab One (Open Font License).
- `public/js/extras.js` Diskarte mode: cards, news, secret goals, 5-6 loans.
- `public/js/modern.js` present-day scenery, traffic, weather, city homes and six more pieces.

## Face scan
- `public/play/face.js` scans with the selfie camera on iPhone and Android. MediaPipe Face Mesh runs on the phone.
- `public/js/facemath.js` solves depth from the front and turned views. `public/js/head.js` builds the 3D head.
- Video never leaves the phone. The finished face is stored with the room, sent only to the big screen, and deleted when
  the player removes it, is removed from the room, or the room closes (24 hours after the last activity).
- The phone keeps a copy in its own browser storage so the player can reuse it; "Remove my face" clears that too.
- `ios/DeedRushFace.swift` is an optional iPhone app that uses the TrueDepth camera through ARKit. It is untested source.
  Web pages cannot read TrueDepth data, so this app is the only way to use that sensor.

## Levels
Pilipinas, Metro Manila, Luzon Road Trip, Visayas at Mindanao, Tara Kain, World Tour, Asia Express, Grand Europe, Kalawakan and Harbour City.
To add one: write it in `scripts/make-levels.mjs`, run `node scripts/make-levels.mjs`, import the JSON in `src/worker.js`, and put a 384x240 picture in `public/img/levels/`.

## Board files
"Load a board" takes either this game's format or the Biyahe Pinas format. 40 spaces, with `start`, `brig`, `rest` and `patrol` at 0, 10, 20 and 30.
`"theme": "pinas"` switches on the Philippine set (`world` and `space` are the others; `look` picks a variant; `news` can hold the level's own news), and a space's `"model"` picks its landmark, such as `vigan` or `naia`.

## Computer players and turn timer
The room server plays for computer seats, and for a player whose phone has dropped out if the host taps "Let the computer play".
They answer trades at once, with no phone to meet. The optional turn timer rolls, passes or ends the turn when it runs out.
With no phone or screen connected, both stop and wait.

## Not built yet
Phone hand-over for rent (it is paid automatically).
three.js and cannon-es load from a public CDN. Bundled: qrcode-generator (MIT), jsQR (Apache 2.0),
and MediaPipe Face Mesh in `public/play/vendor` (Apache 2.0).
