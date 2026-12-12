# home-screens-plugin-flashcards

Rotating question/answer flashcards for [Home Screens](https://homescreens.dev/).

## Data layout

Groups are folders next to the plugin (or under a base path you set):

```
groups/
  index.json          # { "groups": ["spanish", "history"] }
  spanish/
    cards.json
    images/
      card1-front.jpg
  history/
    cards.json
    images/
```

`cards.json` shape:

```json
{
  "cards": [
    {
      "id": "1",
      "enabled": true,
      "front": "What is the capital of France?",
      "back": "Paris",
      "frontImage": "images/card1-front.jpg",
      "backImage": "",
      "frontSeconds": 5,
      "backSeconds": 5,
      "updated": "2026-12-12T19:00:00.000Z"
    }
  ]
}
```

Swap an image by replacing the file and keeping the same name. Edit the JSON directly if you want. The plugin polls and reloads.

## Install

```bash
npm run build
cp dist/bundle.js dist/bundle.js.map manifest.json /opt/home-screens/current/data/plugins/flashcards/
# copy groups/ into the same plugin folder
curl -s "http://192.168.70.33:3000/api/display/reload?token=YOUR-KEY" >/dev/null &
```

## Version

Bump `const VERSION` in `src/index.tsx` and `"version"` in `manifest.json` together. Commit message starts with the version.
