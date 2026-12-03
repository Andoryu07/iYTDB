/** Appearance: colour theme and accent colour, stored per device (same options as Watchlistd). */

export type ThemeChoice = "system" | "dark" | "black" | "light";

export const THEMES: Record<ThemeChoice, string> = { system: "System", dark: "Dark", black: "Black", light: "Light" };

export const ACCENTS = [
  { name: "Violet", value: "#8b3dff" },
  { name: "Green", value: "#00d45a" },
  { name: "Blue", value: "#2f6bff" },
  { name: "Pink", value: "#ff2e88" },
  { name: "Red", value: "#ff2d2d" },
  { name: "Orange", value: "#ff7a00" },
  { name: "Yellow", value: "#ffd400" },
  { name: "Cyan", value: "#00c8e0" },
] as const;

const THEME_KEY = "iytdb-theme";
const ACCENT_KEY = "iytdb-accent";

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage unavailable: still applied for this page
  }
};

export function getTheme(): ThemeChoice {
  const v = read(THEME_KEY);
  return v === "system" || v === "light" || v === "black" || v === "dark" ? v : "dark";
}

export function getAccent(): string {
  const v = read(ACCENT_KEY);
  return v && /^#[0-9a-f]{6}$/i.test(v) ? v : ACCENTS[0].value;
}

function resolved(choice: ThemeChoice): Exclude<ThemeChoice, "system"> {
  if (choice !== "system") return choice;
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** Black or white text on accent-coloured surfaces, whichever reads better. */
export function contrastOn(hex: string): string {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return lum > 0.2 ? "#050505" : "#ffffff";
}

export function applyTheme(choice: ThemeChoice = getTheme(), accent: string = getAccent()): void {
  const root = document.documentElement;
  root.setAttribute("data-theme", resolved(choice));
  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-contrast", contrastOn(accent));
}

export function setTheme(choice: ThemeChoice): void {
  write(THEME_KEY, choice);
  applyTheme(choice);
}

export function setAccent(value: string): void {
  write(ACCENT_KEY, value);
  applyTheme(getTheme(), value);
}

if (typeof matchMedia === "function") {
  matchMedia("(prefers-color-scheme: light)").addEventListener?.("change", () => {
    if (getTheme() === "system") applyTheme();
  });
}
