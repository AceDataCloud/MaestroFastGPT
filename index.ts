import {
  createToolHandler,
  defineToolSet,
  type OutputSchemaMetaType,
  type SecretSchemaMetaType
} from '@fastgpt-plugin/sdk-factory';
import z from 'zod';
import { generate, generateInput, retrieveTask, retrieveInput, states } from './src/client.ts';

const secretSchema = z.object({
  apiKey: z
    .string()
    .min(1)
    .meta({
      title: 'Ace Data Cloud API key',
      description: 'Application key without Bearer.',
      isSecret: true
    } satisfies SecretSchemaMetaType)
});
const taskId = z
  .string()
  .meta({ title: 'Original Maestro task ID' } satisfies OutputSchemaMetaType);
const traceId = z.string().meta({ title: 'Trace ID' } satisfies OutputSchemaMetaType);
const submit = createToolHandler({
  secretSchema,
  inputSchema: generateInput,
  outputSchema: z.object({ taskId, traceId }),
  handler: async (input, ctx) => generate(input, ctx.secrets?.apiKey ?? '')
});
const retrieve = createToolHandler({
  secretSchema,
  inputSchema: retrieveInput,
  outputSchema: z.object({
    taskId,
    traceId,
    status: z.enum(states).meta({ title: 'Task status' } satisfies OutputSchemaMetaType),
    progressPercent: z
      .number()
      .nullable()
      .meta({ title: 'Reported progress percent' } satisfies OutputSchemaMetaType),
    videoUrl: z
      .string()
      .nullable()
      .meta({
        title: 'Playable video URL',
        description: 'Available when the original task succeeds.'
      } satisfies OutputSchemaMetaType)
  }),
  handler: async (input, ctx) => retrieveTask(input, ctx.secrets?.apiKey ?? '')
});

export default defineToolSet({
  manifest: {
    pluginId: 'acedataMaestro',
    version: '0.1.0',
    name: { en: 'Ace Data Cloud Maestro', 'zh-CN': 'Ace Data Cloud Maestro' },
    description: {
      en: 'Submit a narrated video brief and retrieve the original Maestro task.',
      'zh-CN': '将简报提交为解说视频，并查询原 Maestro 任务。'
    },
    versionDescription: { en: 'Initial FastGPT release', 'zh-CN': '首个 FastGPT 版本' },
    author: 'Ace Data Cloud',
    repoUrl: 'https://github.com/AceDataCloud/MaestroFastGPT',
    tutorialUrl: 'https://github.com/AceDataCloud/MaestroFastGPT#quick-start',
    tags: ['multimodal'],
    permission: []
  },
  secretSchema,
  children: [
    {
      id: 'generate',
      name: { en: 'Submit narrated video', 'zh-CN': '提交解说视频' },
      description: {
        en: 'Submit one confirmed video brief and return the original task ID.',
        'zh-CN': '确认后提交一次视频简报，返回原任务 ID。'
      },
      toolDescription:
        'Submit once after confirmation. Save the returned task ID and use Retrieve task for progress and the video.',
      handler: submit
    },
    {
      id: 'retrieveTask',
      name: { en: 'Retrieve Maestro task', 'zh-CN': '查询 Maestro 原任务' },
      description: {
        en: 'Check the original task and read the video when it succeeds.',
        'zh-CN': '按原任务 ID 查询进度，成功后读取视频链接。'
      },
      toolDescription:
        'Read an existing Maestro task by its original ID, including pending status and terminal video.',
      handler: retrieve
    }
  ]
});
