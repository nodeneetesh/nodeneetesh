// Logos from simple-icons, with simple line icons as fallback. All icons are drawn in a 24x24 box.
import * as si from "simple-icons";

const LINE = {
  system:
    '<rect x="3" y="3" width="6" height="6"/><rect x="15" y="3" width="6" height="6"/><rect x="9" y="15" width="6" height="6"/><path d="M9 6h6M6 9v3h12V9M12 12v3"/>',
  dsa: '<rect x="9" y="2.5" width="6" height="5"/><rect x="2.5" y="16.5" width="6" height="5"/><rect x="15.5" y="16.5" width="6" height="5"/><path d="M12 7.5v4M5.5 16.5v-5h13v5"/>',
  api: '<path d="M8 4c-2 0-3 1-3 3v2c0 1.5-1 3-3 3 2 0 3 1.5 3 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1.5 1 3 3 3-2 0-3 1.5-3 3v2c0 2-1 3-3 3"/><path d="M12 11v.01M12 14v.01"/>',
  linkedin:
    '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V17M8 7.5v.01M12 17v-6.5M12 13.5c0-2 1.3-3 2.8-3S18 11.4 18 13.5V17"/>',
  generic: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 12h8M12 8v8"/>',
};

/** Markup for an icon at (x, y) with the given pixel size and colour. */
export function icon(name, x, y, size, color) {
  const s = size / 24;
  const tf = `translate(${x} ${y}) scale(${+s.toFixed(4)})`;
  if (name.startsWith("line:")) {
    const body = LINE[name.slice(5)] ?? LINE.generic;
    return `<g transform="${tf}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
  }
  const entry = si[name];
  if (!entry) {
    console.warn(`simple-icons has no "${name}"; using a line icon.`);
    return `<g transform="${tf}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LINE.generic}</g>`;
  }
  return `<g transform="${tf}"><path fill="${color}" d="${entry.path}"/></g>`;
}
