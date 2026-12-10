import { h, mount } from '../ui/dom';
import { getProfile } from '../app/store';
import { tabbar } from './shell';

export async function homeScreen(): Promise<void> {
  const p = await getProfile();
  mount(h('main', { class: 'screen' },
    h('h1', {}, 'My Home'),
    h('div', { class: 'card stack locked' },
      h('h2', {}, 'Coming in a later version'),
      h('p', { class: 'muted' }, 'Your coins will furnish a small flat, then a bigger home. Nothing is lost meanwhile: coins are saved and included in your backup.'),
      h('p', {}, h('span', { class: 'chip amber' }, `● ${p.coins} coins saved`))),
    ), tabbar());
}
