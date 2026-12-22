# home-screens-plugin-flashcards

Rotating question/answer flashcards for [Home Screens](https://homescreens.dev/).

## Data layout

Cards live in a TickTick note in the Notes list. Default title is `Flashcards`.

```
# comments are ignored
## Spanish

Q: What is the capital of France?
A: Paris

Q[8/4]: Hola
A: Hello

xQ: this card is skipped
A: nope
```

`Q:` then `A:` is one card. A blank line between cards is optional. Extra lines under a side are kept. `Q[front/back]:` or a `T: 5/8` line sets seconds. `xQ:` disables a card. `## Name` starts a group the module can filter.

No images in this version.

## Install

```bash
npm run build
cp dist/bundle.js dist/bundle.js.map manifest.json /opt/home-screens/current/data/plugins/flashcards/
# copy groups/ into the same plugin folder
curl -s "http://192.168.70.33:3000/api/display/reload?token=YOUR-KEY" >/dev/null &
```

## Version

Bump `const VERSION` in `src/index.tsx` and `"version"` in `manifest.json` together. Commit message starts with the version.
