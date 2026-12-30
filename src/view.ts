import type { PluginAPI as HostApi } from '@super-productivity/plugin-api';

declare const PluginAPI: HostApi;

const form = document.querySelector('form')!;
const days = document.querySelector<HTMLSelectElement>('#days')!;
const save = document.querySelector('button')!;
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

void loadSettings();
