# Factions

A faction is a group of residents who stand together. It holds nodes, wants one thing and forbids one thing. Factions add no verb, screen, meter or counter. Everything a faction does is an existing mechanic: a shut way, a locked card, or a thing in a resident's hands.

The rules are in [`v2/card-game/faction.mjs`](../../v2/card-game/faction.mjs). The pack section is checked by [`v2/card-game/faction-schema.mjs`](../../v2/card-game/faction-schema.mjs). No rule names a pack, place, resident or thing.

## The pack section

```json
"factions": {
  "greek-thebes": {
    "name": "Creon’s Thebes",
    "members": ["greek-creon", "greek-guard", "greek-elder"],
    "holds": ["greek-gate", "greek-palace", "greek-guard"],
    "claims": ["greek-sanctuary"],
    "want": "greek-decree",
    "forbids": "greek-shovel"
  }
}
```

| Field     | Meaning                                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------- |
| `name`    | The faction's name, at most 80 characters. It is the only authored text.                                                  |
| `members` | 1 to 8 residents of the pack. A resident belongs to one faction.                                                          |
| `holds`   | 1 to 8 nodes held at the start. A node is the id of a place or resident of the pack, or of a thing. A node has one holder. |
| `claims`  | Optional. Up to 8 more nodes the faction does not hold at the start and may take.                                         |
| `want`    | One thing, of the pack or the hub.                                                                                        |
| `forbids` | One other thing, of the pack or the hub.                                                                                  |

A pack may define at most 8 factions. To put a new node under a faction, add its id to that faction's `holds`. To make it contested, add it to another faction's `claims`. Nothing else has to be authored: the rules below read the node's kind.

| Node kind | What holding it means                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------------------- |
| Place     | The faction may bar the roads into it. A thing whose `home` is this place is its good while it lies loose there.  |
| Resident  | A maker. A thing this resident makes (`locked.by`) is the faction's good while it lies loose where he stands.     |
| Thing     | The thing itself is the faction's good wherever it lies loose. It may be a thing of the pack or of the hub.       |

A good is read from data the pack already has: `home` marks where a thing is used up and comes back, and `locked.by` names its maker. A thing that only passes through a held place, such as a loaf set out at a quay that is not its home, is not that faction's good.

## Standing

There is no standing meter. An actor's standing with a faction is the highest trust any member holds for that actor, from 0 to 3. It is 0 while any member holds a live grievance against the actor. A member has standing 3 with its own faction. Nothing is stored: `standing(world, faction, actor)` reads the members' `trust`.

A faction **serves** an actor who is a member, or who has standing of at least 1 and does not carry what the faction forbids.

## Ease

A faction is **at ease** while a member or a held resident carries its want, or the want rests at a held place or where a held resident stands. Otherwise it is **pressed**.

## The dawn move

At each dawn (every 48 turns, with regrowth) each faction, in id order, makes at most one move. The legal moves are listed in a fixed order and one is chosen by `runHash(world, "faction:<id>:<day>")`, so a replayed journal makes the same move.

| Move      | Who       | When it is legal                                                                                                              | Effect                                                              |
| --------- | --------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `claim`   | pressed   | A node in its `holds` or `claims` that it does not hold now, where a member stands and no member of the present holder does.  | The node changes holder. The loser's bar on it ends.                |
| `bar`     | pressed   | A held place where a member stands, other than the place it barred yesterday.                                                 | The roads into the place shut until the next dawn.                  |
| `hoard`   | pressed   | It keeps no hoard, and one of its goods lies loose where a member with a free hand stands. Its own want is never hoarded.     | The member takes the good into custody.                             |
| `release` | at ease   | A member still holds its hoard.                                                                                               | The keeper lays the good down where he stands.                      |

A bar always lapses at the next dawn, before the day's move. A faction therefore bars at most one place at a time and never the same place two days running. A faction keeps at most one hoard. A member who is asleep, away, or played by a person does not count as standing somewhere.

## What a bar does

A bar shuts every road (a place's `exits` and the pack's `routes`) into the barred place. It does not shut ships, crossings or the way out. It admits:

- a member;
- a resident whose `home` is the barred place;
- an actor the faction serves;
- an actor who carries the faction's want and does not carry what it forbids.

The card beyond a barred road lies face down like any other locked way. Its lock is a want read from state: lay down the forbidden thing if the traveller carries it, otherwise the faction's want, otherwise a member to find. Opening a barred way pays no experience.

## What a hoard does

A hoard is custody. The keeper holds the good as any resident holds a thing, and the existing Ask and Trade plays reach it:

- **Ask.** The keeper hands the good to an actor the faction serves, and refuses anyone else.
- **Trade.** The keeper refuses an actor who carries what the faction forbids, agrees to a trade for the faction's want, and otherwise decides as residents already do.

A keeper does not give or trade the hoard away unasked. If the good leaves the faction's hands by any play, the hoard is over.

## What the table shows

A second player can read a faction from the table alone.

- The place card of a held place carries a line built from names: `<faction> holds <place>.` or `<faction> bars <place>.`
- Where a held resident stands on ground the faction does not hold: `<faction> holds <resident>.`
- Where a keeper stands: `<faction> keeps <thing>.` The thing is also in the keeper's hands.
- A barred road shows the locked card and its lock.
- Each move writes one world line at the node, for example `<faction> bars <place>.`, `<faction> claims <place> from <faction>.`, `<keeper> keeps <thing> for <faction>.`

`factionTable(world)` returns the same facts as data: `id`, `name`, `members`, `holds`, `bars`, `keeps`, `want`, `forbids`, `atEase`.

## Saved state

`world.factions[<id>] = { holds, bar, hoard }` is written when a faction first moves. A world without it reads as the pack authored it, so a save from before factions loads unchanged and needs no migration. `validFactions` refuses an unknown faction, a node outside the faction's `holds` and `claims`, a node with two holders, a bar on a place the faction does not hold, and an unknown hoard.

## The Greek factions

| Faction               | Members               | Holds                           | Claims         | Wants           | Forbids          |
| --------------------- | --------------------- | ------------------------------- | -------------- | --------------- | ---------------- |
| Creon’s Thebes        | Creon, Guard, Elder   | City Gate, Palace, the Guard    | the Sanctuary  | Burial Decree   | Burial Shovel    |
| The House of Oedipus  | Antigone, Ismene      | Polynices’ Hollow, Sanctuary    |                | Household Token | Burial Decree    |
| The Piraeus Quay      | Thaleia, Nausicrates  | Thaleia                         |                | Sack of Wheat   | Burial Decree    |

The Piraeus Quay holds only its host and has no goods of its own yet, so it makes no move today. It is there to take production nodes: add a press, a store or a maker to its `holds` and it will bar or hoard them while the quay is without its wheat.

The Theban gate is unchanged. The way from the gate to the battlefield opens only while the guard holds Creon’s Writ or the Herald’s Truce, and no standing opens it. Thebes holds the gate as a place, so its bar closes the roads into the gate and never the guarded way out. Thebes is at ease while the Decree is in Theban hands, which is where the burial errands leave it.
