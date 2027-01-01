# Ouk Chaktrang Trainer

A personal training app for Cambodian Ouk Chaktrang (អុកចត្រង្គ). It runs on this computer and needs no internet.

## Start

Double-click `start.bat`. It opens http://localhost:4820 in your browser. Keep the black window open while you play.

It needs [Node.js](https://nodejs.org), which is already installed here. There are no other packages.

## What is where

| Folder | Job |
|---|---|
| `src/game` | The rules: pieces, moves, check, counting, game endings |
| `src/ai` | Evaluation, minimax search, difficulty levels, the coach |
| `src/training` | Puzzles, practice positions, position editor data |
| `src/storage` | Progress (localStorage) and finished games (IndexedDB) |
| `src/ui` | Everything you see. It never decides what is legal. |
| `tests` | Automatic checks |
| `tools` | The puzzle generator |
| `docs/rules-spec.md` | The rules this app follows, with sources |

Good reading order: `pieces.js`, `board.js`, `move-generator.js`, `game-state.js`, `rules.js`, `evaluation.js`, `minimax.js`.

## Commands

```powershell
node --test                                  # run all tests
node server.js                               # start without start.bat
node tools/generate-puzzles.js 7 60 mates    # look for new puzzles for 60 seconds
```

## Good to know

- Progress belongs to one browser. Use Progress > Save a backup before clearing browser data.
- The strength number is this app's own scale, not an official rating.
- Using Suggest or Undo makes a game unrated.
- Undo also works after a game has ended. The old result is removed from your statistics and saved games, and the game goes on.
