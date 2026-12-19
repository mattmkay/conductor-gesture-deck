# Security

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately with
**Security → Report a vulnerability** on this repository (GitHub private vulnerability reporting).
If that option is not available, contact the maintainer through the details on their GitHub profile
([@mattmkay](https://github.com/mattmkay)). You should get a reply within a week.

Only the `main` branch is supported.

## What this project does with your data

- **Camera:** frames are analysed in the browser, on your machine. They are never uploaded or stored.
- **Microphone:** used only while VOICE NOTE is listening. It uses the browser's speech recognition,
  which in Chrome sends that audio to Google to be transcribed.
- **Session logs:** the dev server writes gesture events and timings to `logs/` on your machine. No
  images, no audio. Nothing is sent anywhere else.
- **Network:** the hand model is downloaded once from Google's model storage by `tools/fetch-model.mjs`
  and checked against a known checksum. After that the deck makes no outside requests, apart from
  voice notes.

## Things to know

The dev server (`npm run dev`) is meant for your own machine. It accepts log lines from the page at
`POST /api/log` and writes them to `logs/`; it only accepts same-origin JSON requests and only writes
files named by a validated session id. Do not expose the dev server to a network you do not trust.
