# The Clifford Kitchen

Our recipe app: search the recipes we cook by name, ingredient, difficulty and time, and add new ones from a link. It's a static site served by GitHub Pages and installs on an iPhone from Safari (Share > Add to Home Screen).

## How it works

- **Shared list.** Every recipe lives in [`data/recipes.json`](data/recipes.json) in this repo, so both phones see the same list. Each phone saves changes straight to that file through the GitHub API, using a fine-grained key that's entered once in the app's Settings and kept only in that browser.
- **Import from a link.** A browser can't read another site's page, so the app hands the link to a GitHub Action ([`import.yml`](.github/workflows/import.yml)). The Action opens the page, reads the schema.org Recipe data that most recipe sites publish for search engines, and adds the recipe to `data/recipes.json`. The app follows the run and opens the recipe when it's done (usually under a minute). If a site blocks automated readers or has no recipe data, the app offers to type it in.
- **Difficulty.** If a recipe doesn't state one, the app estimates it from total time, ingredient count, step count and techniques that take practice (deep frying, kneading, tempering…). See `deriveDifficulty` in [`js/core.js`](js/core.js). It can be overridden in Edit.
- **Meal types.** Each recipe has one or more meal types (Dinner, Breakfast, Lunch, Sides, Snacks, Desserts, Drinks), shown as tabs on the home screen. Older recipes without one count as Dinner.
- **Made it log.** “We made this” records the day in `cooked.dates`. The History sheet lets you add a past day or remove one, and the “Longest since made” sort puts the ones you haven't cooked lately first.
- **Timers.** Times written in a step (“3–5 minutes”, “about 1 hour”) are buttons that start a timer; a range counts down from its low end. Timers stay on the device that started them, keep the screen awake while they run, and chime when they finish while the app is open.
- **Cook mode.** “Start cook mode” on a recipe shows one big step at a time and reads it aloud. Say “next”, “back”, “repeat” or “stop” (stops a ringing timer), or swipe, tap the big buttons or use the arrow keys. It uses the browser’s own speech recognition, so it asks for the microphone; nothing is recorded or saved.
- **Appearance.** Light, dark or automatic, set in Settings or with the moon button. On iPad-sized screens the recipe shows the photo beside the title and the ingredients beside the steps.
- **Credit.** Recipes keep a link to their source and the author's name. The app shows the source's photo from its own site rather than copying it here.

## The key each phone needs

GitHub > Settings > Developer settings > Fine-grained tokens > Generate new token.
Repository access: only `recipe-box`. Permissions: **Contents** read and write, **Actions** read and write.

## Sharing a link from Safari (optional)

Opening `https://jdclifford.github.io/recipe-box/?add=<recipe link>` opens the app with that link ready to import, so an iPhone Shortcut on the share sheet can send pages straight in.

## Files

- `index.html`, `css/app.css`, `js/app.js` the app
- `js/github.js` reading, saving and starting imports
- `js/core.js` difficulty, time, meal-type, step-timer and serving-scaling logic shared by the app and the importer
- `js/timers.js` kitchen timers
- `js/voice.js` cook mode’s voice commands and reading aloud
- `scripts/import-recipe.js` the importer the Action runs (Node, no dependencies)
