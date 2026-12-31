import type { PluginAPI as HostApi } from '@super-productivity/plugin-api';

import { advise } from './advisor';

declare const PluginAPI: HostApi & {
  kairosLocalAdvice?: (input: { system: string; prompt: string }) => Promise<string>;
};

const form = document.querySelector('form')!;
const days = document.querySelector<HTMLSelectElement>('#days')!;
const save = document.querySelector<HTMLButtonElement>('form button')!;
const status = document.querySelector<HTMLElement>('#status')!;

async function loadSettings(): Promise<void> {
  try {
    const raw = await PluginAPI.loadSyncedData();
    if (raw !== null) {
      const settings = JSON.parse(raw);
      if (settings.version !== 1 || !Number.isInteger(settings.days) ||
          settings.days < 2 || settings.days > 7) {
        throw new Error('Unsupported settings');
      }
      days.value = String(settings.days);
    }
    days.disabled = false;
    status.textContent = '';
  } catch {
    status.textContent = 'Could not load settings. Reopen Kairos to try again.';
  }
}

days.addEventListener('change', () => {
  save.disabled = false;
  status.textContent = '';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (save.disabled || days.disabled) return;
  save.disabled = days.disabled = true;
  try {
    await PluginAPI.persistDataSynced(JSON.stringify({ version: 1, days: Number(days.value) }));
    status.textContent = 'Planning window saved.';
  } catch {
    save.disabled = false;
    status.textContent = 'Could not save settings. Try again.';
  } finally {
    days.disabled = false;
  }
});

const check = document.querySelector<HTMLButtonElement>('#check-ai')!;
const feedback = document.querySelector<HTMLElement>('#ai-status')!;
check.hidden = typeof PluginAPI.kairosLocalAdvice !== 'function';
check.addEventListener('click', async () => {
  check.disabled = true;
  feedback.textContent = 'Checking local AI with a sample plan…';
  try {
    const result = await advise({
      horizon: { start: 0, end: 172800000 },
      blocks: [], blackout: [], context: [],
      unscheduled: ['sample'],
      diagnostics: [{ taskId: 'sample', code: 'OVER_CAPACITY' }],
    }, {
      model: { provider: 'metis', complete: input => PluginAPI.kairosLocalAdvice!(input) },
    });
    feedback.textContent = result.source === 'local-model'
      ? 'Local AI is ready.'
      : 'Offline advice is available. Check Local AI for Kairos under Metis Settings → General.';
  } finally {
    check.disabled = false;
  }
});

void loadSettings();
