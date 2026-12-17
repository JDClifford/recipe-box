# The Clifford Kitchen

Our recipe app: search the recipes we cook by name, ingredient, difficulty and time, and add new ones from a link. It's a static site served by GitHub Pages and installs on an iPhone from Safari (Share > Add to Home Screen).

## How it works

- **Shared list.** Every recipe lives in [`data/recipes.json`](data/recipes.json) in this repo, so both phones see the same list. Each phone saves changes straight to that file through the GitHub API, using a fine-grained key that's entered once in the app's Settings and kept only in that browser.
- **Import from a link.** A browser can't read another site's page, so the app hands the link to a GitHub Action ([`import.yml`](.github/workflows/import.yml)). The Action opens the page, reads the schema.org Recipe data that most recipe sites publish for search engines, and adds the recipe to `data/recipes.json`. The app follows the run and opens the recipe when it's done (usually under a minute). If a site blocks automated readers or has no recipe data, the app offers to type it in.
- **Difficulty.** If a recipe doesn't state one, the app estimates it from total time, ingredient count, step count and techniques that take practice (deep frying, kneading, tempering…). See `deriveDifficulty` in [`js/core.js`](js/core.js). It can be overridden in Edit.
- **Credit.** Recipes keep a link to their source and the author's name. The app shows the source's photo from its own site rather than copying it here.

## The key each phone needs

GitHub > Settings > Developer settings > Fine-grained tokens > Generate new token.
Repository access: only `recipe-box`. Permissions: **Contents** read and write, **Actions** read and write.

## Sharing a link from Safari (optional)

Opening `https://jdclifford.github.io/recipe-box/?add=<recipe link>` opens the app with that link ready to import, so an iPhone Shortcut on the share sheet can send pages straight in.

## Files

- `index.html`, `css/app.css`, `js/app.js` the app
- `js/github.js` reading, saving and starting imports
- `js/core.js` difficulty, time and serving-scaling logic shared by the app and the importer
- `scripts/import-recipe.js` the importer the Action runs (Node, no dependencies)
