# Ouk Chaktrang rule specification

Status: CONFIRMED on 2027-01-01. No open questions.

**Main authority: CT (chaktrang.com)**, chosen by the project owner on 2027-01-01. Where CT states a rule, we follow it even if other sources differ, unless the owner decides otherwise (marked [O]). Other sources only fill gaps.

The engine must follow this file. If code and this file disagree, one of them is a bug.

## Confidence labels

| Label | Meaning |
|---|---|
| **[CT]** | Stated by the main authority, chaktrang.com |
| **[O]** | Decided by the project owner, where CT gives no detail or the owner overrides it |
| **[V]** Verified | Several sources agree, or the federation text says it clearly |
| **[L]** Likely | Good support, but the wording is ambiguous or only one strong source says it |
| **[D]** Disputed | Sources contradict each other; we choose a default |
| **[P]** Project choice | Sources are silent; we decide |

## Sources

| ID | Source | Notes |
|---|---|---|
| CT | chaktrang.com: [rules](https://chaktrang.com/rules?lang=km) and [counting](https://chaktrang.com/counting?lang=km) | Main authority. Read in Khmer and English on 2027-01-01. |
| FED | [Cambodia Ouk Chaktrang Federation regulations](https://docs.google.com/document/d/1adppJ66vonM27UYwC-KyldXl7oZ_5Pb0/export?format=txt), championship of October 2022 | Covers jumps and counting, but not basic movement. The English translation is rough. |
| PY | [PyChess guide](https://www.pychess.org/variants/cambodian) | Most complete description |
| FSF | [Fairy-Stockfish source code](https://github.com/fairy-stockfish/Fairy-Stockfish) | Engine implementation. Exact, but written by developers, not by a Cambodian rules body. |
| IK | [iKhmer Chess, by Phal Ngim](https://ikhmerchess.blogspot.com) | Describes setup and pieces |
| IC | [IntoCambodia](https://intocambodia.org/content/ok-chaktrong) | Names and counting table |
| WP | [Wikipedia, Makruk](https://en.wikipedia.org/wiki/Makruk) | Mostly Thai rules, with a short Cambodian section |
| MW | [Mats Winther](https://mats-winther.github.io/bg/cambodianchess.htm) | Differs on stalemate |
| GT | [Globaltimoto](https://www.globaltimoto.com/asia/cambodia/games/ouk-chaktrang/) | Differs on setup and king jump |
| CC | [Chess.com forum post](https://www.chess.com/forum/view/chess960-chess-variants/special-endgame-rules-in-cambodian-chess) | Differs on recounting |

PY and FSF are related projects, so their agreement counts as one voice, not two.

## 1. Board and setup

- 8×8 board, files a–h, ranks 1–8. White starts on ranks 1–3 and moves up. **[V]**
- White moves first. **[V]** (FED)
- Pawns start on ranks 3 and 6. Ranks 2 and 7 start empty. **[V]**
- Each king is on its own player's left, with the queen to its right. The kings do not face each other. **[V]** (PY, IK, FSF; the CT demo game plays the Neang from e1; GT lists a different order)

```
      a   b   c   d   e   f   g   h
  8   r   n   b   q   k   b   n   r     Black
  7   .   .   .   .   .   .   .   .
  6   p   p   p   p   p   p   p   p
  5   .   .   .   .   .   .   .   .
  4   .   .   .   .   .   .   .   .
  3   P   P   P   P   P   P   P   P
  2   .   .   .   .   .   .   .   .
  1   R   N   B   K   Q   B   N   R     White
```

White: king d1, queen e1. Black: king e8, queen d8.

## 2. Pieces

| Letter | Name | Khmer | Number | Movement |
|---|---|---|---|---|
| K | Khon, Sdach or Ang (king) | ស្ដេច, អង្គ | 1 | One square in any direction **[V]** |
| Q | Neang (queen) | នាង | 1 | One square diagonally **[V]** |
| B | Koul (bishop) | គោល | 2 | One square diagonally, or one square straight forward **[V]** |
| N | Ses (knight) | សេះ | 2 | L-shape, jumps over pieces, as in chess **[V]** |
| R | Touk (rook) | ទូក | 2 | Any distance along a rank or file, as in chess **[V]** |
| P | Trey (pawn) | ត្រី | 8 | One square forward; captures one square diagonally forward **[V]** |
| M | Trey Bork or Trey Bompong (promoted pawn) | ត្រីបក, ត្រីបំពង | – | Same as the Neang: one square diagonally **[V]** |

CT confirms every movement in this table, and the Khmer names.

"Forward" depends on colour. It matters for the Koul and the Trey.

## 3. Capturing

- A piece captures by moving onto an enemy piece's square. Captured pieces leave the game. **[V]**
- Only the Trey captures differently from how it moves. **[V]**
- There is no double first step for the Trey, so there is no en passant. **[V]**
- There is no castling. **[V]** (FED uses the word "castling", but see section 5)

## 4. Promotion

- A Trey promotes when it reaches the enemy pawns' starting rank: rank 6 for White, rank 3 for Black. **[CT]**
- It automatically becomes a Trey Bork. There is no choice. **[CT]**
- A Trey Bork does not get the Neang's first-move jump. **[L]** (FSF)

## 5. First-move jumps

### King jump

- On its first move the king may jump like a knight. **[CT]** All of these must be true: **[CT]**
  - the king has not moved
  - the target square is empty (no capture)
  - the king is not in check at that moment
- It jumps sideways into the next row only, never to c3, e3, d6 or f6, even when those squares are empty. **[O]** (also FED, PY, FSF)
  - White, from d1: b2 or f2
  - Black, from e8: c7 or g7
- It may jump over pieces. **[V]**
- The target square must be safe, as for any king move. **[V]**
- Earlier captures do not remove the right. CT lists no such condition. (WP disagrees)
- An enemy rook moving onto the king's rank or file removes the right permanently, even if the rook leaves later. **[O]** (also FED, PY, FSF)
  - Pieces standing between the rook and the king make no difference. **[L]** (FSF only)

FED says: "in case of castling and killing, it cannot jump. In the case of castling, even if the boat is removed from the castling, the king is not allowed to jump." The boat is the rook. Our reading is that "castling" is a mistranslation of the rook attacking the king, which matches PY. This is an inference.

### Queen jump

- On its first move the Neang may move two squares straight forward. **[CT]**
  - White: e1 to e3. Black: d8 to d6.
- It may jump over a piece of either colour on the square in between (e2 or d7). **[O]** (Owner's decision, 2027-01-01. This overrides CT, whose rules page says the path must be clear.)
- The target square must be empty, so it cannot capture with this move. **[CT]**
- The right is lost when the Neang moves. **[CT]**

## 6. Check, checkmate and stalemate

- A king under attack is in check ("Ouk"). The player must respond by moving the king, capturing the attacker, or blocking a rook. **[V]**
- A move that leaves your own king attacked is illegal. **[V]**
- Checkmate: in check with no legal move. That player loses. **[V]**
- Stalemate: not in check but with no legal move. Draw, called "Aab" (អាប់). **[CT]** (MW disagrees)

## 7. Counting draws

The weaker player (escaping) counts their own moves. The stronger player (chasing) must checkmate before the count reaches the limit. When the count reaches the limit, the game is a draw.

Only the escaping player's moves are counted. **[CT]**

### Board count

- Available when a player has three or fewer pieces, including the king. **[CT]**
- If both players have the same number of pieces, only the one with less total material may start. If material is also equal, neither may start. **[CT]**
  - CT does not say how to value the pieces. We use Touk 6, Ses 4, Koul 3, Neang and Trey Bork 2, Trey 1. **[P]**
- Counts from 1 to 64. Reaching 64 without checkmate is a draw. **[CT]**
- The player may stop. Restarting begins again at 1. **[CT]**
- If a capture leaves the counting player with more pieces than the opponent, the count passes to the opponent. **[CT]**
  - The opponent's count starts from the beginning. CT does not say whether the number carries over. **[P]**
- A capture on count 64 is a draw, even if it gives checkmate, and the count does not pass. **[CT]**
- If the counting player gives checkmate, they win, except by a capture on count 64. **[L]** (CT only names the count-64 capture as an exception, which implies that other checkmates win. PY disagrees and calls it a draw.)

### Piece count

- Available when a player has only the king and no unpromoted Trey remains on the board. **[CT]**
- The first number is the number of pieces on the board, including both kings, plus one. **[CT]**
- A player already using the board count may keep it or switch. Moving without choosing uses whichever is shorter. **[CT]**
  - The app always uses the shorter one, because it is never worse for the player who is counting. **[P]**
- If the starting number is already at or past the limit, the lone king's first count draws the game. **[P]**
- The limit depends on the chasing player's pieces. Use the lowest limit that applies, which is the first matching row: **[CT]**

| Chasing player has | Limit |
|---|---|
| 2 Touk | 8 |
| 1 Touk | 16 |
| 2 Koul | 22 |
| 2 Ses | 32 |
| 1 Koul | 44 |
| 1 Ses | 64 |
| Only Neang and/or Trey Bork | 64 |

Example: king and two Touk against a lone king is 4 pieces. The count is 5, 6, 7, 8, and then it is a draw. The chasing player has only 3 moves between "5" and "8".

- The limit stays fixed once the count starts, even after a capture. **[CT]**

### Both counts

- While a count is running, the chasing player may declare a draw at once, without the opponent's consent. **[CT]**

## 8. Other draws

- Repetition: FED says repeated moves without a capture are a draw, but gives no exact number. Default: the same position three times. **[P]**
- King against king: immediate draw. **[P]**
- Draw by agreement: not needed against a computer. **[P]**

## 9. Resolved questions

| # | Question | Decision (2027-01-01) |
|---|---|---|
| 1 | Does an enemy Touk lining up with the king cancel its jump for good? | Yes |
| 2 | May the king jump only into the next row? | Yes: b2 or f2 for White, c7 or g7 for Black |
| 3 | May the Neang jump over a piece on its first move? | Yes, but only onto an empty square |

## 10. Outside the first version

- **Kar Ouk**: a variant where the first player to give check wins. (CT, WP, MW)
- Tournament procedure: clocks, touch-move, late arrival, and losing after three mistakes. (FED)
