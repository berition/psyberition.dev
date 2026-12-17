<h1 align="center">psyberition.dev</h1>

<p align="center">
  The source for <a href="https://psyberition.dev">psyberition.dev</a>, my personal homepage.
  <br>
  A demiArch desktop in the browser on a computer, an Arcessa Launcher home screen on a
  phone.
</p>

<p align="center">
  <a href="https://psyberition.dev">
    <img src="docs/desktop-and-phone.webp" width="100%"
      alt="Left: the demiArch desktop with a terminal running demiarch-fetch beside the About
      window. Right: the Arcessa Launcher home screen on a phone.">
  </a>
</p>

## What's on the page

The page is plain, crawlable HTML first, with About, [Arcessa Launcher][arcessa-page],
[demiArch][demiarch-page], Games and Contact. With JavaScript on, it boots one of two
recreations over that page, picked by screen width: viewports wider than 800px get the
desktop, narrower ones get the phone.

<table>
<tr>
<td width="50%" valign="top">

### Desktop: demiArch

A recreation of [demiArch][demiarch], my Arch-based Linux distro.

- Limine boot menu, a boot log and the ly login screen
- Hyprland-style tiling with a centered master layout, or standard mode with floating
  windows, title bars and a taskbar
- Six floating waybar panels along the top and bottom, plus a notification center
- matugen-style colors pulled from the wallpaper, so switching wallpapers recolors
  the desktop
- A Ghostty-style terminal with `demiarch-fetch`, `arcessa-fetch` and `github-fetch`
- Alt-based keybinds that you can remap in Settings

</td>
<td width="50%" valign="top">

### Phone: Arcessa Launcher

A recreation of [Arcessa Launcher][arcessa], my Android launcher.

- A grid of tiles with Arcessa's grouped corners and adaptive card colors
- Press, hold and drag to rearrange the tiles
- A search bar at the bottom, within thumb reach, and the A to Z app drawer beside it
- Tiles open each app full screen, including the terminal

</td>
</tr>
</table>

Each version shows a small text hint along the top of the wallpaper that the other version
exists. You can turn the hint off in Settings.

Add [`?plain`](https://psyberition.dev/?plain) to the URL to skip all of this and read the
plain page.

## Project layout

```text
content/        Crawlable page text, shared by the plain pages and the desktop windows
src/boot/       Limine menu, boot log and ly login
src/desktop/    Compositor, waybar, keybinds, launcher and notifications
src/mobile/     The Arcessa-style phone home screen
src/apps/       Terminal and the desktop's app windows
src/theme/      matugen-style palette and wallpapers
src/data/       demiArch config files, ASCII logos and repo trees used by the terminal
public/         Fonts, cursors, wallpapers, images and the share image
```

Built with [Vite](https://vite.dev) and TypeScript. The wallpaper colors come from
[@material/material-color-utilities][mcu], following matugen's defaults.

## Run it locally

```sh
npm install
npm run dev        # development server
npm run build      # type-check and build into dist/
npm run preview    # serve dist/ on http://127.0.0.1:4173
```

## Deploy

Every push to `main` builds the site and publishes it to GitHub Pages through
[`.github/workflows/pages.yml`](.github/workflows/pages.yml).

## License

The site's code is under the [BSD Zero Clause License](LICENSE) (0BSD), the same as
demiArch. The Maple Mono NF font files in `public/fonts/` are under the SIL Open Font
License; see [`public/fonts/MapleMono-LICENSE.txt`](public/fonts/MapleMono-LICENSE.txt). The
Arcessa icon and screenshot come from the Arcessa Launcher repository. The cursor images in
`public/cursors/` are [GoogleDot](https://github.com/ful1e5/Google_Cursor) by ful1e5
(GoogleDot-Black), under GPL-3.0; see
[`public/cursors/LICENSE.txt`](public/cursors/LICENSE.txt).

[arcessa]: https://github.com/PSYberition/arcessa-launcher
[demiarch]: https://github.com/PSYberition/demiArch
[arcessa-page]: https://psyberition.dev/arcessa/
[demiarch-page]: https://psyberition.dev/demiarch/
[mcu]: https://github.com/material-foundation/material-color-utilities
