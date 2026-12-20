# Contributing

Thanks for wanting to help. This is a small, experimental project: issues, ideas, tuning reports from
your own webcam and pull requests are all welcome.

## Getting it running

You need Node 20.19 or newer, Chrome or Edge, and (for the real thing) a webcam.

```
npm install
npm run dev
```

`npm run dev` downloads the hand model (8 MB, once) and serves the deck at http://localhost:5183.
Without a camera it falls back to the mouse; `http://localhost:5183/?fakecam&auto` runs with a
synthetic camera.

## Before you open a pull request

1. `npm run build` passes.
2. The simulated-hands suite passes. Open `http://localhost:5183/?fakecam&auto` in a 1600×900 window
   and run in the console:

       (await import('/tools/qa.js')).run()                 // expect failed: 0
       (await import('/tools/qa.js')).fuzz({ minutes: 3 })  // expect problems: []

   If you changed a panel's layout or its text, also run the cut-off text check there:

       (await import('/tools/clip.js')).run({ eachGame: true })  // expect []

3. If you changed how a gesture behaves, add or update a scenario in `tools/qa.js`, and say in the pull
   request whether you tried it on a real camera. Simulated hands cannot tell you how a camera behaves.
4. If you changed a threshold in `src/config.js`, say what you saw that made you change it. A line or
   two from a session log is ideal.

Keep changes small and focused. Match the style around you (2 spaces, single quotes, comments that say
why). There is no linter yet.

## Reporting a gesture that misbehaves

Every session writes `logs/<start time>.jsonl`. It records hand positions, pinch measurements, timings
and what the deck did. It contains no camera images and no audio, but it does include your browser's
user-agent string and screen size, so read it before you share it. Attaching the relevant lines, plus
your camera's frame rate and lighting, makes a report far easier to act on.

## Assets

Do not add sounds, fonts, images or models you do not have the right to redistribute. The interface
sounds are deliberately not in the repository (see `public/sfx/README.md`).

## Licence

By contributing you agree that your contribution is licensed under the project's MIT licence.
