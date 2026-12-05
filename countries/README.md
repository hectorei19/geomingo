# Countries (Geomingo)

Part of [Geomingo](https://geomingo.com/), daily geography games. The game was called Country Grid (and Borderline before that); the saved data keep those names (`bl-` keys, game id `borderline`).

Geography grid game: name a country that matches each row and column (197 to choose from: the 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan, the same list as every Geomingo game). Territories such as Hong Kong or Greenland are still in the data, so old games show them, but since 2026-11-10 they are never answers (daily grids before that day keep them, so those days stay as they were; see `ONLY_COUNTRIES_FROM` in `index.html`). Land neighbours count only countries too. Every grid is checked so it can always be completed, whatever answers are given.
Today's grid (one 4×4 Normal grid a day for everyone), Solo (unlimited grids), or With friends (online rooms, up to 4 phones) via Firebase Realtime Database.

Files:
- `index.html` – the game's own part (categories, grid rules, how a right answer looks, its texts in `GRID`); the rest of the game is shared with Capitals in `../grid/engine.js` and `../grid/grid.css`; its country data and flags come from the Geomingo country database (`../data/countries.js`, `../data/flag-files.js`: one file per flag in `../data/flags/`) and its daily grids from `daily.js`, loaded just before the game script (big one-line files: grep them, never read them whole). Its look (colours, fonts, Mingo, the header, the result window) comes from Geomingo's shared files in `../brand/`.
- `version.json` – the version number; change it together with `appVersion` in `GRID` in `index.html` so phones with the game open get the reload notice.
- `../brand/firebase-config.js` – the Firebase web config shared by every game.
- `database.rules.json` – rules to paste in Firebase → Realtime Database → Rules.

## Daily grids

The daily grids are fixed in advance in `daily.js` (`DAILY_FIXED`, one entry per day from 2026-10-15 to 2027-10-15), so adding or changing categories never changes a day's grid. Days not in the list fall back to generating the grid from the date. The days from 2026-11-10 on were made again with the recipe below when territories stopped counting. On 2026-11-10 Peru and Costa Rica got their flags with the coat of arms (as in Flag Pie), and five days that no longer passed the check (2027-01-21, 2027-03-25, 2027-03-31, 2027-04-24, 2027-06-01) were made again the same way, avoiding the categories of the three days before and after.
Since 2026-11-13 the days are made with one more rule, so the same spelling questions do not come back all the time: at most one "spelling" category per grid (the name family, plus "Capital starts with…", "Capital starts with same letter" and "Capital name has 2+ words"), and only if no grid of the two days before had one. The days 2026-11-13 to 2027-10-15 were made again that way (before: a spelling category on about 7 days in 10; now about 3 in 10). Days before 2026-11-13 are unchanged.
Easier two months (Héctor, 2026-11-16, players found it too hard): the days 2026-11-17 to 2027-01-16 were made again the same way, but only with well-known categories (no development, forest, coastline, median age, corruption, urban, neighbour counts, centre latitude, capital size, metro, nuclear power, Commonwealth…). Other days are unchanged.
Data fixes of 2026-11-19 (player report): French is no longer official in Mali, Burkina Faso and Niger; Kazakhstan's flag has no green; Slovenia, Croatia and Paraguay have gold (Paraguay also green) in their flags. Grids before that day use the old data (`dataAsBefore` in `../data/countries.js`, `setPre` here), so past days stay the same. Fourteen later days that no longer passed the check (2026-11-28, 2026-12-11, 2026-12-15, 2027-02-28, 2027-04-05, 2027-06-17, 2027-06-19, 2027-07-03, 2027-08-01, 2027-08-04, 2027-08-27, 2027-09-05, 2027-09-21, 2027-10-10) were made again the same way, avoiding the categories of the three days before and after (and, until 2027-01-16, only well-known categories).
Data fix of 2026-12-06 (content audit, Héctor 5 Dec): Bulgaria pays with the euro (`FIX4` in `../data/countries.js`); days before keep the lev (`setF3` here). Three later days that no longer passed the check with Bulgaria in "Uses the euro" (2026-12-11, 2027-05-04, 2027-07-30) were made again with the recipe below (no category of the 3 days before or after; 2026-12-11 only with the easy categories).

Content audit (Héctor, 5 Dec 2026): the 12 fixed days that no longer passed the check (9 of them since the Union Jack counts as a cross) were made again the same way: 2026-12-15, 2026-12-19, 2027-01-22, 2027-02-18, 2027-02-28, 2027-04-09, 2027-06-04, 2027-07-14, 2027-07-16, 2027-08-29, 2027-09-04, 2027-09-14. `node ../grid/tools/check-daily.js` lists the days that fail after a data change.

To add more days before the list runs out, open the game in a browser, run this in the console and paste the result into `DAILY_FIXED` (merging `labels` and `days`). A category never comes back within 3 days and appears at most 45 times a year:

```js
const SPELL=new Set(CATS.filter(k=>k.fam==='name'||(k.fam==='cap'&&/starts with|2\+ words/.test(k.label))).map(k=>k.label));
const labels=[...DAILY_FIXED.labels],idx=new Map(labels.map((l,i)=>[l,i])),days={},count={},recent=[];
for(let d=0;d<366;d++){const key=new Date(Date.parse('2027-10-16T12:00Z')+d*864e5).toISOString().slice(0,10);
  AVOID=new Set(recent.slice(-3).flat());for(const l in count)if(count[l]>=45)AVOID.add(l);
  if(recent.slice(-2).flat().some(l=>SPELL.has(l)))SPELL.forEach(l=>AVOID.add(l));
  let seed=dailySeed(key),g=null;for(let k=0;k<200;k++){const t=generate(DAILY_N,seed,DAILY_DIFF);
    if(t&&[...t.rows,...t.cols].filter(i=>SPELL.has(CATS[i].label)).length<=1){g=t;break}seed=(seed+1)%7962624}
  AVOID=null;if(!g)continue;const ls=[...g.rows,...g.cols].map(i=>CATS[i].label);recent.push(ls);ls.forEach(l=>count[l]=(count[l]||0)+1);
  days[key]=ls.map(l=>{if(!idx.has(l)){idx.set(l,labels.length);labels.push(l)}return idx.get(l)})}
copy(JSON.stringify({labels,days}))
```

No giveaway squares (Héctor, 2026-11-28, after "Won the World Cup" × "Played the World Cup"): a square is never used when one of its two categories holds 95% or more of the other (`GIVEAWAY` in `index.html`; Capitals already blocked exact matches, now it uses the same 95% rule). Daily grids from 2026-11-29 on that had such a square were made again (23 days in Countries, from 2026-12-07 to 2027-09-14); other days are unchanged.

How categories are picked: every category has the same chance, then `CATW` (measured weights) holds back the ones that fit with almost anything, and `WILD` halves the chance of the two broadest ("Drives on the left", "Independence from the UK"). The weights only apply up to 4 × 4.

## Credits

- Country data: [mledoze/countries](https://github.com/mledoze/countries) (npm `world-countries`), Open Database License (ODbL) 1.0. Adapted: some names shortened; a few borders, official languages, currencies and capitals corrected; Antarctica removed; "drives on the left" list added by hand.
- Flag colours (measured, then checked by eye), flag symbols, seas, peaks, memberships, monarchies and sport lists: compiled by hand, correct as of October 2026.
- Population, capitals, development and economy, politics and history, geography and sport categories: Wikipedia lists (CC BY-SA 4.0), downloaded in October 2026; each list and its original source (UN, UNDP, World Bank, CIA World Factbook, Transparency International...) is named in the game's Credits and in each category's info.
- Flags: [flag-icons](https://github.com/lipis/flag-icons), MIT License. Peru and Costa Rica are shown with their coat of arms, taken from the flags of Flag Pie ([hjnilsson/country-flags](https://github.com/hjnilsson/country-flags), public domain) and set on the square flag.
- Fonts: Fredoka and Nunito (Google Fonts, SIL Open Font License).
- Online rooms: Firebase Realtime Database.
