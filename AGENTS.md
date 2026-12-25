# AGENTS.md

This file provides guidance to coding agents (Claude Code, Codex, etc.) when working with code in this repository.

## What this is

Twenty Eleven Showcase Slider is a WordPress.org plugin that makes the featured posts on Twenty Eleven’s Showcase page template advance on their own every four seconds. It is one PHP file and one vanilla JavaScript file, with no settings and no stored data.

The default branch is `trunk`. `README.md` is also the WordPress.org readme, so keep its header lines and section headings in that format.

## Commands

Use the Node version in `.nvmrc`.

```bash
composer install       # PHPCS with the WordPress standard, and PHPUnit
npm ci

npm run build          # regenerates js/twenty-eleven-showcase-slider.min.js

# Same check as CI
vendor/bin/phpcs --standard=WordPress --extensions=php --ignore="node_modules,vendor" .

# E2E tests against a local site (Docker), which installs and activates Twenty Eleven
npm run start
npm run test:e2e:install
npm run test:e2e
npm run test:e2e:coverage    # same tests against the unminified script, fails below 100% coverage

# PHPUnit in a second local site
npm run start:tests          # add “-- --xdebug=coverage” for the coverage command
npm run test:php
npm run test:php:coverage    # fails below 100% coverage
```

- PHPUnit runs twice, once with Twenty Eleven and once with another theme, because the plugin checks the theme only once, while loading. Each test file belongs to one of the two suites in `phpunit.xml`.
- The e2e tests share their posts and pages, so a test that changes the site has to put it back. The carousel tests move the browser’s clock with `page.clock` instead of waiting. The activation test uses the real clock on purpose, to prove that the real timer works.
- If port 8888 is taken, set `WP_ENV_PORT` for both `npm run start` and `npm run test:e2e`. The PHPUnit site uses port 8889, which the same variable changes.
- `composer install` creates a `composer.lock`. The repo doesn’t track one, so don’t commit it.
- The PHPCS job runs on every push. Its lint step never fails, but the next step, `cs2pr`, fails the job on any error or warning. It isn’t a required check.
- `trunk` requires the “Playwright E2E” check. It only runs `npm run test:e2e:coverage`, so it doesn’t notice an outdated minified file. Only `update-tested-up-to.yml` runs `npm run test:e2e`, which uses that file, and only when there’s a new major WordPress version. Don’t add `paths:` filters under `pull_request` in `test-e2e.yml`: a required check that never reports blocks the PR.
- Actions in `.github/workflows/` are pinned to a full commit, with the version in a comment; Dependabot updates both. A tag can be moved to other code, and some of these steps see the WordPress.org password.

## How it works

- The plugin file returns early unless the parent theme is `twentyeleven`, so child themes work and every other theme loads nothing.
- On pages that use the `showcase.php` template, it dequeues the theme’s `twentyeleven-showcase` script and enqueues its own in the footer. The theme enqueues its script at the top of the template, before `wp_enqueue_scripts` runs, which is why dequeuing on that hook works.
- The script replaces the theme’s click handling as well as adding the timer. It relies on the theme’s markup: links in `.feature-slider` whose hash points at a `#featured-post-N` section, and an `active` class on the current link.
- The timer stops while the tab is hidden or the slider is off screen, and never starts for visitors who prefer reduced motion. Clicking a slide restarts it.

## Gotchas

- **Commit the minified file.** The deploy has no build step, so after changing `js/twenty-eleven-showcase-slider.js`, run `npm run build` and commit both files.
- **The local site loads the minified file,** so that the e2e tests cover what ships. To work on the unminified one without rebuilding, turn `SCRIPT_DEBUG` on under `config` in a `.wp-env.override.json`, and don’t commit that file.
- Other code may refer to the script handle `twenty-eleven-showcase-slider` or the two `twentyeleven_showcase_slider_*` functions, so keep those names.

## Release and WordPress.org sync

- **Releasing:** set the same whole number in the `Version` header and `Stable tag` in `README.md`, add a changelog entry, and rebuild the minified file. Then push a tag with that number (`5`). `deploy.yml` publishes it to WordPress.org, unless that version already exists there. The version in `package.json` isn’t used.
- **Readme and assets:** a push to `trunk` that changes `Tested up to` or `.wordpress-org/` (the live preview’s blueprint) goes live right away, for the released version too. Other `README.md` changes go out with the next release. Nothing is synced while `Stable tag` names a version that isn’t on WordPress.org yet, so push the release tag right after merging a version bump.
- **Tested up to:** `update-tested-up-to.yml` checks for a new WordPress version every Friday, runs PHPUnit and the e2e tests against it, then opens and merges its own PR.
- **What ships:** everything not listed in `.distignore`. Add new development files there.
