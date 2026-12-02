# Ace Data Cloud Maestro FastGPT 插件

![Maestro](logo.png)

在 FastGPT 工作流中将简报生成解说视频。配置 Maestro 应用密钥，选择中文或英文、画幅及 5–300 秒时长，然后确认计费。提交节点调用一次生成接口并输出原任务 ID。 [公开接口](https://docs.acedata.cloud/openapi/maestro.json) · [应用管理](https://platform.acedata.cloud/console/applications)

保存任务 ID，用同一应用密钥在 **查询 Maestro 原任务** 节点查看进度。原任务完成后，下游节点可以读取 HTTPS 视频链接。提交超时后先在应用历史核对原请求，再决定是否再次提交。

[隐私说明](PRIVACY.md) · [Apache 2.0 许可证](LICENSE)
