import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { unzipSync, strFromU8 } from 'fflate';

const archive = readFileSync('plugin.zip');
const files = unzipSync(archive);
const text = name => strFromU8(files[name]);

test('archive contains a self-contained iframe and the expected manifest', () => {
  assert.deepEqual(Object.keys(files).sort(), ['icon.svg', 'index.html', 'manifest.json', 'plugin.js']);
  const manifest = JSON.parse(text('manifest.json'));
  assert.equal(manifest.id, 'kairos');
  assert.equal(manifest.iFrame, true);
  assert.ok(manifest.permissions.includes('kairosLocalAdvice'));
  for (const name of ['getTasks', 'getAllProjects', 'getAllTags', 'getArchivedTasks']) {
    assert.ok(manifest.permissions.includes(name));
  }
  assert.ok(!manifest.permissions.includes('updateTask'));
  assert.deepEqual(manifest.dataSharing, [{
    recipient: 'Metis local AI on this device', data: [], optionalData: ['taskSchedule', 'taskTitles'],
  }]);
  assert.equal(manifest.allowedHosts, undefined);
  assert.ok(!manifest.permissions.includes('http'));
  assert.doesNotMatch(text('index.html'), /<(script|link)\b[^>]*\b(src|href)\s*=/i);
  assert.match(text('index.html'), /<script\b/);
  const digest = createHash('sha256').update(archive).digest('hex');
  assert.equal(readFileSync('plugin.zip.sha256', 'utf8').trim(), digest + '  plugin.zip');
});

test('the host button opens the Kairos view', () => {
  let button;
  let opened = false;
  runInNewContext(text('plugin.js'), {
    PluginAPI: {
      registerHeaderButton(config) { button = config; },
      showIndexHtmlAsView() { opened = true; },
    },
  });
  assert.equal(button.label, 'Kairos');
  button.onClick();
  assert.equal(opened, true);
});
