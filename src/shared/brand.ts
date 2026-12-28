// ─── Brand marks and app icons ───────────────────────────────────────────────────────────────

/** The dA mark from demiArch's waybar/mark.svg (viewBox 0 0 338.44 376.56). */
export const demiarchMarkPath =
  "M112.5 376.56H0l39.59-131.96 10.82-36.08h112.5L225.47 0l112.97 376.56H292.5" +
  "l-39.59-131.96h-54.88l-39.59 131.96ZM56.76 340.48h66.56l28.77-95.88H85.53Z" +
  "m168.71-187.36-16.62 55.4h33.24Z";

export function demiarchMark(className = "da-mark"): string {
  return (
    `<svg class="${className}" viewBox="0 0 338.44 376.56" aria-hidden="true">` +
    `<path fill="currentColor" fill-rule="evenodd" d="${demiarchMarkPath}"/></svg>`
  );
}

const arcessaDark =
  "M52.747,78.556 L36.483,62.293 A19.5,19.5 0 0,1 64.061,34.716 L75.374,46.029 " +
  "A1.5,1.5 0 0,1 73.253,48.151 L61.939,36.837 A16.5,16.5 0 0,0 38.605,60.172 " +
  "L54.868,76.435 A1.5,1.5 0 0,1 52.747,78.556 Z M52.747,70.071 L40.726,58.05 " +
  "A13.5,13.5 0 0,1 59.818,38.958 L64.061,43.201 A1.5,1.5 0 0,1 61.939,45.322 " +
  "L57.697,41.08 A10.5,10.5 0 0,0 42.847,55.929 L54.868,67.95 A1.5,1.5 0 0,1 " +
  "52.747,70.071 Z M66.182,49.565 A1.5,1.5 0 0,1 68.303,47.444 L76.789,55.929 " +
  "A1.5,1.5 0 0,1 74.667,58.05 Z M49.919,50.272 A1.5,1.5 0 0,1 52.04,48.151 " +
  "L62.646,58.757 A1.5,1.5 0 0,1 60.525,60.879 Z";
const arcessaLight =
  "M59.111,67.95 L44.969,53.808 A7.5,7.5 0 0,1 55.575,43.201 L66.182,53.808 " +
  "A1.5,1.5 0 0,1 64.061,55.929 L53.454,45.322 A4.5,4.5 0 0,0 47.09,51.686 " +
  "L61.232,65.828 A1.5,1.5 0 0,1 59.111,67.95 Z";

/** The Arcessa round3 icon: dark and white strokes on a light Material blue circle. */
export function arcessaIcon(className = "app-icon"): string {
  return (
    `<svg class="${className}" viewBox="0 0 108 108" aria-hidden="true">` +
    '<circle cx="54" cy="54" r="54" fill="#b3c5ff"/>' +
    `<g transform="translate(-14 -10) scale(1.26)">` +
    `<path fill="#1b1b1f" fill-rule="evenodd" d="${arcessaDark}"/>` +
    `<path fill="#ffffff" fill-rule="evenodd" d="${arcessaLight}"/></g></svg>`
  );
}

function tile(className: string, background: string, inner: string): string {
  return (
    `<svg class="${className}" viewBox="0 0 48 48" aria-hidden="true">` +
    `<rect x="2" y="2" width="44" height="44" rx="10" fill="${background}"/>${inner}</svg>`
  );
}

export type IconName =
  | "terminal"
  | "arcessa"
  | "demiarch"
  | "about"
  | "software"
  | "contact"
  | "plugins"
  | "settings"
  | "wallpapers"
  | "keys"
  | "files"
  | "monitor"
  | "wiki";

