# harsh.bet

`harsh.bet` is the personal site. The domain root and `/portfolio/` serve the portfolio. `/apps/` lists the apps. `/today/` shows what is left of the day from Daymark, Fare and Gym. Every app lives in its own public repository; this one holds the apps page, the root redirect, Today and the shared help page at `/documentation/`.

## Project map

| Path | Project | Repository |
| --- | --- | --- |
| `/` | Portfolio (redirects to `/portfolio/`) | `Harsh4873/portfolio` |
| `/portfolio/` | Portfolio | `Harsh4873/portfolio` |
| `/apps/` | Apps page | `Harsh4873/harsh4873.github.io` |
| `/today/` | Today | `Harsh4873/harsh4873.github.io` |
| `/pickledger/` | PickLedger | `Harsh4873/pickledger` |
| `/simulator/` | Simulator | `Harsh4873/simulator` |
| `/daymark/` | Daymark (habits and to-do lists) | `Harsh4873/daymark` |
| `/gym/` | Gym | `Harsh4873/gym` |
| `/fare/` | Fare | `Harsh4873/fare` |
| `/recipes/` | Recipes | `Harsh4873/recipes` |
| `/genes/` | MtbScope | `Harsh4873/genes` |
| `/research/` | Paper reader | `Harsh4873/research` |
| `/quizlet/` | Flashcards | `Harsh4873/quizlet` |
| `/notes/` | Notes | `Harsh4873/notes` |
| `/shotlab/` | ShotLab | `Harsh4873/shotlab` |
| `/degree/` | Degree | `Harsh4873/degree` |
| `/radar/` | Radar (campus events and paid studies) | `Harsh4873/radar` |
| `/timer/` | Timer | `Harsh4873/timer` |
| `/video/` | Video | `Harsh4873/video` |
| `/ledger/` | Ledger (spending, bills and prices) | `Harsh4873/ledger` |
| `/stage/` | Stage (camera teleprompter) | `Harsh4873/stage` |
| `/convert/` | Convert (text to spreadsheet) | `Harsh4873/convert` |

The user-site repository owns the `harsh.bet` custom domain. GitHub Pages applies that domain to the project repositories at their matching paths, so project repositories do not contain a `CNAME` file.

Daymark replaced two older apps, Slate and Planner. Their repositories are archived, and the pages in `slate/` and `planner/` here send the old links on to Daymark. If a browser or a Home Screen icon still holds something Daymark can't read, the page offers it as a file first.

`/today/` reads what the three apps already keep in the browser and never writes back. It lists late, due and upcoming tasks, unfinished habits, today's workout, and food logged against its goals.

## Icons and the Home Screen

The icons are pictures of 3D models. Each app ships its own `apple-touch-icon.png` (180 by 180, no transparency, since iPhones ignore SVG and fill transparent corners with black), plus 192 and 512 icons and a padded one for Android. `public/app-icons/` holds the copies shown on the apps page.

An iPhone keeps a separate copy of saved data for every Home Screen icon. The manifests for `/apps/` and `/today/` use the scope `/`, so opening apps from either icon stays in one window with one set of data.

Each source app owns its own storage contract, and Today only reads it. Daymark's lists are the one with a fixture: `tests/fixtures/saved-lists.json` is a copy of the file Daymark's own tests keep, and `src/today/data.test.ts` asserts Today can still parse it. Copy the file over from the Daymark repository whenever that shape changes.

## Local checks

```bash
npm ci
npm test          # Today data contract (node --test) + smoke tests (pytest)
npm run typecheck
npm run upcheck
```

`npm run upcheck` builds the site and checks its files, links to every app, icons, manifests and the custom domain without opening a browser.

Historical app branches and the `pre-repo-split-2026-07-14` tag remain in this repository as migration rollback points. New app work belongs in the standalone repositories above.
