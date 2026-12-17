// ─── ly's big clock ──────────────────────────────────────────────────────────────────────────
// bigclock = en: 5x5 block digits drawn with full blocks, 24-hour, no seconds.

const glyphs: Record<string, string[]> = {
  "0": ["#####", "##.##", "##.##", "##.##", "#####"],
  "1": ["...##", "...##", "...##", "...##", "...##"],
  "2": ["#####", "...##", "#####", "##...", "#####"],
  "3": ["#####", "...##", "#####", "...##", "#####"],
  "4": ["##.##", "##.##", "#####", "...##", "...##"],
  "5": ["#####", "##...", "#####", "...##", "#####"],
  "6": ["#####", "##...", "#####", "##.##", "#####"],
  "7": ["#####", "...##", "...##", "...##", "...##"],
  "8": ["#####", "##.##", "#####", "##.##", "#####"],
  "9": ["#####", "##.##", "#####", "...##", "#####"],
  ":": [".....", "..#..", ".....", "..#..", "....."],
};

/** Returns five text rows of the time in block glyphs, one space between characters. */
export function bigClockRows(date: Date): string[] {
  const text = `${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
  const rows = ["", "", "", "", ""];
  for (const [characterIndex, character] of [...text].entries()) {
    const glyph = glyphs[character] ?? glyphs["0"] ?? [];
    for (let row = 0; row < 5; row += 1) {
      const separator = characterIndex === 0 ? "" : " ";
      rows[row] +=
        separator + (glyph[row] ?? "").replaceAll("#", "\u2588").replaceAll(".", " ");
    }
  }
  return rows;
}

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** strftime "%a %d %b %H:%M", ly's clock format in demiArch's config.ini. */
export function lyClockText(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${weekdays[date.getDay()]} ${day} ${months[date.getMonth()]} ${hours}:${minutes}`;
}

/** waybar's clock: "{:%H:%M  %a %d %b}". */
export function waybarClockText(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}  ${weekdays[date.getDay()]} ${day} ${months[date.getMonth()]}`;
}
