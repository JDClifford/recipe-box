# Asheville Eats

John and Breez's list of Asheville restaurants: browse and filter, keep a want list, let "Pick for us" choose, and after a visit each of you rates it on a "would we go back" scale. Served at https://jdclifford.github.io/recipe-box/eats/ and installs on an iPhone from Safari (Share > Add to Home Screen).

- **Shared list.** Everything lives in [`data.json`](data.json): the places, visit dates, both ratings, notes and the want list. Each phone saves to it through the GitHub API with the same fine-grained key The Clifford Kitchen uses (Contents read and write on `recipe-box`), entered once in Settings.
- **The scale.** Hard pass, One and done, I'd go back, Can't wait (a treat to repeat soon), Hall of fame (an all-time favorite). John and Breez each pick their own.
- **Visit notes.** Each visit date keeps what John had, what Breez had and any other notes, under `visits[id].log[date]`.
- **Pick for us** chooses at random from the places you haven't been that match your filters (or from the want list when that tab is open).
- **The starting list** was checked against restaurant sites, the 2026 Michelin Guide picks and local news in December 2026. Places marked "Check hours" had thinner recent proof of being open.

Files: `index.html`, `app.css`, `app.js`, `data.json`, `manifest.webmanifest`, `icons/`.
