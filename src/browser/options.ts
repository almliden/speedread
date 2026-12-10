/** The options page: one input per setting, saved to chrome.storage.sync on change. */
import { MAX_WPM, MIN_WPM } from '../core/settings';
import { clearAllPositions } from './positions';
import { defaultReadBackground, defaultReadColor, loadStoredValues, mergeSettings, saveValues, SETTINGS_KEY } from './settings';

type Field =
  | { key: string; label: string; hint?: string; type: 'number'; min?: number; max?: number; step?: number }
  | { key: string; label: string; hint?: string; type: 'checkbox' | 'text' | 'list' }
  | { key: string; label: string; hint?: string; type: 'select'; options: [string, string][] };

const groups: { title: string; fields: Field[] }[] = [
  {
    title: 'Speed',
    fields: [
      { key: 'wpm', label: 'Words per minute', type: 'number', min: MIN_WPM, max: MAX_WPM, step: 5, hint: 'Updated when you change speed while reading.' },
      { key: 'wpmStep', label: 'Speed step', type: 'number', min: 5, step: 5, hint: 'How much ↑ / ↓ change the speed.' },
      { key: 'wordsPerFlash', label: 'Words shown at once', type: 'number', min: 1, max: 5, hint: 'Groups never run past punctuation; words per minute stays accurate.' },
      { key: 'rampUpWords', label: 'Ramp-up words', type: 'number', min: 0, hint: 'Words over which speed ramps up after starting or resuming. 0 = off.' },
      { key: 'rampUpStartFactor', label: 'Ramp-up start speed', type: 'number', min: 0.1, max: 1, step: 0.05, hint: 'Fraction of full speed at the start of a ramp-up.' },
      { key: 'rewindWords', label: 'Rewind on resume', type: 'number', min: 0, hint: 'Words to step back when resuming (never into the previous paragraph). 0 = off.' },
    ],
  },
  {
    title: 'Pauses',
    fields: [
      { key: 'paragraphPause', label: 'Paragraph end', type: 'number', min: 1, step: 0.1, hint: 'How much longer the last word of a paragraph is shown.' },
      { key: 'headingPause', label: 'Heading end', type: 'number', min: 1, step: 0.1 },
      { key: 'listItemPause', label: 'List item end', type: 'number', min: 1, step: 0.1 },
      { key: 'sentencePause', label: 'Sentence end (. ! ?)', type: 'number', min: 1, step: 0.1 },
      { key: 'clausePause', label: 'Clause end (, ; : —)', type: 'number', min: 1, step: 0.1 },
      { key: 'wordLengthFactor', label: 'Long word extra time', type: 'number', min: 0, max: 0.5, step: 0.01, hint: 'Added per letter beyond 6 (at most twice as long). 0 = off.' },
      { key: 'maxWordLength', label: 'Split words longer than', type: 'number', min: 6, hint: 'Characters; very long words are split into parts.' },
    ],
  },
  {
    title: 'What is read',
    fields: [
      { key: 'read.tables', label: 'Tables', type: 'checkbox' },
      { key: 'read.inlineCode', label: 'Inline code', type: 'checkbox' },
      { key: 'read.codeBlocks', label: 'Code blocks', type: 'checkbox' },
      { key: 'read.imageAltText', label: 'Image alt text', type: 'checkbox' },
      { key: 'abbreviations', label: 'Extra abbreviations', type: 'list', hint: 'Comma-separated, e.g. "approx., ff." Common English and Swedish ones are built in.' },
    ],
  },
  {
    title: 'Look',
    fields: [
      { key: 'theme', label: 'Theme', type: 'select', options: [['auto', 'Follow the system'], ['light', 'Light'], ['dark', 'Dark']] },
      { key: 'fontSize', label: 'Font size (px)', type: 'number', min: 16, max: 160 },
      { key: 'fontFamily', label: 'Font', type: 'text', hint: 'Any CSS font, e.g. "Georgia". Empty = system font.' },
      { key: 'focusColor', label: 'Focus letter colour', type: 'text', hint: 'CSS colour, e.g. "#e05252". Empty = red.' },
      { key: 'showSection', label: 'Show section heading', type: 'checkbox' },
    ],
  },
  {
    title: 'Read text on the page',
    fields: [
      { key: 'highlightRead', label: 'Mark read text', type: 'checkbox', hint: 'Read text gets a background; the current word a stronger one.' },
      { key: 'readBackground', label: 'Background', type: 'text', hint: `CSS colour. Empty = light blue (${defaultReadBackground}).` },
      { key: 'readColor', label: 'Text colour', type: 'text', hint: `CSS colour. Empty = dark blue (${defaultReadColor}). Keep it in strong contrast with the background.` },
      { key: 'followScroll', label: 'Scroll along', type: 'checkbox', hint: 'Scroll the page so the word being read stays visible.' },
    ],
  },
];

