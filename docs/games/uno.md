# UNO Module

Location: `src/modules/games/uno/`

## Rules & Configuration

- **Capacity**: 2 to 4 players (`maxPlayers` configurable at room creation: `2`, `3`, or `4`).
- **Deck**: Standard 108-card deck (`0` once per color; `1–9`, `skip`, `reverse`, `draw2` twice per color; `4 wild`, `4 wild_draw4`) shuffled with `crypto.randomInt`.
- **Initial Deal**: 7 cards per player. Starter discard card is a colored number card (`0–9`).
- **Playable Cards**: Match `currentColor` or `topCard.value`, or play `wild`. `wild_draw4` is valid **only** when the player holds no card matching `currentColor`.
- **Action Cards**:
  - `skip`: Skips the next player.
  - `reverse`: Flips turn direction (`1` ↔ `-1`). In 2-player games, acts as `skip` so the current player goes again.
  - `draw2` / `wild_draw4`: Next player draws 2 (or 4) cards and is skipped. If played as the final card, penalty cards are dealt before round scoring.
- **Draw & Pass**: Drawing 1 card when playable allows playing that drawn card immediately or passing (`{ type: 'pass' }`); if unplayable, turn advances automatically.
- **UNO Call & Penalty**: Players can call `{ type: 'declareUno' }` at 2 cards (on turn) or 1 card (before being caught). Any opponent can call `{ type: 'catchUno', targetPlayerId }` on a player holding 1 unguarded card, adding +2 penalty cards.
- **Scoring**: Round winner earns points from all opponents' remaining hands (`0–9` face value, action cards `20`, wilds `50`). First player to reach `targetScore` (default `500`) wins the match.

## Privacy

`getPublicState(state, playerId)` sends `hand` and `playableCardIds` **only** to the owning `playerId`. Opponents receive only `cardCount`, `score`, `declaredUno`, and `isCurrent`. The draw pile and hidden discard cards are never sent to clients.
