[![make.fun](https://make.fun/badge/u-shino-name-the-final-boss-bba81f6d.svg)](https://make.fun/bounty/u-shino-name-the-final-boss-bba81f6d?utm_source=github&utm_medium=readme&utm_campaign=u-shino-name-the-final-boss-bba81f6d)
[![rank](https://make.fun/badge/u-shino-name-the-final-boss-bba81f6d/qw123gyj-dev/u-shino-name-the-final-boss-bba81f6d/rank.svg)](https://make.fun/bounty/u-shino-name-the-final-boss-bba81f6d/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-shino-name-the-final-boss-bba81f6d)
[![reward](https://make.fun/badge/u-shino-name-the-final-boss-bba81f6d/qw123gyj-dev/u-shino-name-the-final-boss-bba81f6d/reward.svg)](https://make.fun/bounty/u-shino-name-the-final-boss-bba81f6d?utm_source=github&utm_medium=readme&utm_campaign=u-shino-name-the-final-boss-bba81f6d)

# Name the Final Boss

A deterministic entry picker for the make.fun bounty "Name the Final Boss". `main.ts` scores 16 hand-written candidate boss names against the judge's brief — in the brief's own order: an original boss name of one to three words and nothing else, epic weight and threat when said aloud, memorable enough for a player to repeat days later, a fit for the last encounter that hints at scale, power or menace without explaining itself, and freshness instead of familiar fantasy or sci-fi name parts — then writes the winning name to `$MAKEFUN_OUTPUT_DIR/entry.txt` (fallback `/output/entry.txt`), reads it back, and verifies it byte-for-byte against every gate (1–60 characters, one to three words, single line, valid UTF-8, not only whitespace). The word-count rule is enforced hard: any candidate over three words scores zero on the first criterion and can never win, and the gate refuses any entry that is not one to three words. The scorer is sharpened beyond a flat lexicon match: a name that only gestures at bigness with a generic adjective is capped on epicness, shopworn name parts like "King", "Worldbreaker" and "Star-Eater" are docked on freshness, the stock "The Last ..." / "The Final ..." template costs freshness points, and a fused compound carries its roots — "Godwound" is scored for both "god" and "wound" — while a root only counts when the other half of the token is a root too, so "unmaking" never smuggles in "king". Ties break criterion by criterion in the brief's order before falling back to shorter length.

The winning name:

> Godwound

A wound in a god, or the thing that wounded one — one invented word, no familiar fantasy parts, short enough to stick and heavy enough to carry a final encounter.

## Run

Node 22, standard library only, no network:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/boss-out node main.ts
cat /tmp/boss-out/entry.txt
```
