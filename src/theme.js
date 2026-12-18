// Colour schemes. The muscles stay red in every scheme; the accent and the
// "tapped muscle" colour change.
export const THEMES = [
  { id: 'crimson', name: 'Crimson & Gold', swatch: ['#D7333A', '#F5B935'] },
  { id: 'ember', name: 'Ember', swatch: ['#FF5A36', '#FFD166'] },
  { id: 'mono', name: 'Mono', swatch: ['#E8E8EC', '#FFFFFF'] },
];
const KEY = 'gym-theme';

export function getTheme() {
  const t = localStorage.getItem(KEY);
  return THEMES.some((x) => x.id === t) ? t : 'crimson';
}

export function applyTheme(id = getTheme()) {
  localStorage.setItem(KEY, id);
  document.documentElement.dataset.theme = id;
  window.dispatchEvent(new Event('themechange'));
}

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
