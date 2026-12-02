import type { InputSchemaMetaType } from '@fastgpt-plugin/sdk-factory';
import z from 'zod';

const endpoint = 'https://api.acedata.cloud/maestro';
export const states = [
  'pending',
  'planning',
  'producing',
  'estimated',
  'expired',
  'succeeded',
  'failed'
] as const;

export const generateInput = z.strictObject({
  prompt: z
    .string()
    .trim()
    .min(1)
    .max(8000)
    .meta({ title: 'Video brief', isToolParam: true } satisfies InputSchemaMetaType),
  duration: z
    .number()
    .int()
    .min(5)
    .max(300)
    .default(30)
    .meta({ title: 'Target duration in seconds' } satisfies InputSchemaMetaType),
  aspect: z
    .enum(['9:16', '16:9', '1:1'])
    .default('9:16')
    .meta({ title: 'Aspect ratio' } satisfies InputSchemaMetaType),
  language: z
    .enum(['zh-cn', 'en'])
    .default('zh-cn')
    .meta({
      title: 'Output language',
      description: 'Chinese or English.'
    } satisfies InputSchemaMetaType),
  confirmed: z
    .boolean()
    .default(false)
    .meta({
      title: 'Confirm billable generation',
      description: 'Confirm before submitting one new video task.'
    } satisfies InputSchemaMetaType)
});
export const retrieveInput = z.strictObject({
  taskId: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .meta({ title: 'Original Maestro task ID', isToolParam: true } satisfies InputSchemaMetaType)
});

function record(value: unknown) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function resultRecord(value: unknown) {
  if (typeof value !== 'string') return record(value);
  try {
    return record(JSON.parse(value));
  } catch {
    return undefined;
  }
}

function hasVideoUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password;
}

async function post(path: 'videos' | 'tasks', body: Record<string, unknown>, apiKey: string) {
  const key = apiKey.trim();
  if (!key || /^Bearer\s/i.test(key))
    throw new Error('Enter the application API key without the Bearer prefix.');
  const submit = path === 'videos';
  const unknownOutcome =
    'Could not confirm the Maestro submission. Check the original application request before trying again.';
  let response: Response;
  try {
    response = await fetch(`${endpoint}/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(30_000)
    });
  } catch {
    throw new Error(submit ? unknownOutcome : 'Could not retrieve the original Maestro task.');
  }
  if (!response.ok) {
    if (submit && response.status >= 500)
      throw new Error(`Ace Data Cloud HTTP ${response.status}. ${unknownOutcome}`);
    throw new Error(`Ace Data Cloud HTTP ${response.status} for Maestro ${path}.`);
  }
  try {
    return {
      body: record(await response.json()),
      traceId: response.headers.get('x-trace-id') ?? ''
    };
  } catch {
    throw new Error(submit ? unknownOutcome : 'Maestro returned a malformed task response.');
  }
}

export async function generate(input: z.input<typeof generateInput>, apiKey: string) {
  // The host can invoke the handler directly, so validate before the only submission.
  const { prompt, duration, aspect, language, confirmed } = generateInput.parse(input);
  if (!confirmed)
    throw new Error('Confirm the billable generation before submitting a Maestro task.');
  const { body, traceId } = await post(
    'videos',
    {
      action: 'generate',
      scenario: 'narrated',
      prompt,
      duration,
      aspect,
      langs: [language]
    },
    apiKey
  );
  const taskId = body?.task_id;
  if (
    body?.success !== true ||
    typeof taskId !== 'string' ||
    !taskId ||
    taskId.trim() !== taskId ||
    taskId.length > 128
  ) {
    throw new Error(
      'Maestro did not return a usable original task ID. Check the original application request before trying again.'
    );
  }
  return { taskId, traceId: typeof body.trace_id === 'string' ? body.trace_id : traceId };
}

export async function retrieveTask(input: z.input<typeof retrieveInput>, apiKey: string) {
  const { taskId } = retrieveInput.parse(input);
  const result = await post('tasks', { action: 'retrieve', id: taskId }, apiKey);
  if (!result.body || result.body.id !== taskId)
    throw new Error('Maestro did not return the requested original task ID.');
  const body = result.body;
  const response = resultRecord(body.response);
  if (response?.task_id != null && response.task_id !== taskId)
    throw new Error('Maestro returned a different task ID.');
  const status = states.find((value) => value === body.status);
  if (!status) throw new Error('Maestro returned an unknown task state. Check the original task.');
  const progress = record(body.progress)?.percent;
  const output = {
    taskId,
    status,
    progressPercent:
      typeof progress === 'number' && progress >= 0 && progress <= 100 ? progress : null,
    videoUrl: null as string | null,
    traceId: typeof body.trace_id === 'string' ? body.trace_id : result.traceId
  };
  if (status !== 'succeeded') return output;
  if (response?.success === false || response?.error || body.error)
    return { ...output, status: 'failed' as const };
  const variants = record(response?.data)?.variants;
  const video = Array.isArray(variants)
    ? variants.map(record).find((item) => item?.kind === 'video' && hasVideoUrl(item.output_url))
    : undefined;
  if (!hasVideoUrl(video?.output_url))
    throw new Error('The completed Maestro task has no playable HTTPS video.');
  return { ...output, videoUrl: video.output_url };
}
