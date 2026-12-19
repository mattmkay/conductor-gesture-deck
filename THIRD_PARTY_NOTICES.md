# Third-party software and assets

Conductor's own code is MIT licensed (see `LICENSE`). It depends on, or downloads, the following.

| What | Used for | Licence | In this repository? |
| --- | --- | --- | --- |
| [`@mediapipe/tasks-vision`](https://www.npmjs.com/package/@mediapipe/tasks-vision) (Google) | hand landmark and gesture inference in the browser (WebAssembly + GPU) | Apache-2.0 | no: npm dependency |
| MediaPipe Gesture Recognizer model, `gesture_recognizer.task` (Google) | the neural network itself | Google's terms: see the MediaPipe model card (Apache-2.0 when this was written) | no: downloaded by `tools/fetch-model.mjs` from Google's model storage |
| [Vite](https://vite.dev) | dev server and build | MIT | no: npm dev dependency |
| [Rajdhani](https://fontsource.org/fonts/rajdhani) via Fontsource | interface typeface | OFL-1.1 | no: npm dependency |
| [Share Tech Mono](https://fontsource.org/fonts/share-tech-mono) via Fontsource | monospace typeface | OFL-1.1 | no: npm dependency |

Interface sounds are not included (see `public/sfx/README.md`).

All studios, games, creators, people and figures shown in the deck are invented mock data.
"Minority Report" is mentioned only as the inspiration for this style of interface; this project
is not affiliated with or endorsed by the film or its owners.
