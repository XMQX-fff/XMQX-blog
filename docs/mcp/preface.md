# 开篇前言：MCP 是什么，解决什么问题

这是「Model Context Protocol（MCP）从入门到落地」专栏的第一篇。它回答四个
问题：MCP 到底是什么、它解决的痛点有多大、它和 A2A、JSON-RPC 这两个经常
一起出现的名词各是什么关系、这篇文章系列写给谁看。

## 一、痛点：每接一个数据源，就要写一套定制实现

2024 年 11 月 25 日，Anthropic 发布 Model Context Protocol 时给出的问题
陈述是这样的：

> "Every new data source requires its own custom implementation, making
> truly connected systems difficult to scale."
> —— [Introducing the Model Context Protocol](https://www.anthropic.com/news/model-context-protocol)

把这句话展开成一道乘法题就明白了。假设市面上有 M 个 AI 应用（聊天助手、
IDE 插件、客服机器人、数据分析 Agent……），需要接入 N 个外部系统（文件系统、
数据库、GitHub、Slack、浏览器……）。没有统一协议时，每一个应用都要为每一个
数据源单独写一套适配：连接方式、鉴权流程、参数格式、错误处理全部定制。
集成总量是 M×N，而且每一项都是**一次性代码**——换一个应用厂商，同一套对接
从头再写一遍。

这笔账在工程上有三个连锁后果：

| 后果 | 表现 |
| --- | --- |
| **碎片化** | 每家 AI 应用私有各自的插件协议，工具厂商被迫维护 N 套适配器 |
| **重复投入** | 同一个 Postgres 查询能力，被包装成互不兼容的函数签名、CLI、私有 API |
| **模型被隔离** | Anthropic 公告里的说法："even the most sophisticated models are constrained by their isolation from data——trapped behind information silos and legacy systems" |

模型的能力再强，看不到数据、摸不到工具，就只能停在对话框里。

## 二、MCP 的答案：一份协议，两头生态

MCP 的核心动作是把 M×N 的集成问题改写成 M+N：协议规定一套统一的「AI 应用
连接外部系统」的接口规范，应用侧实现一次客户端，数据源侧实现一次服务端，
两边对上这份规范就能互通。官方文档给它的定义与类比是：

> "MCP (Model Context Protocol) is an open-source standard for connecting
> AI applications to external systems."
>
> "Think of MCP like a USB-C port for AI applications. Just as USB-C provides
> a standardized way to connect electronic devices, MCP provides a standardized
> way to connect AI applications to external systems."
> —— [What is MCP?](https://modelcontextprotocol.io/docs/2025-11-25/getting-started/intro.md)

USB-C 这个类比值得多咀嚼一层：接口标准化之后，**竞争发生在接口的两侧**
——充电头厂商拼功率，外设厂商拼功能，而线缆本身只保证「插上就能通」。
MCP 的分工也一样：协议本身只定义连接与对话的规则，具体能力由生态去卷。

协议两端的角色，Anthropic 公告写得很直白：

- 开发者把数据与工具**暴露成 MCP Server**；
- AI 应用作为 **MCP Client** 去连接这些 Server。

两端都实现协议之后，官方文档总结的收益分三类：

| 生态位置 | 收益（官方文档口径） |
| --- | --- |
| 开发者 | 降低构建或集成 AI 应用的开发时间与复杂度 |
| AI 应用 / Agent | 获得数据源、工具与应用生态的接入能力，端到端体验增强 |
| 最终用户 | AI 应用更能干：能访问用户数据、必要时能代用户执行操作 |

三年不到（写于 2026 年），生态侧的验证也已经足够说明问题：官方文档列出的
支持方包括 Claude、ChatGPT、Visual Studio Code、Cursor 等；2025 年 12 月
Anthropic 宣布将 MCP 捐给 Linux Foundation，与 goose、AGENTS.md 一同成为
**Agentic AI Foundation（AAIF）** 的创始项目。

## 三、和 JSON-RPC 的关系：信封与信的规范

MCP 的文档里高频出现另一个名词：**JSON-RPC 2.0**。两者是分层关系：

```
┌──────────────────────────────────────┐
│  MCP 数据层（本文主角）               │
│  规定 method 叫什么、params 放什么     │
│  tools/call、resources/read、……      │
├──────────────────────────────────────┤
│  JSON-RPC 2.0 报文层                 │
│  规定一条消息的 JSON 长什么样          │
│  request / response / notification   │
├──────────────────────────────────────┤
│  传输层                               │
│  stdio、Streamable HTTP、……          │
│  规定字节怎么送达                      │
└──────────────────────────────────────┘
```

- **JSON-RPC 2.0** 是一份与传输无关的远程过程调用（RPC）开放规范
  （[jsonrpc.org](https://www.jsonrpc.org/)），它只定义三种消息的结构：
  带 `id` 的请求、带同 `id` 的响应、不带 `id` 的通知，外加错误对象。
- **MCP** 沿用这三种消息，没有发明新的报文类型；它增补的是**语义**：
  哪些 `method`（`initialize`、`tools/list`、`tools/call`……）、
  `params` 里是什么字段、什么字段叫什么名字、什么情况回什么错误码。
- 传输层独立于前两者：同一批 JSON-RPC 报文，走本地管道是 stdio，
  走网络是 HTTP。

打个比方：JSON-RPC 规定信封怎么写、有没有回执编号；MCP 规定信里的正文是
什么格式的商业函件；邮政/快递决定这封信怎么送达。读到第 3 章
[协议报文](/mcp/protocol-messages)时，你会对这个三层结构有逐字节的认识。

一句话检验理解：**MCP 本身没有「请求方法列表」之外的私有报文外壳，
所有交互都能还原成一条 JSON-RPC 消息**。这也是它容易抓包、容易 mock、
容易用任何语言实现的原因。

## 四、和 A2A 的关系：纵向与横向

本博客已有完整的 [A2A 协议专栏](/a2a/)。两套协议的边界，A2A 官网
（[a2a-and-mcp](https://a2a-protocol.org/latest/topics/a2a-and-mcp/)）与
本博客 A2A 栏目的口径一致：

| 维度 | MCP | A2A |
| --- | --- | --- |
| 连接对象 | 智能体 ↔ 工具 / 数据 | 智能体 ↔ 智能体 |
| 方向 | 纵向：把单个智能体做深 | 横向：把智能体连成网 |
| 被调用方形态 | MCP Server（工具、资源、模板） | 远程 Agent（有 Agent Card、会异步任务） |
| 典型问题 | 「帮我查一下数据库」「读这个文件」 | 「把这个报销单交给财务 Agent 审批」 |

A2A 官网原文把两者定性为互补：

> "The Model Context Protocol (MCP) and the A2A Protocol are not
> competitors — they are highly complementary."

在真实系统里，两套协议常常出现在**同一个 Agent 身上**：对内，它通过 MCP
调用 OCR、政策检索、ERP 查询这些工具；对外，它以 A2A 客户端身份把任务委派
给其他 Agent，也可能以 A2A 服务端身份被别人委派。本专栏第 6 章
[A2A Agent 内部通过 MCP 调工具](/mcp/a2a-mcp)会把这条组合链路画完整，
细节可先读 A2A 栏目的[系统架构拆解](/a2a/architecture)。

治理层面，两者也已汇合：2025 年 12 月 9 日 Linux Foundation 宣布成立
AAIF、MCP 等项目捐入；2026 年 8 月 A2A 加入 AAIF（见
[A2A 栏目首页](/a2a/)的时间线）。协议的归宿从公司开源项目变成了行业
基金会项目，这对做长期技术选型是重要信号。

## 五、适合谁学：四类读者的地图

MCP 的知识点在不同岗位手里分量不同。先对号入座，能省掉一半阅读时间：

| 你是谁 | 核心诉求 | 优先读 |
| --- | --- | --- |
| **工具/平台后端**，要写 MCP Server | 把已有能力暴露出去 | 2.1~2.4、[报文](/mcp/protocol-messages)、[快速上手](/mcp/hands-on)、[安全](/mcp/security) |
| **Agent 应用开发者**，要在框架里接工具 | 让 Agent 用上外部工具 | 1.1~1.2、2.1、[Agent 接入实战](/mcp/agent-integration) |
| **平台工程 / 安全 / 运维** | 权限、沙箱、可靠性、可观测 | [7.1 安全](/mcp/security)、[7.2/7.3 生产](/mcp/production-ops)、[8 排错](/mcp/pitfalls) |
| **架构师 / 技术决策者** | 选型、边界、生态判断 | 1.3 与 A2A 的边界、[5 传输](/mcp/transport-deep)、[9 生态](/mcp/ecosystem)、[10 总结](/mcp/summary) |

三条前置预期，先说清楚：

1. **会一门后端语言就够**。示例代码以 Python 与 TypeScript 为主，
   协议本身与语言无关；
2. **JSON 要熟**。报文全是 JSON，第 3 章会带着逐字段读；
3. **LLM 应用的常识需要有**：知道什么是工具调用（function calling）、
   什么是 system prompt。缺这些背景的，可以配合本博客
   [LangChain](/langchain/)、[LangGraph](/langgraph/) 栏目补。

## 六、本栏目的两个口径

**版本口径。** MCP 规范至今有五个正式版本
（`2024-11-05`、`2025-03-26`、`2025-06-18`、`2025-11-25`、`2026-07-28`）。
本栏目主体按 **2025-11-25 版**讲——生态里现成的 Server、教程、Claude
Desktop 等客户端大量运行在这一代；**2026-07-28 版**做了一次无状态化大改
（移除 initialize 握手与 ping、Streamable HTTP 摘掉 `Mcp-Session-Id`、
新增 `server/discover`），凡涉及的章节都会就地标注新旧差异，
汇总见[附录](/mcp/appendix)。读者对着线上文档读到「怎么没有握手」时，
先确认对方跑的是哪一代协议。

**事实口径。** 本专栏所有协议细节以官方规范与官方文档为准：规范原文在
[modelcontextprotocol.io/specification](https://modelcontextprotocol.io/specification/)，
官方教程在 [modelcontextprotocol.io/docs](https://modelcontextprotocol.io/docs/)。
个别大纲提法与规范用词不一致处（比如工具调用的规范方法名是 `tools/call`），
一律以规范为准并在文中点明。完整参考清单在
[附录：参考链接与协议规范索引](/mcp/appendix)。

## 七、小结

- MCP 解决的痛点是 **M×N 的定制集成**：每接一个数据源就写一套实现，
  导致碎片化、重复投入，模型被隔离在数据之外；
- 它的解法是**一份开放协议**：应用侧实现 Client，数据源侧实现 Server，
  对上规范即可互通——官方类比为 AI 应用的 USB-C 口；
- 它在 **JSON-RPC 2.0 报文层**之上定义语义，在**传输层**之下无关具体网络，
  三层各管一段；
- 它与 **A2A 互补**：MCP 纵向做深单个智能体，A2A 横向连通智能体，
  两者已同属 Agentic AI Foundation 治理框架；
- 本栏目按 **2025-11-25 版**为主线、**2026-07-28 版**为增量标注，
  四类读者按[栏目首页](/mcp/)的学习路线各取所需。

下一篇起进入正题：[1.1 什么是 MCP](/mcp/what-is-mcp)。
