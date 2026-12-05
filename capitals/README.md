# Capitals

Part of [Geomingo](https://geomingo.com/), daily geography games: the colours, fonts, Mingo and the shared header come from `../brand/`. Fonts: Archivo, Public Sans and Courier Prime.

Geography grid game with cities: name a city that matches each row and column (the national capitals of the 197 countries used in every Geomingo game, one per country). A sister of [Countries](https://geomingo.com/countries/), same game and same look, with cities instead of countries. Every grid is checked so it can always be completed, whatever answers are given.

Live at https://geomingo.com/capitals/ · all the games: https://geomingo.com/

- Today's grid: one 4×4 Normal grid a day for everyone, new at midnight CET, one try.
- Practice: unlimited 4×4 grids with the daily rules (no levels). A shared result link (`?grid=4-KQPMT`) opens the same grid.
- With friends: online rooms, as in Countries.
- Results and stats are kept on the device (localStorage keys starting with `cc-`, so they never mix with Country Grid's `bl-` keys on the same website).

Files:
- `index.html` – the game's own part (categories, grid rules, how a right answer looks, its texts in `GRID`); the rest of the game is shared with Countries in `../grid/engine.js` and `../grid/grid.css`.
- `data.js` – the data: capitals (`CITIES`), the old populations (`POP_BEFORE`) and the fixed daily grids (`DAILY_FIXED`). Country names (`CO`) come from the Geomingo country database, `../data/countries.js`.
- Flags: the Geomingo flags, `../data/flag-files.js` (one file per flag in `../data/flags/`).

## How it was made

`index.html` is Country Grid's game with its data swapped: the city list, the categories, all about the city itself (continent, coast or inland, height, latitude, population, megacity, not its country's biggest city, Olympic and World Cup hosts, Mediterranean, Danube, and the letters of its name), and their explanations. A guessed square shows the city's name in big letters, no flag. Each category's ⓘ in the game gives the exact rule and the doubtful cases.

The daily grids are fixed in advance in `data.js` (`DAILY_FIXED`, one entry per day from 2026-10-22 to 2027-10-22), so changing categories later never changes a day's grid. Days not in the list fall back to generating the grid from the date. A category never comes back within 3 days. Since 2026-11-13 the days were made again (2026-11-13 to 2027-10-22) with four new categories (West of Greenwich, East of 100°E, South of 20°S, 100,000 to 1 million people) and at most one name category per grid: each day allows one name category, picked from the date, and leaves out the others. Before, almost every grid had one or two name categories; now about 1 day in 6. Days before 2026-11-13 are unchanged. On 2026-11-14 eight more city categories came in and the days 2026-11-14 to 2027-10-22 were made again the same way: On a big river, On the Atlantic / Pacific / Indian Ocean, Made capital after 1950, Has a metro (lists in `index.html`, each checked in two sources: Wikipedia plus Britannica or UrbanRail.net), and two worked out from the data, Another capital less than 100 km away and A quarter of the country lives there. The broad ones got a low `CATW` weight so they do not show up every day.

Easier two months (Héctor, 2026-11-16, players found it too hard): the days 2026-11-17 to 2027-01-16 were made again with only well-known categories (no height, small populations, "not its country's biggest city", metro, near capital, quarter of the country, made capital after 1950, big river). With so few categories left, a category may come back the next day, and a grid may have two name categories.

Fewer repeats and no "free" squares (Héctor, 2026-11-21): a square never crosses two categories where one holds the other (Megacity × Over 1 million people, On the Mediterranean or an ocean × On the coast, Over 1,000 m × Inland, West of Greenwich × the Americas…); this is checked in `evalGrid`, so Practice and With friends follow it too. Six well-known categories about the city's country came in, from the Geomingo country database: EU member, Monarchy, Won the men's World Cup, Official language: Spanish / French / Arabic. The days 2026-11-22 to 2027-10-22 were made again: a category tries not to come back the next day (until 2027-01-16) or within 2 days (after), and a category is held back once it has been used about once every 3 days (until 2027-01-16) or 65 times (after). The two easy months still use only well-known categories. Before / after: the most used category of the easy months 53 → 33 of 56 days, of the rest of the year 145 → 83 of 279 days; categories repeated from the day before 3,8 → 2,6 per grid (easy months) and 2,8 → 0,4 (after). Days before 2026-11-22 are unchanged.

Categories about the city, not the country (Héctor, 2026-11-23): the six country categories of 21 Nov (EU member, Monarchy, Won the men's World Cup, Official language: Spanish / French / Arabic) stay in `CATS` (so old saved games and old daily grids keep working) but are in `NOT_IN_GRIDS`, no new grid uses them. Five city categories came in: Over 5 million people, Under 500,000 people, Northern hemisphere, Eastern hemisphere (all from GeoNames coordinates and populations) and On an island (`ISLAND` list in `index.html`, checked in Wikipedia and Britannica; Stockholm and Abu Dhabi, only partly on islands, are left out). The days 2026-11-24 to 2027-10-22 were made again; days up to 2026-11-23 are unchanged. Not added for lack of data checked in two sources: Hosted the Winter Olympics (only Oslo, Sarajevo and Beijing among the capitals) and Founded before the year 1000.

## Credits

- Cities: [GeoNames](https://www.geonames.org) (via the `all-the-cities` package), CC BY 4.0: names and coordinates.
- Population (from 2026-12-07, `CAPPOP_FROM`): one list for every game, `DATA.cappop` in `../data/countries.js` (Wikipedia, "List of national capitals by population"; the whole urban area for the 29 capitals in "List of largest cities"). The GeoNames figures this game used before are kept only in `POP_BEFORE` (`data.js`), so the days before keep their answers (Héctor, 5 Dec 2026: one list, Capitals' list checked against Wikipedia: 161 of the 197 GeoNames figures differed from Wikipedia, 87 of them by more than a quarter, so every capital takes the Wikipedia figure; Colombo and Malabo, which that Wikipedia list does not give, keep Capitals' figure).
- Capitals and country names: Country Grid's data, from [mledoze/countries](https://github.com/mledoze/countries) (ODbL 1.0, adapted). La Paz and Pretoria for Bolivia and South Africa. "Not its country's biggest city": Wikipedia, "List of countries whose capital is not their largest city", plus China.
- Coasts, seas, rivers, heights, hosts: compiled by hand from Wikipedia (CC BY-SA 4.0), coasts checked against [Natural Earth](https://www.naturalearthdata.com) (public domain), October 2026.
- Megacities: UN World Urbanization Prospects 2018 (Wikipedia, "Megacity").
- Fonts: Archivo, Public Sans and Courier Prime (Google Fonts, SIL Open Font License), as in every Geomingo game.

No giveaway squares (Héctor, 2026-11-28, after "Won the World Cup" × "Played the World Cup"): a square is never used when one of its two categories holds 95% or more of the other (`GIVEAWAY` in `index.html`; Capitals already blocked exact matches, now it uses the same 95% rule). Daily grids from 2026-11-29 on that had such a square were made again (3 days in Capitals: 2027-01-13, 2027-01-16, 2027-04-01); other days are unchanged.
