import { h, mount, sheet, toast } from '../ui/dom';
import { getSettings, saveSettings, forgetPacks } from '../app/store';
import { askConflict, getNewPacks } from '../app/autosync';
import { configureAudio, speak } from '../ui/audio';
import { exportToFile, parseBackupText, restoreBackup, summarize, undoRestore, BackupError, type Backup } from '../data/backup';
import { connect, disconnect, getSyncConfig, pullAndRestore, pushNow } from '../data/sync';
import { kvGet } from '../db/idb';
import { go } from '../router';
import { applyTheme } from '../ui/theme';
import { importPack, importedPacks, itemCount, PackError } from '../core/packs';
import { syncSoon } from '../app/autosync';

const when = (t?: number | null) => (t ? new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'never');

async function confirmRestore(b: Backup, from: string): Promise<boolean> {
  const s = summarize(b);
  const r = await sheet(`Restore from ${from}?`,
    h('div', { class: 'stack' }, h('p', {}, `Saved ${new Date(s.exportedAt).toLocaleString('en-GB')}: ${s.words} words, ${s.xp} XP, ${s.days} programmes.`),
      h('p', { class: 'small muted' }, 'It replaces what is on this device. You can undo it once, from this page.')),
    [{ label: 'Restore', value: 'yes' }, { label: 'Cancel', value: 'no', kind: 'ghost' }]);
  return r === 'yes';
}

