# Interface sounds

This folder is empty on purpose. The author's sounds are short slices of commercial sample
packs, which may be used in a product but not handed out as files, so they are not in the
repository. Without them the deck plays small synthesised beeps instead; nothing breaks.

To use your own, put WAV files here with these names (any you leave out keep the beep):

`tap` `grab` `release` `tick` `ready` `set` `summon` `pick` `minimise` `close` `expand`
`collapse` `split` `reset` `overview` `overviewOff` `engage` (each with `.wav`)

Volumes per sound are in `src/sfx.js`. `tools/make-sfx.mjs` shows how the author cut theirs
with ffmpeg. Only add sounds you have the right to use, and do not commit ones you may not
redistribute (`*.wav` in this folder is git-ignored).
