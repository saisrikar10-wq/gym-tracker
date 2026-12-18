// Colour schemes. Muscles are always white; a tapped muscle takes the app's main colour.
export const THEMES = [
  { id: 'orange', name: 'Orange', swatch: ['#FF5A36'] },
  { id: 'crimson', name: 'Crimson', swatch: ['#D7333A'] },
];
const KEY = 'gym-theme-v2';

export function getTheme() {
  const t = localStorage.getItem(KEY);
  return THEMES.some((x) => x.id === t) ? t : 'orange';
}

export function applyTheme(id = getTheme()) {
  localStorage.setItem(KEY, id);
  localStorage.removeItem('gym-theme');
  document.documentElement.dataset.theme = id;
  window.dispatchEvent(new Event('themechange'));
}

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
