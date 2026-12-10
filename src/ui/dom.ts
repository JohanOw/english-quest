// Tiny DOM helpers: no framework.
type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined | null>;
type Child = Node | string | number | false | null | undefined | Child[];

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}
function append(el: Node, children: Child[]) {
  for (const c of children) {
    if (c == null || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
}

export function mount(...nodes: Child[]): void {
  const app = document.getElementById('app')!;
  app.replaceChildren();
  append(app, nodes);
  window.scrollTo(0, 0);
}

export function toast(msg: string, ms = 2600): void {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

/** Bottom sheet. Resolves with the value of the button pressed, or null when dismissed. */
export function sheet<T extends string>(title: string, body: Child, buttons: { label: string; value: T; kind?: 'ghost' | 'danger' }[]): Promise<T | null> {
  return new Promise((resolve) => {
    const close = (v: T | null) => { scrim.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(null); };
    const scrim = h('div', { class: 'scrim', onclick: (e: Event) => { if (e.target === scrim) close(null); } },
      h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('h2', {}, title), body,
        buttons.map((b) => h('button', { class: `btn ${b.kind ?? ''}`, onclick: () => close(b.value) }, b.label))));
    document.body.appendChild(scrim);
    document.addEventListener('keydown', onKey);
    (scrim.querySelector('button') as HTMLButtonElement | null)?.focus();
  });
}

export const levelBars = (level: number, max = 6) => h('span', { class: 'level', 'aria-label': `level ${level} of ${max}` }, Array.from({ length: max }, (_, i) => h('i', { class: i < level ? 'on' : '' })));
