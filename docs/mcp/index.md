---
description: MCP 协议学习笔记：以 2025-11-25 版为主线，覆盖 2026-07-28 无状态化改版，从协议动机、核心角色、JSON-RPC 报文、三大能力模型，到 stdio 与 Streamable HTTP 传输、SDK 上手、Agent 接入、安全与生产落地、排错与生态选型。
---

# Model Context Protocol（MCP）从入门到落地

> MCP 是 Anthropic 于 2024 年 11 月开源的「AI 应用连接外部系统」开放标准。
> 2025 年 12 月捐给 Linux Foundation 旗下的
> [Agentic AI Foundation（AAIF）](https://www.anthropic.com/news/donating-the-model-context-protocol-and-establishing-of-the-agentic-ai-foundation)，
> 与 goose、AGENTS.md 一同成为创始项目；2026 年 8 月 A2A 也加入同一治理框架。

本栏目以 **2025-11-25 版**为叙事主线，另用一页集中讲 **2026-07-28 无状态化改版**。
读完这条线，你能回答四个问题：MCP 解决什么、协议长什么样、怎么跑起来、怎么上生产。

## 一句话定位

> MCP 是一套**开放协议**，规定 AI 应用如何把外部的数据源、工具和提示词模板，以统一的方式接进模型。

官方类比是 **USB-C 口**：充电、传数据、投屏共用一个物理接口，外设厂商只需对准一份规范。MCP 在 AI 应用与外部系统之间扮演同一个角色。

它解决**智能体与工具之间**的连接问题，与[横向连通智能体的 A2A](/a2a/) 互补：MCP 让一个智能体变深，A2A 让智能体之间连成网。

## 两条阅读路线

### 路线一：半天跑通（约 2 小时）

适合第一次接触 MCP、想先建立整体认知的读者。

```text
开篇前言        → 痛点、定位、与 A2A / JSON-RPC 的关系
1.1 什么是 MCP  → 核心概念与三原语
1.2 核心角色    → Host / Client / Server 分工
2.1 Tools       → 最常用的能力
4 快速上手      → 跑通第一个 stdio Server
```

跑完这条线，你能独立写出一个最小 Server，并接进 Claude Desktop 或 Inspector。

### 路线二：完整参考（按需选读）

```text
协议底座  1.4 JSON-RPC + 2.4 生命周期 + 3 报文速查
三大能力  2.1 Tools / 2.2 Resources / 2.3 Prompts
传输层    1.5 + 5 传输选型与实现
接入 Agent 6 Agent 接入 + 6.3 A2A 内调 MCP
上线      7.1 安全 + 7.2/7.3 生产 + 8 排错
选型      9 生态 + 10 总结 + 版本演进
```

## 栏目内容

| 文章 | 主题 | 什么时候读 |
| --- | --- | --- |
| [开篇前言](/mcp/preface) | 痛点、定位、与 A2A / JSON-RPC 的关系 | 第一次系统了解 MCP |
| [1.1 什么是 MCP](/mcp/what-is-mcp) | 核心定位、设计目标、四条设计原则 | 建立整体认知 |
| [1.2 核心角色](/mcp/roles) | Host / Client / Server 的职责与连接关系 | 要分清自己写哪一层 |
| [1.3 MCP 与 A2A](/mcp/vs-a2a) | 纵向与横向、协议分层、共存方式 | 划清两套协议边界 |
| [1.4 JSON-RPC 2.0](/mcp/json-rpc) | 三种报文、ID 规则、与 HTTP 的关系 | 要读懂原始报文 |
| [1.5 传输层](/mcp/transports-overview) | stdio 与 Streamable HTTP 的选型 | 选传输方式 |
| [2.1 Tools](/mcp/tools) | 工具注册、调用、annotations、结构化输出 | 最常用能力，必读 |
| [2.2 Resources](/mcp/resources) | URI 资源、模板、订阅、内嵌资源 | 要把数据喂给模型 |
| [2.3 Prompts](/mcp/prompts) | 模板注册、参数、消息结构 | 想把工作流固化 |
| [2.4 生命周期](/mcp/lifecycle) | 握手、能力协商、通知、心跳、错误 | 理解连接全过程 |
| [3 报文速查](/mcp/protocol-messages) | 握手、tools、resources 的请求响应原文 | 对着真实报文写实现 |
| [4 快速上手](/mcp/hands-on) | 最简 stdio Server、客户端、Claude Desktop | 今天就想跑通 Demo |
| [5 传输模式细节](/mcp/transport-deep) | stdio / Streamable HTTP / WebSocket 的实现与部署 | 为生产做传输决策 |
| [6 Agent 接入](/mcp/agent-integration) | LangGraph、AgentScope 接入实战 | 把 MCP 塞进 Agent 框架 |
| [6.3 A2A 内调 MCP](/mcp/a2a-mcp) | 对内 MCP、对外 A2A 的完整架构 | 设计多 Agent 系统 |
| [7.1 安全与沙箱](/mcp/security) | 安全原则、工具风险、OAuth、隔离清单 | 上线前必读 |
| [7.2/7.3 生产化](/mcp/production-ops) | 超时、重试、限流、日志、多实例 | 要交付生产流量 |
| [8 排错手册](/mcp/pitfalls) | stdio、断线、schema 校验失败 | 出问题时的案头手册 |
| [9 生态与扩展](/mcp/ecosystem) | 参考服务器、Registry、扩展与边界 | 看生态全貌 |
| [10 总结](/mcp/summary) | 选型决策表与学习路线图 | 读完做决策 |
| [版本演进](/mcp/versions) | 2025-11-25 → 2026-07-28 的全部差异 | 对照线上文档、做迁移 |
| [附录](/mcp/appendix) | 规范地址、方法名、错误码、数据模型 | 写代码时对着查 |

## 读者自检

进入第 3 步之前，下面四问应当都能答上来：

1. 一次 `tools/call` 的报文里，`id`、`method`、`params` 各起什么作用？
2. Host、Client、Server 三者之间是几对几的连接关系？
3. `initialize` 握手里双方分别声明了什么？哪一方决定协议版本？
4. `isError: true` 的工具结果与 JSON-RPC `error` 响应，差别在哪里？

答不上来的，回到[开篇前言](/mcp/preface)与[核心角色](/mcp/roles)补一补。

## 版本说明

规范版本序列是 `2024-11-05 → 2025-03-26 → 2025-06-18 → 2025-11-25 → 2026-07-28`。

- 正文按 **2025-11-25** 撰写，生态里大量 Server、教程与客户端仍运行在这一代；
- **2026-07-28** 做了无状态化大改：移除 initialize 握手与 ping、Streamable HTTP 去掉
  `Mcp-Session-Id`、新增 `server/discover`、HTTP+SSE 进入 Deprecated；
- 两代差异集中在[版本演进](/mcp/versions)，各章只在行为变化处留一句指针。

::: tip 资料入口
- 官方文档：[modelcontextprotocol.io](https://modelcontextprotocol.io/)
- 规范最新版（2026-07-28）：[specification/2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/)
- 规范 2025-11-25 版：[specification/2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/)
- 官方 Registry：[registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io/)
- 参考服务器仓库：[github.com/modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers)
- 调试工具 MCP Inspector：[docs/tools/inspector](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector)
:::
