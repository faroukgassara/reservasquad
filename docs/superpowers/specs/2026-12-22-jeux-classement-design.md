# Two ranked games in the student space

Small design, 2026-12-22. The user tried three playable samples and chose "all of them". The same day, once all
three were built, they had the third one removed: « Objectif doctorat », where two equal pupils became one of the
next level.

## What was asked

A new game in the student space "with ranking levels and points". Two are in the app:

- **La tour de livres**: tap to drop a moving book on the tower. A new level every 10 books.
- **Le grand oral**: 12 questions, harder and harder, 20 seconds each, in front of a jury.

## Decided by the user

Game points have **no relation with the app's points**. They are never spendable, give no prize,
never enter the points ledger, and stay out of the Classement page.

## Rules

- Each game has its own points, best score, rank and two rankings.
- Rank: from all the points ever won in that game, so it never goes down. Points needed:

  | Game | Argent | Or | Diamant | Légende |
  |---|---|---|---|---|
  | La tour de livres | 1 500 | 6 000 | 20 000 | 60 000 |
  | Le grand oral | 6 000 | 25 000 | 80 000 | 200 000 |

- Two rankings, the second one asked for by the user the same day: this week (Monday 00:00 to Sunday 24:00,
  Tunis time) and all time (never reset). In both, each student's best single game counts. Equal scores: the
  first to reach it is ahead. Others see a first name and an initial.
- Quiz: a wrong answer or no answer ends the game; the points won so far are kept. Three helps, once
  each: 50/50, another question, 10 more seconds. Questions seen in the last games come back last.
- The quiz has 356 questions in French, English and Arabic (`backend/src/component/student-game/questions/`).
  Each answer was found again by someone who did not see the key. No native speaker has read the Arabic yet.

## Honest scores

The phone never sends a score.

- Tower: it sends when each tap happened; the server plays the same rules again.
- Quiz: the server keeps the answers and the clock, and gives one question at a time.

The rules of the tower are one file, copied word for word in the app and on the server; a test compares
them. A tower that took less time than its own taps need is refused.

Rejected: trusting the phone's score (anyone can type one); looking for robots (no prize, not worth it).

## Screens

- Jeux page: the two games first, as posters with the student's rank; the older games below.
- Page of a game: play, how points work, rank and progress, one ranking card with two tabs: this week, all time.
- End of a game: score, rank, and the same two tabs, both opened on the student's own row. The two buttons always
  stay in sight; on a very small screen the rest scrolls behind them.
- While playing, the game takes the whole screen. Leaving it keeps the points already won.
- No network at the end of a game: the result is kept on the phone and sent later. The quiz needs the
  network: it waits about ten seconds for it, then ends with the points already won.
- Phone held sideways: jury and question stand side by side, all four answers stay in sight.
- On a database without the new table, the pages and the older games work; the two new games say they cannot start.

## Data

One new table, `StudentGameRun` (one row per game played), and one new enum. Nothing existing changes.
Migration `20261222010000_student_games`, applied to the shared database on 2026-12-22.

The removed game is still in that enum (`DOCTORATE`), and the runs played before it was removed stay in the table.
The server and the app never show, count or start one. Taking them out would need another migration.

The all-time ranking reads every game of one kind. Measured with 100 000 of them: 0.12 s, so it has no index of
its own.
