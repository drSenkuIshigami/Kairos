import { describe, expect, it, vi } from 'vitest';
import { advise, retrieve, type LocalModel } from '../src/advisor';
import evidence from '../src/advisor/evidence.json';
import { schedule, type PlanningTask } from '../src/scheduler';

const task = (id: string, minutes: number): PlanningTask => ({
  id, projectId: 'private-project', title: 'Private title', notes: 'Private notes',
  tagIds: ['private-tag'], subTaskIds: [], created: 0, isDone: false,
  timeSpent: 0, timeEstimate: minutes * 60_000,
});
const plan = schedule({
  startDay: '2027-01-11', days: 2, timeZone: 'UTC',
  tasks: [task('private-a', 60), task('private-b', 0), task('private-c', 900)],
});
const reply = (value: unknown) => Response.json({
  choices: [{ message: { content: JSON.stringify(value) } }],
});
const model: LocalModel = { provider: 'openai', model: 'test' };

describe('local evidence', () => {
  it('has 20 distinct sources with a takeaway, caveat and trigger', () => {
    expect(evidence).toHaveLength(20);
    expect(new Set(evidence.map(card => card.id)).size).toBe(20);
    for (const card of evidence) {
      expect(card.url).toMatch(/^https:\/\//);
      expect(card.takeaway).toBeTruthy();
      expect(card.caveat).toBeTruthy();
      expect(card.triggers.length).toBeGreaterThan(0);
    }
  });

  it('ranks matching cards without changing the plan or using the network', async () => {
    const original = structuredClone(plan);
    expect(retrieve(plan).map(card => card.id)).toEqual([1, 2, 3]);
    const result = await advise(plan);
    expect(result.source).toBe('offline');
    expect(result.summary).toContain('Unscheduled tasks: 2');
    expect(result.summary).toContain('uninterrupted slot');
    expect(result.suggestions).toEqual([]);
    expect(plan).toEqual(original);
  });

  it('skips inference on a plan with no issues', async () => {
    const request = vi.fn();
    const result = await advise({ ...plan, diagnostics: [], unscheduled: [] },
      { model: { ...model, request } });
    expect(request).not.toHaveBeenCalled();
    expect(result.citations).toEqual([]);
  });
});

describe('local model', () => {
  it('uses the Metis capability without a direct network request', async () => {
    const complete = vi.fn(async () => '{"focus":1}');
    const result = await advise(plan, { model: { provider: 'metis', complete } });
    expect(result.source).toBe('local-model');
    expect(complete).toHaveBeenCalledOnce();
    expect(JSON.stringify(complete.mock.calls)).not.toContain('private-');
    const blocked = await advise(plan, { model: {
      provider: 'metis', complete: async () => { throw new Error('Disabled'); },
    } });
    expect(blocked).toEqual(await advise(plan));
  });

  it('sends only compact diagnostics and verified evidence to the loopback endpoint', async () => {
    const request = vi.fn(async (_url: string, _init: RequestInit) =>
      reply({ focus: 3, summary: 'Unsupported model claim' }));
    const result = await advise(plan, { model: { ...model, request } });
    const [url, init] = request.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:1234/v1/chat/completions');
    expect(init.redirect).toBe('error');
    expect(init.credentials).toBe('omit');
    const body = String(init.body);
    expect(body).not.toMatch(/private-|Private title|Private notes/);
    expect(Object.keys(JSON.parse(JSON.parse(body).messages[1].content))).toEqual(['plan', 'evidence']);
    expect(JSON.parse(body).messages[1].content).not.toContain('https://');
    expect(result.source).toBe('local-model');
    expect(result.citations.map(c => c.id)).toEqual([3]);
    expect(result.summary).toContain(result.citations[0].caveat);
    expect(result.summary).not.toContain('Unsupported model claim');
  });

  it('supports Ollama and maps opt-in estimates only to missing durations', async () => {
    const request = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ message: { content: '{"focus":1,"estimates":[25]}' } }));
    const result = await advise(plan, {
      model: { ...model, provider: 'ollama', request },
      estimateTitles: new Map([['private-a', 'hidden'], ['private-b', 'Agenda'], ['private-c', 'hidden']]),
    });
    const [url, init] = request.mock.calls[0];
    expect(url).toBe('http://127.0.0.1:11434/api/chat');
    expect(JSON.parse(String(init.body)).think).toBe(false);
    expect(String(init.body)).toContain('Agenda');
    expect(String(init.body)).not.toMatch(/private-|hidden/);
    expect(result.suggestions).toEqual([{ taskId: 'private-b', minutes: 25 }]);
  });

  it.each([
    { focus: 99 }, { focus: 1, estimates: [0] }, { focus: 1, estimates: [481] },
    { focus: 1, estimates: [10, 20] }, { focus: 1, estimates: ['20'] },
  ])('rejects unsupported citations or durations %j', async data => {
    const result = await advise(plan, {
      model: { ...model, request: async () => reply(data) },
      estimateTitles: new Map([['private-b', 'Agenda']]),
    });
    expect(result).toEqual(await advise(plan));
  });

  it('falls back for malformed output, unavailable servers and blocked host access', async () => {
    const fallback = await advise(plan);
    for (const request of [
      async () => new Response('', { status: 503 }),
      async () => Response.json({ choices: [{ message: { content: 'invalid' } }] }),
      async () => { throw new Error('Network blocked'); },
    ]) expect(await advise(plan, { model: { ...model, request } })).toEqual(fallback);
  });

  it('rejects an invalid port before making a request', async () => {
    const request = vi.fn();
    const result = await advise(plan, { model: { ...model, port: 65536, request } });
    expect(request).not.toHaveBeenCalled();
    expect(result.source).toBe('offline');
  });

  it('limits the number and length of opt-in titles', async () => {
    const request = vi.fn(async (_url: string, _init: RequestInit) => reply({ focus: 1 }));
    const many = schedule({ startDay: '2027-01-11', timeZone: 'UTC',
      tasks: ['a', 'b', 'c', 'd'].map(id => task(id, 0)) });
    const titles = new Map(many.unscheduled.map(id => [id, '📝'.repeat(200)]));
    const result = await advise(many, { model: { ...model, request }, estimateTitles: titles });
    expect(result.source).toBe('local-model');
    const body = JSON.parse(String(request.mock.calls[0][1].body));
    expect(JSON.parse(body.messages[1].content).titles).toEqual(Array(3).fill('📝'.repeat(40)));
    expect(new TextEncoder().encode(JSON.stringify(body.messages)).length).toBeLessThan(4000);
  });
});