export function appIcon(name: IconName, className = "app-icon"): string {
  const stroke = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';
  switch (name) {
    case "arcessa":
      return arcessaIcon(className);
    case "demiarch":
      return tile(
        className,
        "#111111",
        `<g transform="translate(13.6 10.5) scale(0.0717)"><path fill="#fff" ` +
          `fill-rule="evenodd" d="${demiarchMarkPath}"/></g>`,
      );
    case "terminal":
      return tile(
        className,
        "#1b1b26",
        `<path d="M12 17l7 7-7 7" ${stroke} stroke="var(--primary)" stroke-width="3.4"/>` +
          `<path d="M23 32h13" ${stroke} stroke="var(--tertiary)" stroke-width="3.4"/>`,
      );
    case "about":
      return tile(
        className,
        "var(--primary-container)",
        '<circle cx="24" cy="19" r="7" fill="var(--on-primary-container)"/>' +
          '<path d="M11 38c2-8 7.5-11 13-11s11 3 13 11z" fill="var(--on-primary-container)"/>',
      );
    case "software":
      // A code window: a title bar with three dots, and </>.
      return tile(
        className,
        "#478cbf",
        '<rect x="10" y="12" width="28" height="24" rx="4" ' + stroke + ' stroke="#fff" ' +
          'stroke-width="2.6"/>' +
          '<path d="M10 19h28" stroke="#fff" stroke-width="2.6"/>' +
          '<circle cx="14" cy="15.5" r="1.2" fill="#fff"/>' +
          '<circle cx="17.6" cy="15.5" r="1.2" fill="#fff"/>' +
          '<circle cx="21.2" cy="15.5" r="1.2" fill="#fff"/>' +
          '<path d="M21 23.5l-4 4 4 4M27 23.5l4 4-4 4M25.5 22.5l-3 10" ' + stroke + ' ' +
          'stroke="#fff" stroke-width="2.4"/>',
      );
    case "contact":
      return tile(
        className,
        "var(--tertiary)",
        `<rect x="11" y="15" width="26" height="19" rx="3" ${stroke} ` +
          'stroke="var(--on-tertiary)" stroke-width="2.8"/>' +
          `<path d="M12 17l12 9 12-9" ${stroke} stroke="var(--on-tertiary)" ` +
      'stroke-width="2.8"/>',
      );
    case "plugins":
      return tile(
        className,
        "#2d2c33",
        '<path d="M14 18h6a4 4 0 1 1 8 0h6v6a4 4 0 1 1 0 8v6H28a4 4 0 1 0-8 0h-6V32' +
          'a4 4 0 1 0 0-8z" fill="var(--primary)"/>',
      );
    case "settings":
      return tile(
        className,
        "#3b3a43",
        '<path d="M24 12l3 3.2 4.3-.9 1.3 4.2 4.1 1.6-.9 4.3L38 27.6l-3.2 3 .9 4.3-4.2 1.3' +
          "-1.6 4.1-4.3-.9L24 42.6l-3-3.2-4.3.9-1.3-4.2-4.1-1.6.9-4.3L9 27l3.2-3-.9-4.3 4.2" +
          '-1.3 1.6-4.1 4.3.9z" fill="#c9c6d2" transform="translate(0 -3.3)"/>' +
          '<circle cx="24" cy="24" r="5.2" fill="#3b3a43"/>',
      );
    case "wallpapers":
      return tile(
        className,
        "var(--secondary-container)",
        '<rect x="10" y="13" width="28" height="22" rx="3" fill="var(--surface)"/>' +
          '<path d="M12 33l8-9 6 6 4-4 6 7z" fill="var(--primary)"/>' +
          '<circle cx="30.5" cy="19.5" r="2.6" fill="var(--tertiary)"/>',
      );
    case "keys":
      return tile(
        className,
        "#2d2c33",
        '<rect x="9" y="16" width="30" height="17" rx="3" fill="none" stroke="#d6d3de" ' +
          'stroke-width="2.4"/><path d="M14 21h2M19 21h2M24 21h2M29 21h2M34 21h0M17 28h14" ' +
          'stroke="#d6d3de" stroke-width="2.4" stroke-linecap="round"/>',
      );
    case "files":
      return tile(
        className,
        "#3d6db5",
        '<path d="M11 15h9l3 3h14v16a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2z" fill="#9cc2ff"/>',
      );
    case "monitor":
      return tile(
        className,
        "#22313a",
        '<path d="M10 30l7-9 6 5 6-11 9 15" fill="none" stroke="#7fe0c4" stroke-width="2.8" ' +
          'stroke-linecap="round" stroke-linejoin="round"/>',
      );
    case "wiki":
      // An open book with a few lines of text on each page.
      return tile(
        className,
        "#2f4a3c",
        '<path d="M24 15c-3-2.5-7.5-3-13-2.5v21c5.5-.5 10 0 13 2.5 3-2.5 7.5-3 13-2.5v-21' +
          'c-5.5-.5-10 0-13 2.5z" fill="#d7f2e3"/>' +
          '<path d="M24 15v21" stroke="#2f4a3c" stroke-width="1.8"/>' +
          '<path d="M14.5 19h6M14.5 23h6M14.5 27h6M27.5 19h6M27.5 23h6M27.5 27h6" ' +
          'stroke="#2f4a3c" stroke-width="1.6" stroke-linecap="round"/>',
      );
  }
}
