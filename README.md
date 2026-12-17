# psyberition.dev

The source for [psyberition.dev](https://psyberition.dev), PSYberition's personal homepage.

The page is plain, crawlable HTML with an About section and pages for
[Arcessa Launcher](https://psyberition.dev/arcessa/) and
[demiArch](https://psyberition.dev/demiarch/). With JavaScript on, it boots a
recreation of [demiArch](https://github.com/PSYberition/demiArch) in the browser:
the Limine menu, a boot log, the ly login screen and a Hyprland-style desktop with
tiling and standard (floating) modes, a terminal, and windows for each project.
On phones it shows an Arcessa-style home screen instead. Add `?plain` to stay on
the plain page.

## Run it locally

```sh
npm install
npm run dev        # development server
npm run build      # type-check and build into dist/
npm run preview    # serve dist/ on http://127.0.0.1:4173
```

## Deploy

Every push to `main` builds the site and publishes it to GitHub Pages through
`.github/workflows/pages.yml`.

## License

The site's code is under the [BSD Zero Clause License](LICENSE) (0BSD), the same
as demiArch. The Maple Mono NF font files in `public/fonts/` are under the SIL
Open Font License; see `public/fonts/MapleMono-LICENSE.txt`. The Arcessa icon and
screenshot come from the Arcessa Launcher repository.
The cursor images in `public/cursors/` are
[GoogleDot](https://github.com/ful1e5/Google_Cursor) by ful1e5 (GoogleDot-Black),
under GPL-3.0; see `public/cursors/LICENSE.txt`.
