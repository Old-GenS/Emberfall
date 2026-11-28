# Music

This folder holds Emberfall's songs in Toneweft's text `.song` format. Each theme gets one
`.song` file (`menu`, `map`, `ashen`, `whisper`, `frost`, `sanctum`, `throne`), written to loop,
with any boss-only parts on tracks marked `layer=boss`. `menu` and `ashen` are written; the other
five themes still use `placeholder.song`.

## Commands

```sh
npx toneweft check music                 # parse and clash checks
npx toneweft balance music/<file>        # per-section level table
npx toneweft audition music --host       # audition all songs in the browser
```

The song format reference is `node_modules/toneweft/docs/song-format.md`.
