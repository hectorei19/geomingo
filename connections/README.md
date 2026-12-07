# Connections (Geomingo)

Part of [Geomingo](https://geomingo.com/). Colours, fonts, Mingo, the header and the result window come from `../brand/`; `games.js`, `minigames.js` and `style.css` are shared with the other small games in `../shared/`.

Geography puzzle: 16 countries, four hidden groups of four. Pick four that share a category (a region, a flag, a language, a name...) and submit. Four mistakes and the game ends. Colours go from easiest to trickiest: yellow, green, blue, purple.

Part of [Geomingo](https://geomingo.com/), daily geography games: [Countries](https://geomingo.com/countries/), [Capitals](https://geomingo.com/capitals/), [Connections](https://geomingo.com/connections/) and [Top 10](https://geomingo.com/top10/).

- The page opens on today's puzzle, as Countries (formerly Country Grid) opens on today's grid: tap a country to start.
- Today's puzzle: the same for everyone, new at midnight CET, one try. Solo: unlimited practice puzzles; a shared practice link (`?p=123`) opens the same puzzle.
- With friends: online rooms for 2 to 8 players, each on their own phone, all playing the same puzzle at the same time with everyone's progress shown live. Solved first, then fewer mistakes, then faster. A room link (`?room=ABCD`) joins that room. Rooms live in Countries' Firebase Realtime Database under `rooms/ABCD` (tagged `game: 'connections'`), so Countries' database rules already cover them.
- Results and stats are kept on the device (localStorage: `cx-daily`, `cx-free`, `cx-hist`; for rooms `cx-pid`, `cx-name`, `cx-room`, `cx-online`).
- Every country fits its own group's category and none of the other three, and no other four of the 16 share any category the game uses, so the puzzle has exactly one solution. The game uses the 124 categories of Countries with up to 40 countries, plus the continents and landlocked; the 25 broader ones (flag has blue, centre in the tropics, capital over 1 million…) are never groups. Since the daily of 2026-10-26; older dailies keep their puzzles. Independent countries only.

Files:
- `index.html` – the game.
- `daily.js` – the daily puzzles from 2026-11-13 to 2027-03-02 (since the remake of 2026-11-15; later days are made from the date by the version 7 maker), made in advance (`CX_FIXED`: category labels, and for each day four groups `[label number, 4 country codes]`, yellow to purple). Made in a browser console on the game page by drawing each day with the normal puzzle maker while `CX_AVOID` holds the categories of the 7 days before (and, while possible, those already used 18 times); a day can try 12 seeds. A category never comes back within 7 days (before: "Flag of exactly 2 colours" came up 120 days a year). Days not in the list, and every day before 2026-11-13, are made from the date as before. Add the next days before 2027-03-02.
- `../data/countries.js` – the Geomingo country database (the one source of country data); the flag tiles use `../flagpie/flags/`; `../shared/data.js` – the categories (`CATS`) and their descriptions.
- `../shared/style.css` – Countries' styles (colours, fonts, dark mode).
- `../shared/games.js` – the Games menu, one file for Connections, Top 10 and Silhouette.
- `../shared/minigames.js` – helpers shared by Connections, Top 10 and Silhouette.
- `../brand/firebase-config.js` – the Firebase web config shared by every game, for With friends.

Publishing a new version: change the `?v=` number after the files in `index.html`, so phones load the new files.

Data sources and licences: see Credits in [Countries](https://geomingo.com/countries/).
- Since the daily of 2026-11-15, and for every Solo / With friends puzzle (version 7, `EASY_FROM` in `index.html`): only well-known categories (continents, languages, seas, borders, EU/NATO/Arab League, flag features, World Cup and Olympics, size and population, names and capitals…) make groups; the obscure ones (highest point, forest, coastline, corruption, HDI, median age, urban %…) do not. Yellow is always one of the easiest (a continent, landlocked, island nation, a language, the euro…). Seven categories were added for version 7 only, made from lists the database already has: "Flag is only red and white", "Monarchy in Europe", "Monarchy in Asia", "Commonwealth member in Africa", "Name has North, South or Central", "Name contains \"Guinea\"", "Name starts with Saint or San". As before, no other four of the 16 share any category the game knows, so there is exactly one solution. `daily.js` holds version 7 days to 2027-03-02 (no category within 4 days); later days are made from the date by the same maker until the list is extended.

- Since the daily of 2026-11-24 (player reports of 23 Nov): "Flag has a star" is also checked, so no other four of the 16 can share it (it has more than 40 countries, so it was not checked before); Mauritius no longer counts for "Official language: English / French" in Connections (its constitution names no official language; `MUS_FROM` in `index.html`; the shared country data still lists them, see the pull request); `daily.js` days from 2026-11-24 to 2027-03-02 were made again with these rules (all but 2027-01-27, which the maker makes from the date).

- Since the daily of 2026-12-02 (player reports of 30 Nov and 1 Dec): no four of the 16 can be "in the Americas" (North/Central + South America together), and exactly four may not share "Official language: English", "Commonwealth member", "Drives on the left", "Independence from the UK" or "Monarchy" (`OBVIOUS`, `SUPER` in `index.html`: when a real group is that category, or sits inside it, the wider one is not a decoy). `daily.js` days from 2026-12-02 to 2027-03-02 were made again with these rules; a category may come back sooner than 4 days on some days.

- Since the daily of 2026-12-07 (content audit, Héctor 5 Dec): 33 fixed days (2026-12-08 to 2027-03-02) had a second, false four among the well-known categories (32 of them "Took part in Eurovision"; on 2027-02-23 Tonga, Kiribati, Solomon Islands and Marshall Islands were exactly the four "In Oceania" / "Island nation"). Their countries were picked again, same categories (2026-12-25: "Flag has orange" became "Flag has a coat of arms or seal"), so that no well-known category, Eurovision included, has exactly four of the 16 unless it is a group.
- Since the daily of 2026-12-08 (Héctor, 6 Dec): "In North or Central America" is never a group any more; groups are "In North America" (Canada, USA, Mexico and the Caribbean) or "In Central America" (7 countries), two categories only for Connections (`addV7`). The 56 fixed days that had the old group (2026-12-08 to 2027-03-01) got a new yellow group and new countries, same other three categories; no four of the 16 share another checked category (exactly four).
