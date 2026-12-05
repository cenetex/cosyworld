# The Willows

A small card world based on Algernon Blackwood's 1907 story.

Source: [The Willows, original English text](https://www.gutenberg.org/files/11438/11438-h/11438-h.htm).
Project Gutenberg lists the original story as public domain in the USA.
The pack draws on the original English text and uses new art. The exact
source is in `source-text.txt`. The island tells its story through places,
signs and the Swede's few words; nothing on it is there to be read. The
location and action descriptions connect the story to the game.

The landing, camp and bank speak in the narrator's voice: each notices a change
and gives it an ordinary reason, and the reasons shorten and stop as recorded
discoveries pile up. The Swede is the one resident; as in the book he knows
early, says little and hushes anyone who names them. The player joins him as a
visiting companion.

## Play

Aboard the Greek ship on a misty night, at sea between ports,
choose Visit the Willows. The ship carries no cargo for it; only night and mist
open the way. River mist beside the rail leads to River Landing. By
day, on a night without mist, or with the ship docked at any port, the mist does
not rise and the card is not on the deck. No date changes this: after Halloween
as before, only night and mist open the way. The deck has its own sea weather
(`weather.json` region `sea`: mist, rain, mist, rain, mist, clear), so night and
mist at the deck meet for 36 turns in every 144 (turns 24-35, 72-83 and
120-131). A voyage lasts one world round, so the crossing at sea is a short
chance; stepping off at sea leaves the empty ship to finish its voyage. The
island has four places: the landing, the camp, the willow thicket and the
crumbling bank.

There are no story buttons. Wait at a place to notice its
signs, one per Wait, in an order seeded by the run. By day: pacing out the
willows (camp). By night: pacing it again and the patterings on the tent
(camp), and the shapes over the willow tops (thicket). At any hour: the slit
hull (landing), the hollows (thicket), the humming and the drowned man (bank),
and, with the Swede at camp after the hull and the roots, comparing the signs. The hollows and the
drowned man need light: by day they show to anyone, by night only to someone
carrying the Lamp from Black Pond. Each sign keeps its flag,
so the Swede's poses follow it. A sign can be out of reach on a given visit.

The Willow Thicket is a place between the camp and the bank, with its own
painting, its own voice and its own signs. The camp and the bank join only
through it. It is not a `road`, because a road's exits are fixed and cannot
carry the bank's lock.

The kit is three things: the Worn Paddle, the Tent Rope and the Swede's Map.
The river took the map. The vodník, the Danube water-man, keeps it. He stands
on the willow road only by night (`appearsWhen`). He wants the Swede's Pipe,
which lies on the same road. He will not pick it up himself (`minTrust`), so it
waits there for the traveller.

The Crumbling Bank is a locked box: the way on from the thicket is a sealed
route, shut day and night, and its card asks for the pipe given to the vodník.
The way back from the bank is always open.

Pay him the pipe and he hands over the map. While he holds the pipe, the bank is
open and he roams like any resident (`anchored.until`). Lose it, and he keeps
to the road by night again and the bank locks. Beat him instead and he drops
the map. A defeat is recorded (`beatenAt`), and the `beaten` condition opens the
bank and keeps him out of sight until the next nightfall. Then he is back on the
road and the bank is locked.

The Swede holds the Tent Rope and wants his map. He trades the rope for it and
gives it for nothing else. The paddle hangs face down in the roots below the
bank (`sealed`). It is open only while the traveller holds the rope (`held`).
Put the rope down, or lay the paddle back at the bank without it, and the paddle
locks again. Away from the bank it stays free.

While the paddle lies at the landing and the Swede holds his map, the canoe is
mended, and anyone may paddle it downriver from the landing to Black Pond. No
canoe comes back upriver: the ship's mist is the only way in, for players and
residents alike. The Swede keeps to River Camp until the canoe is open and he
holds his pipe as well. Then he roams like any resident, with River Camp his
home. He paddles to Black Pond only while the Charybdis lies there, since the
ship is his way back. Take the pipe from him there and he boards her and waits
aboard. When she is at sea on a misty night, he crosses through the mist and
walks home to River Camp. A resident going home plans through the ship's
voyage, so a crossing from her deck that waits on night, mist or the sea
counts as a way home (`sailingHome`).

The Swede's Pipe lies somewhere on the island, cold, with sand in the bowl. He
values it above anything else here. Given back, it stays in his hands; talk
with him at his fire while he holds it and he smokes and says the one thing he
will say about the willows ("still they hum"), and trusts the giver enough to
travel with them (`willows-light-pipe`, trust 2). The pipe is one thing two
residents want. Pay it to the vodník and the bank stays open, but the Swede
never leaves. Give it to the Swede and he can leave, but the vodník must be
beaten for the map, and the bank locks again every nightfall.

The open canoe crossing selects `landing-mended.webp` by day, using the same
conditions as travel. Taking the paddle or the map away removes that painting. The ordinary night and dark-mist ship
paintings still take over at night.

Past the landing the island is never dry. The camp, the thicket and the bank
share one `willows` weather region (`v2/card-game/weather.json`): soft drizzle
under low mist, or heavy river mist, changing every twelve turns. The landing
keeps the open sky and time of day, so the boatman, the otter and the mended
canoe stay clear.

On the island the browser plays a quiet drone, the hum: two low detuned sine
waves with a faint harmonic and a slow swell, louder deeper in and at night. It
waits for a gesture, follows the music switch and volume, and falls silent for a
moment before a discovery (`v2/card-game/hum.mjs`).

The canoe, tent and fire are scenery. Carried objects use the normal custody
rules. The marked corpse, the damaged paddle, missing bread and humming come
from Blackwood's story. The mist crossing, three-place map, visiting player,
seeded sign order and scattered kit are game adaptations. Design:
[the kit and the signs](../../../docs/design/willows-kit-and-signs.md).

## Art

Four painted scenes and the Swede portrait were made with the built-in imagegen
tool. The prompts are in `art-prompts.json`. The eight transparent item
paintings were supplied by the owner on 2026-10-30, made with built-in image
generation; their prompts and source hashes are also in `art-prompts.json`. Art
lives in `v2/card-game/assets/willows/`.

River Landing and River Camp share the saved world clock with the Greek
places: every twenty-four accepted turns, day turns to night. At night the
camp shows its lit fire under a dark sky and the landing shows its night
painting; in dark mist the landing shows the Greek ship's lanterns in the
backwater instead. The thicket and the bank show their night paintings
through place `backdrops` with a `daylight` night condition (#1622). The ship and lit-camp paintings came from closed PR
#1293; their prompts are in `art-prompts.json`. The camp's fire-out painting
waits for the owner to choose its flag.

Sign paintings ([sign-art-README](../../card-game/assets/willows/sign-art-README.md))
are more place `backdrops` at the place where each sign is found by waiting (the
hollows and the bronze shapes at the thicket), each named by its sign's flag and
the painting's own light. The first entry that holds wins, so the later sign
comes first:

| Place   | Night                                                                | Day                                                 |
| ------- | -------------------------------------------------------------------- | --------------------------------------------------- |
| Camp    | `camp-tent-pressure` (patterings), then `camp-closer` (paced nearer) | base                                                |
| Thicket | `thicket-bronze` (shapes)                                            | `thicket-hollows` (hollows)                         |
| Bank    | `bank-drowned` (roots)                                               | `bank-roots` (roots), then `bank-humming` (humming) |

A sign painting holds while its sign is the newest that matches; there is no
timed return to the base, and the stage crossfades between paintings as for any
backdrop change. A sign seen in the other light shows that light's base
painting, never a wrong-lit one. The camp's stage focus sits at 82% on the base
and the alternates alike, so the crossfade does not pan. The otter and the
boatman appear by chance at the landing (step 4 of the design note); the mended
canoe follows the paddle and the map; the hull has no painting.

The otter and the man in the boat simply happen at the landing: its
`backdrops` show `landing-otter` or `landing-boatman` by day while a seeded
`chance` condition holds (one two-turn window in about twelve, hashed from the
run seed so every table agrees). Both paintings are lit by the low sun, so
neither shows at night.

The uncanny flicker (`transitions.mjs`) runs at every Willows place all year,
not only on Halloween, with the same limits: one cut of 140 ms per entry at
most, a 40% chance, 30 seconds apart, no brightening, and none under reduced
motion or with Flashes and scares off.

## Design

[Making the Willows creepier](../../docs/card-table/willows-horror.md) holds the
planned horror pass: missing book motifs, a rewritten Swede, the hum and
accessibility rules.

## Checks

`test/card-hum.test.mjs` covers the drone. `test/card-willows.test.mjs` covers
signs found by waiting, the paddle in the roots, the Lamp at night, the pipe,
the vodník by night, the trade and the fight for the map, the canoe gate, the
revision 4 upgrade, old saves and shared
play. The Rust Willows tests cover upgrades from released rules versions 16 and
17 and journal replay. Play the changed path by hand at desktop and phone sizes
with `npm run play:cards`.
