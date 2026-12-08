# Tigerjakten

*Bāgh-chāl* (बाघ चाल), the tiger game from Nepal, as a school app in the series **Världens spel**:
four tigers against twenty goats. Swedish text, for åk 4–9. Plain HTML/CSS/JS, no build step, no
requests at run time, works offline (`sw.js`). Meant for `https://tigerjakten.skolappar.org/`.

The app: start screen with the world map → **Lär dig** (five steps where the child makes the move)
→ **Spela mot Kotten** (choose goats or tigers; Snäll, Klurig, Mästare) → **Två spelare** on one
device. "Var kommer spelet ifrån?" has the map, distance, timeline, "Visste du?", a word in Nepali,
the "Vi vet inte säkert" badge and the game family. `larare.html` is for teachers.

## Rules as the app plays them

- 5 × 5 points with lines; points where row + column is even also have diagonals. Pieces move along lines.
- 4 tigers start in the corners. Goats begin.
- Goats are put out one per turn on any empty point; goats may move only when all 20 are out.
- A tiger steps to a neighbouring empty point or jumps over one goat in a straight line to the empty
  point right behind it, taking the goat (one jump per move).
- Tigers win with 5 goats taken. Goats win when no tiger can move (a goat side that cannot move loses).
- No capture in 40 moves (80 half-moves) after all goats are out: a draw.

## Files

- `spel.js` – the game: rules, AI evaluation, board and pieces (SVG), lessons, culture text (`window.SPEL`).
- `ram.js`, `ram.css` – the Världens spel frame shared by the series (screens, map, timeline, tutorial
  runner, alpha-beta search, undo, end card, test hook). Identical in tigerjakten, tablut, konane, mutorere.
- `kotten.js`, `kotten/`, `sma-ljud.js`, `Dockerfile`, `deploy/nginx.conf` – as in the other Skolappar games.

## Test hook

```js
__tj.start('kotten', { mig: 0, niva: 'snall' })  // 'kotten' | 'tva' | 'lar' (opt.lektion); mig 0 = goats, 1 = tigers
__tj.state()          // screen, mode, turn, legal moves ("sel>to", "*>to" for placing), result, errors
__tj.drag()           // legal moves as keys
__tj.gor('*>12')      // make a move by key (or index) for the side to move
__tj.forslag('klurig')// the move Kotten would choose here
__tj.tryck(cell)      // tap a point (0–24, row by row)
__tj.lektionsDrag()   // the move the current tutorial step asks for
__tj.nasta()          // next tutorial step
```

## AI levels

Kotten uses negamax with alpha-beta (`ram.js`) and an evaluation in `spel.js` (goats taken, trapped
tigers, tiger mobility, open jumps). Snäll: depth 1, half its moves at random – a child can beat it
from either side. Klurig: 3 plies. Mästare: iterative deepening to 7 plies within 1.3 s.

## AI

The texts, rules and structure were written with AI (Claude) when the game was built, from the sources
on the teacher page, and ship ready in the app. Kotten's play is a plain game-tree search in the
browser; no AI service is called while a child plays and no child's data leaves the device.