export async function settingsScreen(): Promise<void> {
  const [st, sync, lastBackup, undo, packRows] = await Promise.all([getSettings(), getSyncConfig(), kvGet<number>('lastBackup'), kvGet<Backup | null>('undoRestore'), importedPacks()]);
  const themeSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Theme' });
  const drawTheme = () => { themeSeg.replaceChildren(...(['system', 'light', 'dark'] as const).map((t) => h('button', { class: (st.theme ?? 'system') === t ? 'on' : '', 'aria-pressed': String((st.theme ?? 'system') === t), onclick: () => { void save({ theme: t }); applyTheme(t); drawTheme(); } }, t === 'system' ? 'Automatic' : t === 'light' ? 'Light' : 'Dark'))); };
  drawTheme();
  const save = async (patch: Partial<typeof st>) => { Object.assign(st, patch); await saveSettings(st); configureAudio({ rate: st.speechRate, sound: st.sound }); };

  /* GitHub sync */
  const repo = h('input', { class: 'field', placeholder: 'username/repository', value: 'JohanOw/english-quest-save', autocapitalize: 'off', autocomplete: 'off', spellcheck: false });
  const token = h('input', { class: 'field', type: 'password', placeholder: 'github_pat_…', autocomplete: 'off', spellcheck: false });
  const syncBox = sync?.token
    ? h('div', { class: 'stack' },
        h('p', {}, sync.conflict ? h('span', { class: 'chip amber' }, '● Two versions') : sync.lastError ? h('span', { class: 'chip amber' }, '● Waiting') : h('span', { class: 'chip teal' }, '● Synced'), ' ', `${sync.owner}/${sync.repo}`),
        h('p', { class: 'small muted' }, `Last sync: ${when(sync.lastSync)}.${sync.lastError ? ` ${sync.lastError}` : ''}`),
        sync.conflict ? h('button', { class: 'btn small', onclick: async () => { await askConflict(); void settingsScreen(); } }, 'Choose which version to keep') : null,
        h('p', { class: 'small muted' }, 'GitHub holds the master copy. This phone keeps a working copy so the app works offline: it checks GitHub when you open the app and saves after each change.'),
        h('div', { class: 'row' },
          h('button', { class: 'btn small grow', onclick: async () => { try { const r = await pushNow({ force: true }); toast(r === 'pushed' ? 'Saved to GitHub' : r === 'conflict' ? 'GitHub has another version: choose which one to keep' : 'Already up to date'); } catch (e) { toast((e as Error).message, 4500); } void settingsScreen(); } }, 'Save now'),
          h('button', { class: 'btn small ghost grow', onclick: () => void getNewPacks(false) }, 'Get new questions'),
          h('button', { class: 'btn small ghost grow', onclick: async () => {
            const ok = await sheet('Load from GitHub?', h('p', { class: 'muted' }, 'Replaces this device’s data with the GitHub copy. You can undo it once.'), [{ label: 'Load', value: 'yes' }, { label: 'Cancel', value: 'no', kind: 'ghost' }]);
            if (ok !== 'yes') return;
            try { await pullAndRestore(); forgetPacks(); toast('Loaded from GitHub'); } catch (e) { toast((e as Error).message, 4500); }
            void settingsScreen();
          } }, 'Load from GitHub')),
        h('button', { class: 'btn small danger', onclick: async () => {
          const ok = await sheet('Turn off sync on this device?', h('p', { class: 'muted' }, 'The token is removed from this device. The copy on GitHub is kept.'), [{ label: 'Turn off', value: 'yes', kind: 'danger' }, { label: 'Cancel', value: 'no', kind: 'ghost' }]);
          if (ok === 'yes') { await disconnect(); toast('Sync turned off'); void settingsScreen(); }
        } }, 'Turn off sync'))
    : h('div', { class: 'stack' },
        h('p', { class: 'small muted' }, 'Saves your progress to a private GitHub repository, so a new phone can pick it up. The token stays on this device and is never in a backup file.'),
        repo, token,
        h('button', { class: 'btn small', onclick: async () => {
          try {
            const remote = await connect(repo.value, token.value);
            if (remote && (await confirmRestore(remote.data, 'GitHub'))) { await pullAndRestore(); forgetPacks(); toast('Connected and loaded'); }
            else { await pushNow({ force: true }); toast('Connected. First save done.'); }
            await getNewPacks(false);
          } catch (e) { toast((e as Error).message, 5000); }
          void settingsScreen();
        } }, 'Connect'),
        h('details', {}, h('summary', { class: 'small muted' }, 'How to get a token'),
          h('ol', { class: 'small' },
            h('li', {}, 'Use your private repository english-quest-save. The app writes data/english-quest.json and reads question packs from packs/.'),
            h('li', {}, 'GitHub › Settings › Developer settings › Fine-grained tokens › Generate new token.'),
            h('li', {}, 'Repository access: only that repository. Permissions › Contents: Read and write.'),
            h('li', {}, 'Copy the token (it starts with github_pat_) and paste it here.'))));

  /* Backup file */
  const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async () => {
    const f = fileInput.files?.[0]; fileInput.value = '';
    if (!f) return;
    try {
      const b = parseBackupText(await f.text());
      if (!(await confirmRestore(b, 'this file'))) return;
      await restoreBackup(b); forgetPacks(); toast('Backup restored'); void settingsScreen();
    } catch (e) { toast(e instanceof BackupError ? e.message : 'This file could not be read.', 4500); }
  } });

  /* Question packs */
  const packInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'aria-label': 'Question pack file', onchange: async () => {
    const f = packInput.files?.[0]; packInput.value = '';
    if (!f) return;
    try {
      const r = await importPack(await f.text());
      forgetPacks(); syncSoon();
      toast(`${r.title}: ${r.items} questions, ${r.wordsAdded} new words${r.replaced ? ' (updated, nothing duplicated)' : ''}${r.dropped.length ? `, ${r.dropped.length} skipped` : ''}`, 5000);
      void settingsScreen();
    } catch (e) { toast(e instanceof PackError ? e.message : 'This file could not be read.', 4500); }
  } });

  mount(h('main', { class: 'screen' },
    h('div', { class: 'row' }, h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => go('#/') }, '‹'), h('h1', {}, 'Settings')),
    h('section', { class: 'card stack' }, h('h2', {}, 'Appearance'), themeSeg),
    h('section', { class: 'card stack' }, h('h2', {}, 'GitHub sync'), syncBox),
    h('section', { class: 'card stack' }, h('h2', {}, 'Backup file'),
      h('p', { class: 'small muted' }, `Everything in one file: progress, words, settings, coins. Last file: ${when(lastBackup)}.`),
      h('button', { class: 'btn small', onclick: async () => { const r = await exportToFile(); if (r !== 'cancelled') toast('Backup saved'); void settingsScreen(); } }, 'Save a backup file'),
      h('button', { class: 'btn small ghost', onclick: () => fileInput.click() }, 'Restore from a file'), fileInput,
      undo ? h('button', { class: 'btn small ghost', onclick: async () => { if (await undoRestore()) { forgetPacks(); toast('Previous data is back'); } void settingsScreen(); } }, 'Undo the last restore') : null),
    h('section', { class: 'card stack' }, h('h2', {}, 'Question packs'),
      h('p', { class: 'small muted' }, 'Add a pack file from your Files. With GitHub sync on, packs in packs/ of your save repository arrive by themselves. Importing the same pack again updates it and never duplicates anything.'),
      ...packRows.map((r) => h('p', { class: 'small', 'data-pack': r.id }, h('b', {}, r.data!.title), ` · ${itemCount(r.data!)} questions · ${r.data!.words.length} words`)),
      h('button', { class: 'btn small', onclick: () => packInput.click() }, 'Import a pack file'), packInput),
    h('section', { class: 'card stack' }, h('h2', {}, 'Where your data lives'),
      h('p', { class: 'small' }, 'Your progress is stored in this browser on this device. It does not move to another device by itself.'),
      h('p', { class: 'small muted' }, 'To use a second device or a new phone: turn on GitHub sync, or save a backup file and restore it there. Clearing the browser’s website data deletes it, so keep sync or a recent backup.')),
    h('section', { class: 'card stack' }, h('h2', {}, 'Content generation'),
      h('p', { class: 'small muted' }, 'Create and import new material with Claude: word enrichment, writing tasks, grammar and vocabulary exercises, exercises from your mistakes.'),
      h('button', { class: 'btn small ghost', onclick: () => go('#/studio') }, '✦ Open content generation')),
    h('section', { class: 'card stack' }, h('h2', {}, 'Learning'),
      h('label', { class: 'set' }, h('span', {}, 'Sounds'), h('input', { type: 'checkbox', checked: st.sound, onchange: (e: Event) => void save({ sound: (e.target as HTMLInputElement).checked }) })),
      h('label', { class: 'set' }, h('span', {}, 'Writing every other day'), h('input', { type: 'checkbox', checked: st.writing === 'alternate', onchange: (e: Event) => void save({ writing: (e.target as HTMLInputElement).checked ? 'alternate' : 'off' }) })),
      h('label', { class: 'set' }, h('span', {}, 'Speech speed'), h('input', { type: 'range', min: 0.8, max: 1.1, step: 0.05, value: st.speechRate, onchange: (e: Event) => { void save({ speechRate: Number((e.target as HTMLInputElement).value) }).then(() => speak('This is the listening speed.')); } }))),
    h('p', { class: 'small muted', style: 'text-align:center' }, `English Quest ${__APP_VERSION__}`)));
}
