
## Auto-deploy (no manual uploads)

`npm run dist` (inside `site/`) builds the site and copies it to `/dist`. Commit and push.
On the server, a cPanel cron job runs every 5 minutes:

    php /home/vbkug/web.theplanetco.com/api/deploy.php

It checks the latest commit on the branch, downloads it from GitHub and copies `dist/` over the subdomain folder
(it never touches `api/uploads/`). Log: `api/uploads/deploy.log` (blocked from the web).

## First admin account on a new client site

The dashboards of `elegant-boutique`, `advland` and `ateljedantel` create their first account on the login page.
That page asks for a setup key. The site writes the key once to `storage/setup-key.php` (a folder the web server never
serves); open that file in the hosting file manager, copy the key on its last line and type it on the page. The file is
removed when the account is created. Sites that already have an account are not affected.
