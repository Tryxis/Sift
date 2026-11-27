export const DEFAULT_THEME = "sift";
export const THEME_STORAGE_KEY = "sift:theme";

export const THEMES = [
  { id: "sift", name: "Sift", colors: ["#0c0a08", "#181512", "#c9a45a", "#f6f2ec"] },
  { id: "deep-ocean", name: "Deep Ocean", colors: ["#0B132B", "#1C2541", "#3A506B", "#5BC0BE"] },
  { id: "warm-tide", name: "Warm Tide", colors: ["#EFE8DD", "#76ABAE", "#303841", "#FF5722"] },
  { id: "mulberry", name: "Mulberry", colors: ["#1D356D", "#52366F", "#86396E", "#C23E73"] },
  { id: "redline", name: "Redline", colors: ["#000000", "#830000", "#BC0202", "#FF0000"] },
  { id: "heritage", name: "Heritage", colors: ["#6D0808", "#2D0000", "#757D6F", "#EEEAD7"] },
];

export function isThemeId(value) {
  return THEMES.some(({ id }) => id === value);
}
