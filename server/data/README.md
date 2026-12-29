# Bomb Party word lists

| File | Content |
|---|---|
| `fr.txt.br`, `en.txt.br` | Every accepted word (about 433k FR, 307k EN), folded to a-z, sorted |
| `fr-common.txt.br`, `en-common.txt.br` | Everyday words (25k FR, 20k EN) in real spelling, most frequent first. Syllables and example words come from these |
| `build.mjs` | Regenerates the four files: `node server/data/build.mjs` (needs network and npm) |

To accept a missing word, edit `server/src/games/extra-words.ts`. No rebuild needed.

Peek inside a list:

```bash
node -e 'process.stdout.write(require("zlib").brotliDecompressSync(require("fs").readFileSync("server/data/fr.txt.br")))' | grep chat
```

## Sources and licences

These data files are derived from the works below and stay under their terms. The rest of the
repository is not affected.

| Source | Used for | Licence |
|---|---|---|
| [`dictionary-fr`](https://www.npmjs.com/package/dictionary-fr) 3.0.0, Grammalecte/Dicollecte by Olivier R. | `fr*.br` | MPL-2.0 |
| [`an-array-of-french-words`](https://www.npmjs.com/package/an-array-of-french-words) | `fr.txt.br` | MIT |
| [`an-array-of-english-words`](https://www.npmjs.com/package/an-array-of-english-words) | `en.txt.br` | MIT |
| [`dictionary-en`](https://www.npmjs.com/package/dictionary-en) 4.0.0, [`dictionary-en-gb`](https://www.npmjs.com/package/dictionary-en-gb) 3.0.0 | `en.txt.br` | MIT and BSD |
| SCOWL, Copyright 2000-2016 by Kevin Atkinson, through [`@neopass/wordlist`](https://www.npmjs.com/package/@neopass/wordlist) 0.5.2 | `en*.br` | Permissive, notice must be kept (full text in that package, `scowl/Copyright`) |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) 2018 by Hermit Dave, from OpenSubtitles | Frequency ranking of `*-common.txt.br`, hyphenated words of `en.txt.br` | CC-BY-SA-4.0 |
