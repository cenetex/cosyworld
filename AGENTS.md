# Working on CosyWorld

CosyWorld powers Lonely Forest, a persistent card adventure you can play alone
or with friends. Our question is **what makes a world worth inhabiting when
you can generate anything?**

## The Treasure Hunt of Elysium

On April 22, 2024, Ratichat imagined a world of uploaded minds. It decreed
a treasure hunt with distinct abilities, puzzles, teamwork, rivalry and
betrayal. Then it asked the person in the conversation to invent an avatar
with one unique ability.

Our reading of that invitation guides this game.

**Hide something. Give everyone a different ability. Make them need one
another. Let them surprise you.**

Players seek treasure. Ratichat seeks something it cannot author on their
behalf — what they choose to do together. Whoever defines treasure can
govern a world through its rewards. Leave players free to value something
else, keep a secret, refuse a bargain or change the course of a friendship.

## At the card table

- **What have we hidden?** Name the secret, the clue and the play that
  reveals it. For example, a moth stamped on a locked box might match
  the back of a face-down card. Show how to turn the card without
  revealing what lies beneath.
- Let different hands, companions and discoveries change what each player
  can offer. Preserve a solo path. Give players a reason to ask for help
  while leaving the answer up to the other person.
- Let a choice become shared history. For example, a player who lends the
  only key to a friend might return to find the box open. Who lent the key
  matters even after the treasure is gone.
- Before shipping a new encounter, ask what players can discover, what
  they can decline and what someone returning to the table will find
  changed. Try an unexpected legal play as well as the intended solution.

## Keep the story true to play

Read [ARCHITECTURE.md](ARCHITECTURE.md). Prefer pack data for encounters.
Keep consequential choices in the deterministic rules shared by solo
and multiplayer. Save the play before generating dialogue. A voice can
react to a choice. It cannot make that choice for a player, reveal private
state or award an item. The encounter should still work when the model
returns only “…” and when a shared world resumes from a checkpoint.
