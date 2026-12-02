# Ace Data Cloud Maestro for FastGPT

![Maestro](logo.png)

Turn a text brief into a narrated video in a FastGPT workflow. Submit once, retain the original task ID, and use the separate retrieval tool to check progress and pass the completed video to downstream steps. [Public API](https://docs.acedata.cloud/openapi/maestro.json)

## Quick start

1. Install the plugin and configure an Ace Data Cloud application key with Maestro access. [Applications](https://platform.acedata.cloud/console/applications)
2. Add **Submit narrated video**. Enter a text brief, choose Chinese or English, select the aspect ratio and a duration between 5 and 300 seconds, then confirm the billable generation. The tool submits one request and returns `taskId`.
3. Save `taskId` and use **Retrieve Maestro task** with the same application key. A pending task can be checked again by the same ID. A succeeded task returns a playable HTTPS video URL. Check application history after a submission timeout before sending another create request.

This release focuses on original narrated videos from a text brief and their existing-task lookup. Each submission uses the default Maestro service configuration and the language and size selected in your workflow. [Privacy](PRIVACY.md)

## Development

Use Node.js 22+ and pnpm 10. Run `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm run type-check`, `pnpm run build`, `pnpm run check`, and `pnpm run pack`. The tests use fixtures. [Apache 2.0 license](LICENSE) · [Maestro product artwork](https://cdn.acedata.cloud/uploads/c05acf25-8990-4004-9a29-6fa6865ed66f)
