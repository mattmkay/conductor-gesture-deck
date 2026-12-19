import { node } from './util.js';

// The split view's left side while you choose what goes there: one big card per
// panel that is not on screen. Quick-pinch a card to add that panel.
export const picker = {
  id: 'picker',
  code: '+',
  title: 'ADD A PANEL',
  system: true, // not a panel of its own: never in the stack or the menu
  w: 600,
  h: 560,
  home: [400, 480],
  build(panel) {
    const grid = node('div', 'pick-grid');
    panel.body.append(grid);
    panel.meta.textContent = 'PINCH ONE · SWIPE LEFT TO SKIP';
    let shown = '';
    return {
      fill(panels, onPick) {
        const key = panels.map((p) => p.id).join();
        if (key === shown) return;
        shown = key;
        grid.replaceChildren(
          ...panels.map((p) => {
            const b = node('button', 'pick-card');
            b.type = 'button';
            b.dataset.tap = '';
            b.dataset.name = 'add ' + p.def.title;
            b.innerHTML = `<span class="code">${p.def.code}</span><b>${p.def.title}</b><i>${p.def.blurb || ''}</i>`;
            b.addEventListener('click', () => onPick(p));
            return b;
          }),
        );
      },
    };
  },
};
