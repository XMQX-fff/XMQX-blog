---
description: MCP 协议学习笔记：以 2025-11-25 版为基准并覆盖 2026-07-28 无状态化改版，从协议动机、核心角色、JSON-RPC 报文、三大能力模型，到 stdio 与 Streamable HTTP 传输、SDK 上手、LangGraph 与 AgentScope 接入、安全与生产落地、排错与生态选型，共二十一篇。
---

# Model Context Protocol（MCP）从入门到落地｜打通 Agent 与外部世界

> MCP 是 Anthropic 于 2024 年 11 月开源的「AI 应用连接外部系统」开放标准。
> 2025 年 12 月，Anthropic 将 MCP 捐给 [Linux Foundation 旗下的
> Agentic AI Foundation（AAIF）](https://www.anthropic.com/news/donating-the-model-context-protocol-and-establishing-of-the-agentic-ai-foundation)，
> 与 goose、AGENTS.md 一起成为创始项目；
> 2026 年 8 月，A2A 也加入 AAIF，两套协议自此在同一治理框架下协同演进。

本栏目以 **MCP 规范 2025-11-25 版**为主线讲透协议本体，同步覆盖
**2026-07-28 最新版的无状态化改版**，串起「为什么需要 → 协议长什么样 →
报文怎么读 → 怎么跑起来 → 怎么接进 Agent → 怎么上生产」的完整链路。

## 一句话定位

> MCP 是一套**开放协议**，规定了「一个 AI 应用如何把外部的数据源、工具和
> 提示词模板，以统一的方式接进模型」。

官方文档用的类比是 **USB-C 口**：充电、传数据、投屏都走同一个物理接口，
外设厂商只需对准一份规范；AI 应用与外部系统之间，MCP 承担的就是这个
「统一接口」的角色。

它解决的是**智能体与工具之间**的连接问题，与[横向连通智能体的 A2A](/a2a/)
是互补关系：MCP 让一个智能体变深，A2A 让智能体之间连成网。

## 栏目内容

| 文章 | 主题 | 适合什么时候读 |
| --- | --- | --- |
| [开篇前言：MCP 是什么](/mcp/preface) | 痛点、协议定位、与 A2A / JSON-RPC 的关系、读者地图 | 第一次系统了解 MCP |
| [1.1 什么是 MCP](/mcp/what-is-mcp) | 核心定位、设计目标、规范的四条设计原则 | 想先建立整体认知 |
| [1.2 核心角色：Host / Client / Server](/mcp/roles) | 三个角色的职责、连接关系、本地与远程部署 | 要分清自己要写哪一层 |
| [1.3 MCP 与 A2A：区别与配合](/mcp/vs-a2a) | 纵向与横向、协议分层、同一 Agent 里的共存 | 读过 A2A 栏目，想划清两套协议边界 |
| [1.4 底层协议：JSON-RPC 2.0](/mcp/json-rpc) | 三种报文结构、ID 规则、与 HTTP 的关系 | 要读懂每一条原始报文 |
| [1.5 传输层速览：stdio / HTTP / WebSocket](/mcp/transports-overview) | 三种传输的定位与官方状态对比 | 选传输方式之前先看全貌 |
| [2.1 Tools：工具调用](/mcp/tools) | 工具注册、调用、annotations、结构化输出 | 最常用的能力，必读 |
| [2.2 Resources：只读资源](/mcp/resources) | URI 资源、模板、订阅、内嵌资源 | 要把文件、数据库、文档喂给模型 |
| [2.3 Prompts：预制提示词模板](/mcp/prompts) | 模板注册、参数、消息结构、触发方式 | 想把工作流固化成一键提示词 |
| [2.4 生命周期与通知、心跳、错误机制](/mcp/lifecycle) | initialize 握手、能力协商、ping、通知全景、错误分类 | 要理解连接从建立到断开的全过程 |
| [3 协议报文看懂（抓包视角）](/mcp/protocol-messages) | 握手、tools、resources 全套请求响应与通知原文 | 想对着真实报文写实现 |
| [4 快速上手：跑通第一个 MCP Server](/mcp/hands-on) | SDK 选型、最简 stdio 服务端与客户端、接入 Claude Desktop | 想今天就跑通一个 Demo |
| [5 传输模式深度对比](/mcp/transport-deep) | stdio / Streamable HTTP / WebSocket 的细节与部署 | 要为生产环境做传输决策 |
| [6 Agent 接入实战](/mcp/agent-integration) | LangGraph、AgentScope 接入 MCP，Agent 调文件与查数据库 | 要把 MCP 塞进 Agent 框架 |
| [6.3 A2A Agent 内部通过 MCP 调工具](/mcp/a2a-mcp) | 承接 A2A 栏目：对内 MCP、对外 A2A 的完整架构 | 要设计多 Agent 系统 |
| [7.1 权限隔离与安全沙箱](/mcp/security) | 四条安全原则、工具调用风险、OAuth、沙箱清单 | 要上线，先读这篇 |
| [7.2/7.3 可靠性与部署](/mcp/production-ops) | 超时、重试、限流、日志追踪、无状态设计与多实例 | 要交付生产流量 |
| [8 常见坑与排错手册](/mcp/pitfalls) | stdio 编码与进程、断线重连、schema 校验失败 | 出问题时的案头手册 |
| [9 生态与扩展](/mcp/ecosystem) | 官方参考服务器、MCP Registry、协议扩展与未来边界 | 想看生态全貌 |
| [10 总结：选型决策表与学习路线图](/mcp/summary) | 传输选型、能力选型、复盘清单 | 读完做决策 |
| [附录：参考链接与协议规范索引](/mcp/appendix) | 各版本规范地址、核心错误码、Demo 仓库 | 写代码时对着查 |

## 推荐学习路线

```text
第 1 步  开篇前言 + 1.1 + 1.2
         └─ 先建立位置感：MCP 管什么、三个角色各是谁

第 2 步  1.4 JSON-RPC + 2.4 生命周期
         └─ 补齐底座：报文结构 + 握手流程，后面每篇都在引用

第 3 步  2.1 / 2.2 / 2.3 三大能力
         └─ Tools 最常用先精读，Resources 与 Prompts 对照着看

第 4 步  3 协议报文 + 4 快速上手
         └─ 对着报文写一个 stdio Server，再挂进 Claude Desktop

第 5 步  按需选读
         ├─ 要接 Agent 框架 → 6 Agent 接入实战
         ├─ 要与 A2A 组网   → 1.3 + 6.3
         ├─ 要上线         → 7.1 + 7.2/7.3 + 8 排错
         ├─ 要做传输决策   → 1.5 + 5 传输模式深度对比
         └─ 要看生态选型   → 9 生态 + 10 总结
```

## 读者自检

进入第 3 步之前，下面这四问应当都能答上来：

1. 一次 `tools/call` 的报文里，`id`、`method`、`params` 各起什么作用？
2. Host、Client、Server 三者之间是几对几的连接关系？
3. initialize 握手里双方分别声明了什么？哪一方决定协议版本？
4. `isError: true` 的工具结果与 JSON-RPC `error` 响应，差别在哪里？

答不上来的，回到[开篇前言](/mcp/preface)与[核心角色](/mcp/roles)补一补。

## 版本说明

MCP 规范的版本序列是 `2024-11-05 → 2025-03-26 → 2025-06-18 → 2025-11-25 → 2026-07-28`。

- 本栏目主体按 **2025-11-25** 版撰写——生态里大量现成 Server、教程与客户端
  仍运行在这一代协议上，握手、ping、会话头等概念都在这一代定义；
- **2026-07-28** 版做了无状态化大改：移除 initialize 握手与 ping、Streamable
  HTTP 去掉 `Mcp-Session-Id`、新增 `server/discover`、HTTP+SSE 正式进入
  Deprecated 名册。涉及这些点的章节都会就地标注新旧差异，
  汇总见[附录](/mcp/appendix)。

::: tip 资料入口
- 官方文档：[modelcontextprotocol.io](https://modelcontextprotocol.io/)
- 规范最新版（2026-07-28）：[specification/2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/)
- 规范 2025-11-25 版：[specification/2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/)
- 官方 Registry：[registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io/)
- 参考服务器仓库：[github.com/modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers)
- 调试工具 MCP Inspector：[docs/tools/inspector](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector)
:::
