// Small helpers for building the page.

// el('button', { class: 'x', onclick: fn }, 'text', child...)
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else if (name === 'html') node.innerHTML = value; // only for our own drawings
    else if (name in node && typeof value !== 'string') node[name] = value;
    else node.setAttribute(name === 'class' ? 'class' : name, value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

// label: text, or a list of texts and elements
export const button = (label, onclick, props = {}) =>
  el('button', { type: 'button', class: 'btn', onclick, ...props }, [label].flat());

export const list = (items) => el('ul', { class: 'reasons' }, items.map((t) => el('li', {}, t)));
