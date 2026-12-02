import { afterEach, expect, it, vi } from 'vitest';
import { generate, retrieveTask } from './client.js';

const input = { prompt: 'Explain how maps work in 20 seconds.', confirmed: true };
const taskId = 'original-maestro-video';
const key = 'fixture-key';
const task = { id: taskId, trace_id: 'trace-fixture' };
const videoUrl = 'https://example.com/narration.mp4';
const completed = { success: true, data: { variants: [{ kind: 'video', output_url: videoUrl }] } };
afterEach(() => vi.unstubAllGlobals());

it.each([200, 201])(
  'submits one narrated video with documented defaults for HTTP %s',
  async (status) => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { success: true, task_id: taskId },
          { status, headers: { 'x-trace-id': 'trace-fixture' } }
        )
      );
    vi.stubGlobal('fetch', fetch);
    await expect(generate(input, key)).resolves.toEqual({ taskId, traceId: 'trace-fixture' });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = fetch.mock.calls[0]!;
    expect(url).toBe('https://api.acedata.cloud/maestro/videos');
    expect(options.method).toBe('POST');
    expect(options.redirect).toBe('error');
    expect(options.headers.Authorization).toBe('Bearer fixture-key');
    expect(JSON.parse(options.body)).toEqual({
      action: 'generate',
      scenario: 'narrated',
      prompt: input.prompt,
      duration: 30,
      aspect: '9:16',
      langs: ['zh-cn']
    });
  }
);

it('uses the requested duration, aspect and one language', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ success: true, task_id: taskId }));
  vi.stubGlobal('fetch', fetch);
  await generate({ ...input, duration: 20, aspect: '16:9', language: 'en' }, key);
  expect(JSON.parse(fetch.mock.calls[0]![1].body)).toMatchObject({
    duration: 20,
    aspect: '16:9',
    langs: ['en']
  });
});

it('requires explicit confirmation and a raw application key', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(generate({ ...input, confirmed: false }, key)).rejects.toThrow('Confirm');
  await expect(generate(input, 'Bearer fixture-key')).rejects.toThrow('without the Bearer prefix');
  expect(fetch).not.toHaveBeenCalled();
});

it.each([
  { duration: 4 },
  { duration: 301 },
  { duration: 20.5 },
  { aspect: '2:1' },
  { language: ['en', 'zh-cn'] },
  { video_model: 'unsupported' },
  { action: 'extend' },
  { prompt: ' ' }
])('validates parameters on direct dispatch for %j', async (override) => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(generate({ ...input, ...override } as typeof input, key)).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});

it('preserves uncertainty on an ambiguous submission failure without retrying', async () => {
  const fetch = vi.fn().mockRejectedValue(new DOMException('Timed out', 'TimeoutError'));
  vi.stubGlobal('fetch', fetch);
  await expect(generate(input, key)).rejects.toThrow('Check the original application request');
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('does not re-submit a response with missing task identity', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ success: true }));
  vi.stubGlobal('fetch', fetch);
  await expect(generate(input, key)).rejects.toThrow('usable original task ID');
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('recovers the same task from producing to succeeded and suppresses preview URLs', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        ...task,
        status: 'producing',
        progress: { percent: 40 },
        response: completed
      })
    )
    .mockResolvedValueOnce(
      Response.json({
        ...task,
        status: 'succeeded',
        progress: { percent: 100 },
        response: JSON.stringify(completed)
      })
    );
  vi.stubGlobal('fetch', fetch);
  await expect(retrieveTask({ taskId }, key)).resolves.toEqual({
    taskId,
    status: 'producing',
    progressPercent: 40,
    videoUrl: null,
    traceId: 'trace-fixture'
  });
  await expect(retrieveTask({ taskId }, key)).resolves.toEqual({
    taskId,
    status: 'succeeded',
    progressPercent: 100,
    videoUrl,
    traceId: 'trace-fixture'
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [url, options] of fetch.mock.calls) {
    expect(url).toBe('https://api.acedata.cloud/maestro/tasks');
    expect(JSON.parse(options.body)).toEqual({ action: 'retrieve', id: taskId });
  }
});

it('reports a terminal failure without exposing media or raw request diagnostics', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json({
          ...task,
          status: 'failed',
          request: { prompt: 'private prompt' },
          response: completed
        })
      )
  );
  const result = await retrieveTask({ taskId }, key);
  expect(result).toEqual({
    taskId,
    status: 'failed',
    progressPercent: null,
    videoUrl: null,
    traceId: 'trace-fixture'
  });
});

it('rejects unknown task identity and incomplete terminal media', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ...task, id: 'foreign-task', status: 'succeeded', response: completed })
    )
    .mockResolvedValueOnce(
      Response.json({
        ...task,
        status: 'succeeded',
        response: {
          data: { variants: [{ kind: 'video', output_url: 'http://example.com/insecure.mp4' }] }
        }
      })
    );
  vi.stubGlobal('fetch', fetch);
  await expect(retrieveTask({ taskId }, key)).rejects.toThrow('requested original task ID');
  await expect(retrieveTask({ taskId }, key)).rejects.toThrow('no playable HTTPS video');
  expect(fetch).toHaveBeenCalledTimes(2);
});