/** The current value of a setting (stored or default), as a flat key. */
function valueOf(key: string, values: Record<string, unknown>): unknown {
  const merged = mergeSettings(values);
  const flat: Record<string, unknown> = {
    ...merged.display,
    ...merged.reading,
    ...Object.fromEntries(Object.entries(merged.reading.read).map(([k, v]) => [`read.${k}`, v])),
  };
  return flat[key];
}

const form = document.getElementById('form')!;
const status = document.getElementById('status')!;
let statusTimer: ReturnType<typeof setTimeout> | undefined;

function showStatus(text: string): void {
  status.textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (status.textContent = ''), 1500);
}

function build(values: Record<string, unknown>): void {
  form.replaceChildren();
  for (const group of groups) {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = group.title;
    fieldset.appendChild(legend);
    for (const field of group.fields) fieldset.appendChild(row(field, valueOf(field.key, values)));
    form.appendChild(fieldset);
  }
}

function row(field: Field, value: unknown): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'field';
  const id = `f-${field.key}`;
  const label = document.createElement('label');
  label.htmlFor = id;
  label.textContent = field.label;
  wrapper.appendChild(label);

  let input: HTMLInputElement | HTMLSelectElement;
  if (field.type === 'select') {
    input = document.createElement('select');
    for (const [optionValue, text] of field.options) input.add(new Option(text, optionValue));
    input.value = String(value);
  } else {
    input = document.createElement('input');
    if (field.type === 'checkbox') {
      input.type = 'checkbox';
      input.checked = Boolean(value);
    } else if (field.type === 'number') {
      input.type = 'number';
      if (field.min !== undefined) input.min = String(field.min);
      if (field.max !== undefined) input.max = String(field.max);
      input.step = String(field.step ?? 1);
      input.value = String(value);
    } else {
      input.type = 'text';
      input.value = field.type === 'list' ? (value as string[]).join(', ') : String(value ?? '');
    }
  }
  input.id = id;
  input.addEventListener('change', () => void save(field, input));
  wrapper.appendChild(input);

  if (field.hint) {
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = field.hint;
    wrapper.appendChild(hint);
  }
  return wrapper;
}

async function save(field: Field, input: HTMLInputElement | HTMLSelectElement): Promise<void> {
  let value: unknown;
  if (field.type === 'checkbox') value = (input as HTMLInputElement).checked;
  else if (field.type === 'number') {
    value = Number(input.value);
    if (input.value === '' || !Number.isFinite(value)) return;
  } else if (field.type === 'list') {
    value = input.value.split(',').map((s) => s.trim()).filter(Boolean);
  } else value = input.value.trim();
  await saveValues({ [field.key]: value });
  showStatus('Saved');
}

document.getElementById('reset')!.addEventListener('click', async () => {
  await chrome.storage.sync.remove(SETTINGS_KEY);
  build({});
  showStatus('Defaults restored');
});

document.getElementById('forget')!.addEventListener('click', async () => {
  await clearAllPositions();
  showStatus('Reading positions forgotten');
});

// Reflect changes made elsewhere (e.g. speed changed while reading), unless the user is typing here.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes[SETTINGS_KEY] && !form.contains(document.activeElement)) {
    build((changes[SETTINGS_KEY].newValue as Record<string, unknown> | undefined) ?? {});
  }
});

void loadStoredValues().then(build);
