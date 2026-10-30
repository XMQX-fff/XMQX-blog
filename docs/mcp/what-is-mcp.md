# 1.1 什么是 MCP：核心定位与设计目标

MCP（Model Context Protocol）是一套开放标准，用于把 AI 应用连接到外部系统。它把「应用如何发现工具、读取数据、调用能力」写成一份协议，让客户端与服务端各自实现一次即可互通。理解 MCP，可以从官方定义、它要解决的集成账、协议分层和设计原则四个角度切入。

## 一、定义：一句话与一个类比

### 1.1 官方定义

官方文档给出的定义只有一句话：

> "MCP (Model Context Protocol) is an open-source standard for connecting AI
> applications to external systems."
> —— [What is MCP?](https://modelcontextprotocol.io/docs/2025-11-25/getting-started/intro.md)

这句话把范围压得很窄：连接的对象是 AI 应用与外部系统；交付物是一份开放标准；目标是让连接方式统一。它没有规定模型怎么推理，也没有规定 Agent 怎么编排，只规定应用与外部系统之间怎么发现能力、怎么发请求、怎么拿结果。

理解这一定位，后面许多问题会自然消解。MCP 不负责训练模型，不负责实现业务逻辑，也不负责替应用决定什么时候调用工具。它负责的是「接口」：两端按同一套消息格式与方法名说话。

### 1.2 USB-C 类比

官方文档紧接着给了一个更直观的类比：

> "Think of MCP like a USB-C port for AI applications. Just as USB-C provides a
> standardized way to connect electronic devices, MCP provides a standardized
> way to connect AI applications to external systems."

USB-C 统一的是插头、引脚与基础供电协议；充电功率、数据传输速率、视频协议由两端设备各自实现。MCP 统一的是消息格式、方法名、能力声明与传输绑定；具体工具做什么、返回什么，由 Server 自己决定。

| 类比对象 | MCP 对应物 |
| --- | --- |
| USB-C 接口规范 | MCP 协议 |
| 支持 USB-C 的电脑 | Host 与 Client |
| USB-C 外设 | MCP Server |
| 外设提供的能力 | tools、resources、prompts |

标准化之后，竞争发生在接口两侧：Server 拼能力与可靠性，Host 拼编排与用户体验。协议只保证「插上能通」。

## 二、它解决什么问题：M×N 的集成账

### 2.1 每接一个数据源就要一套定制实现

2024 年 11 月 25 日，Anthropic 发布 MCP 时给出的问题陈述是：

> "Every new data source requires its own custom implementation, making truly
> connected systems difficult to scale."
> —— [Introducing the Model Context Protocol](https://www.anthropic.com/news/model-context-protocol)

把这句话展开成一道乘法题就明白了。假设有 M 个 AI 应用（聊天助手、IDE 插件、客服机器人、数据分析 Agent），需要接入 N 个外部系统（文件系统、数据库、GitHub、Slack、浏览器）。没有统一协议时，每一个应用都要为每一个数据源单独写一套适配：连接方式、鉴权流程、参数格式、错误处理全部定制。

集成总量是 M×N，而且每一项都是**一次性代码**。换一个应用厂商，同一套对接从头再写一遍；换一个数据源，所有应用都要改。

| 后果 | 表现 |
| --- | --- |
| **碎片化** | 每家 AI 应用私有各自的插件协议，工具厂商被迫维护 N 套适配器 |
| **重复投入** | 同一个 Postgres 查询能力，被包装成互不兼容的函数签名、CLI、私有 API |
| **模型被隔离** | 模型看不到数据、调不动工具，只能停在对话框里 |

Anthropic 公告里还有一句更直白的描述：

> "Even the most sophisticated models are constrained by their isolation from
> data—trapped behind information silos and legacy systems."

模型能力再强，接不上数据与工具，就只能在对话里打转。

### 2.2 从 M×N 到 M+N

MCP 的核心动作是把 M×N 的集成问题改写成 M+N：应用侧实现一份 Client，系统侧实现一份 Server，两边对上同一份规范即可互通。

```mermaid
flowchart LR
    subgraph BEFORE["无统一协议：M × N 条适配"]
        direction LR
        A1["AI 应用 A"] --> B1["数据源 1"]
        A1 --> B2["数据源 2"]
        A1 --> B3["数据源 3"]
        A2["AI 应用 B"] --> B1
        A2 --> B2
        A2 --> B3
    end
    subgraph AFTER["使用 MCP：M + N 个实现"]
        direction LR
        C1["AI 应用 A"] --> P["MCP 协议"]
        C2["AI 应用 B"] --> P
        P --> D1["Server 1"]
        P --> D2["Server 2"]
        P --> D3["Server 3"]
    end
```

这笔账的关键在复用：一个 Server 写一次，所有支持 MCP 的 Client 都能接；一个 Client 写一次，所有 Server 都能被发现和调用。M 与 N 越大，差距越明显。

协议只降低连接成本。Server 的业务能力、Host 的编排策略、模型的选择逻辑，仍要各自实现。

### 2.3 为什么这件事在 2024 年变得迫切

LLM 的工具调用能力成熟之后，AI 应用需要接入的外部系统数量快速增长。在 MCP 之前，很多应用各自实现插件机制，每个工具团队都在为不同应用写适配器。生态越繁荣，重复适配越多。

MCP 的出现把「接入」从每家应用的私有工程，变成一份可以独立演进的公共协议。Server 作者只需关心自己的领域能力，Host 作者只需关心编排与用户体验。两边可以分开迭代。

## 三、它能做什么：场景与收益

### 3.1 官方列出的四类场景

官方 intro 页用四个例子说明 MCP 能做什么：

| 场景 | 连接的外部系统 | 能力形态 |
| --- | --- | --- |
| 个人助理 | Google Calendar、Notion | 读取日程与笔记，代用户整理信息 |
| 设计到代码 | Figma 设计稿 | Claude Code 依据设计生成完整 Web 应用 |
| 企业数据分析 | 组织内多个数据库 | 企业聊天机器人跨库查询与分析 |
| 3D 设计与制造 | Blender、3D 打印机 | 模型创建 3D 设计并驱动打印 |

这四类场景的共同点：模型需要外部数据或外部动作，且这些能力已经以某种 API、文件或应用的形式存在。MCP 负责把它们接到模型所在的应用里。

### 3.2 三类生态角色的收益

官方文档按生态位置列出三类收益：

| 生态位置 | 收益（官方口径） |
| --- | --- |
| 开发者 | 降低构建或集成 AI 应用的开发时间与复杂度 |
| AI 应用 / Agent | 获得数据源、工具与应用生态的接入能力，端到端体验增强 |
| 最终用户 | AI 应用更能干：能访问用户数据，必要时能代用户执行操作 |

收益按位置分配。开发者省下适配时间，应用获得能力扩展，用户得到更完整的任务闭环。协议本身不直接产生价值，价值来自两端生态的复用。

### 3.3 一个最小交互：先发现，再调用

以天气工具为例。Client 先发 `tools/list`，Server 返回工具名、描述与 `inputSchema`；模型决定调用后，Client 发 `tools/call`。以下报文按 2025-11-25 版规范简化。

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "tools": [
      {
        "name": "get_weather",
        "description": "Get current weather information for a location",
        "inputSchema": {
          "type": "object",
          "properties": {
            "location": {
              "type": "string",
              "description": "City name or zip code"
            }
          },
          "required": ["location"]
        }
      }
    ]
  }
}
```

调用时只需要工具名与参数：

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "get_weather",
    "arguments": {
      "location": "New York"
    }
  }
}
```

Server 返回内容数组与错误标记：

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Current weather in New York: 72°F, partly cloudy"
      }
    ],
    "isError": false
  }
}
```

这里有两类错误需要区分：工具执行失败放在 `isError: true` 的结果里，方便模型看到原因并自我修正；请求结构错误、未知工具等协议问题走 JSON-RPC `error`。这条分工在工具篇会展开。

## 四、协议组成：数据层与传输层

### 4.1 两层结构

官方架构文档把 MCP 分成两层：

- **数据层（data layer）**：定义基于 JSON-RPC 的协议，包括能力与版本发现、工具/资源/提示词等原语，以及通知机制；
- **传输层（transport layer）**：定义通信机制与通道，包括连接建立、消息分帧与鉴权。

```mermaid
flowchart TB
    C["MCP Client"] --> D["数据层<br/>JSON-RPC 2.0 消息与方法语义"]
    D --> T["传输层<br/>stdio / Streamable HTTP"]
    T --> S["MCP Server"]
```

数据层是内层，传输层是外层。同一批 JSON-RPC 消息可以走本地管道，也可以走 HTTP。

### 4.2 数据层：JSON-RPC 2.0 加语义

数据层使用 JSON-RPC 2.0。JSON-RPC 只规定三种消息：带 `id` 的请求、带同一 `id` 的响应、不带 `id` 的通知，外加错误对象。MCP 在其上定义方法名、参数、结果与错误语义，例如 `initialize`、`tools/list`、`tools/call`、`resources/read`、`prompts/get`。

| 消息类型 | 特征 | MCP 中的例子 |
| --- | --- | --- |
| Request | 有 `id`，期待响应 | `tools/call` |
| Response | 有同一 `id`，含 `result` 或 `error` | 工具执行结果 |
| Notification | 无 `id`，不期待响应 | `notifications/tools/list_changed` |

这也是 MCP 容易抓包、容易 mock、容易用任何语言实现的原因：所有交互都能还原成 JSON-RPC 消息。

### 4.3 传输层：stdio 与 Streamable HTTP

官方标准传输只有两种：

| 传输 | 适用位置 | 连接方式 | 典型部署 | 鉴权 |
| --- | --- | --- | --- | --- |
| stdio | 本机 | 标准输入输出 | Host 启动本地 Server 子进程 | 从环境变量取凭据（常见做法） |
| Streamable HTTP | 远程 | HTTP POST，可选 SSE 流 | 云端 Server、多客户端 | 按 OAuth 2.1 走 HTTP 授权（可选） |

HTTP+SSE 是 2025-03-26 起弃用的历史传输；WebSocket 从未进入官方规范，只出现在社区实现与个别 SDK 源码里。

2025-11-25 版的 Streamable HTTP 还有 `Mcp-Session-Id` 会话头；2026-07-28 版把它移除，改成无状态请求。

### 4.4 服务端三原语：resources / prompts / tools

Server 通过三类原语暴露能力：

| 原语 | 官方定义 | 主要方法 | 由谁控制 |
| --- | --- | --- | --- |
| Resources | Context and data, for the user or the AI model to use | `resources/list`、`resources/read` | 应用 |
| Prompts | Templated messages and workflows for users | `prompts/list`、`prompts/get` | 用户 |
| Tools | Functions for the AI model to execute | `tools/list`、`tools/call` | 模型 |

控制方的说法来自官方 server concepts：tools 由模型决定何时调用，resources 由应用决定怎么取用，prompts 由用户显式触发。

三类原语可以同时存在。一个数据库 Server 可以暴露查询工具、库表结构资源，以及一组预置分析提示词。

### 4.5 客户端能力：sampling / roots / elicitation

协议是双向的。除了 Server 暴露能力，Client 也可以向 Server 提供三项能力，由 Server 在会话中反向请求：

| 能力 | 作用 | 方法 | 2025-11-25 状态 |
| --- | --- | --- | --- |
| Sampling | Server 通过 Client 请求 LLM 补全 | `sampling/createMessage` | 正式能力；支持在采样请求中携带工具 |
| Roots | Client 告诉 Server 可操作的文件系统边界 | `roots/list` | 正式能力 |
| Elicitation | Server 请求用户补充信息 | `elicitation/create` | 正式能力；新增 URL 模式 |

这些能力由 Client 在 `initialize` 中声明，Server 只能在协商范围内使用。

Roots 传达的是建议边界。规范要求 Server 尊重根目录边界（**SHOULD**），安全边界仍要靠操作系统权限或沙箱。

### 4.6 2026-07-28 的版本提示

::: warning 版本提示
2026-07-28 版把 MCP 改成无状态协议：移除 `initialize` 握手与 `ping`，每个请求在 `_meta` 里携带协议版本与客户端能力，Server 用 `server/discover` 公布能力；Roots、Sampling、Logging 进入弃用状态，Server 发起的请求改由 Multi Round-Trip Requests 模式表达。阅读线上文档或新 SDK 时，先确认对方按哪一版实现。
:::

## 五、设计原则：四条约束与 LSP 的影子

### 5.1 四条设计原则

官方架构文档列出四条原则。它们直接决定了后面的角色分工与报文设计。

| 原则 | 官方表述 | 工程含义 |
| --- | --- | --- |
| Server 易构建 | Servers should be extremely easy to build | Host 承担编排；Server 只做窄而明确的能力 |
| 高度可组合 | Servers should be highly composable | 一个 Server 一个领域，多个 Server 可以拼起来 |
| 看不到完整对话与其他 Server | Servers should not be able to read the whole conversation, nor "see into" other servers | 每个连接隔离；上下文由 Host 控制 |
| 功能渐进添加、保持向后兼容 | Features can be added to servers and clients progressively | 核心协议最小化；能力协商决定可用特性 |

第一条降低了 Server 作者的负担。Host 负责 Client 生命周期、权限、用户交互与上下文聚合，Server 只需要把领域能力做好。

第二条让组合成为常态。文件、数据库、搜索、日历可以由不同团队维护，Host 在运行时把它们拼成一个工作流。

第三条是安全边界。Server 只拿到完成当前任务所需的上下文，完整对话历史留在 Host，跨 Server 的交互由 Host 控制。

第四条让协议可以长期演进。核心协议保持最小，新增能力通过能力协商与扩展逐步引入，旧实现继续可用。

### 5.2 受 LSP 启发

官方规范明确提到 MCP 受 Language Server Protocol 启发：

> "MCP takes some inspiration from the Language Server Protocol, which
> standardizes how to add support for programming languages across a whole
> ecosystem of development tools. In a similar way, MCP standardizes how to
> integrate additional context and tools into the ecosystem of AI applications."

LSP 解决编辑器与语言服务之间的重复适配：一个语言服务实现一次，多个编辑器都能接入。MCP 把同一思路搬到 AI 应用与外部系统之间：一个 Server 实现一次，多个 Host 都能接入。

两者都把「M 个客户端 × N 个能力」的适配问题收拢到一份协议上。差别在范围：LSP 面向编程语言的编辑能力，MCP 面向 AI 应用的上下文与工具。

### 5.3 原则如何落到架构

| 原则 | 架构机制 |
| --- | --- |
| Server 易构建 | Host 负责 Client 生命周期、权限、上下文聚合 |
| 高度可组合 | 每个 Server 独立进程或服务，Client 按 Server 建连 |
| 隔离 | 每个 Client 只连一个 Server，Server 看不到其他连接 |
| 渐进演进 | 2025-11-25 用 `initialize` 能力协商；2026-07-28 改为每请求 `_meta` 与 `server/discover` |

这些机制在[核心角色](/mcp/roles)里会展开。

## 六、与函数调用（function calling）的关系

### 6.1 模型侧能力与应用侧协议

Function calling 是模型侧能力：模型根据工具 schema 生成一个结构化调用意图，告诉应用「我想调用哪个函数、参数是什么」。MCP 是应用侧协议：应用怎么发现工具有哪些、怎么把调用送到 Server、怎么把结果送回模型。

| 维度 | Function calling | MCP |
| --- | --- | --- |
| 所在层 | 模型输出 | 应用与外部系统之间的连接 |
| 工具定义 | 应用传给模型的函数 schema | Server 通过 `tools/list` 返回 schema |
| 调用执行 | 应用自己执行或转发 | Client 发 `tools/call`，Server 执行 |
| 复用范围 | 通常绑定单个应用 | 任何支持 MCP 的 Client 可接 |

两者可以叠加：Host 把 MCP Server 的 `tools/list` 结果转成模型可用的工具定义，模型产生 function call，Host 再把这次调用映射成 `tools/call`。

### 6.2 一次工具调用的分工

```mermaid
sequenceDiagram
    autonumber
    participant U as 用户
    participant H as Host
    participant L as LLM
    participant C as MCP Client
    participant S as MCP Server

    U->>H: 提问
    H->>L: 请求，附带工具定义
    L-->>H: 返回工具调用意图
    H->>C: 路由到对应 Client
    C->>S: tools/call
    S-->>C: 工具结果
    C-->>H: 结果
    H->>L: 工具结果
    L-->>H: 最终回答
    H-->>U: 回答
```

这张图里，模型负责选择与生成参数；Host 负责授权、路由与上下文；Client 负责协议会话；Server 负责执行。四层各管一段，出错时也容易定位。

### 6.3 三个常见混淆

| 说法 | 实际情况 |
| --- | --- |
| MCP 就是一种 function calling | 两者在不同层：前者是连接协议，后者是模型生成调用意图的能力 |
| 有了 MCP 就不需要 function calling | Host 通常仍要把工具 schema 交给模型，模型仍要生成调用意图 |
| MCP Server 等于一个函数 | Server 可以暴露多个工具、资源与提示词，还是一个独立进程或服务 |

把这三层分清，读后续报文时就不会把「模型想调用」与「协议实际调用」混为一谈。

## 七、2026-07-28：无状态化与 server/discover

### 7.1 改了什么

| 项目 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 会话建立 | `initialize` 与 `notifications/initialized` 握手 | 移除握手，请求自带 `_meta` |
| 版本与能力 | 握手时协商一次 | 每个请求携带协议版本与客户端能力 |
| 服务发现 | `initialize` 响应 | 新增 `server/discover`，Server 必须实现 |
| 心跳 | `ping` | 移除 `ping` |
| 能力状态 | roots、sampling、elicitation | roots、sampling、logging 弃用；elicitation 保留 |
| 长任务 | 核心协议中的实验性 tasks | tasks 移到官方扩展 `io.modelcontextprotocol/tasks` |
| 资源订阅 | `resources/subscribe` | `subscriptions/listen` 长连接流 |

这张表只列与理解 MCP 定位相关的变化，完整清单见官方 changelog。

2026-07-28 的 elicitation 通过 Multi Round-Trip Requests 表达：Server 返回 `InputRequiredResult`，Client 收集输入后重试原请求。Server 发起请求的旧方式不再使用。

### 7.2 对读者和选型的影响

本专栏以 2025-11-25 为主线，原因是生态里大量 Server、教程与客户端仍运行在这一代。新项目如果直接对接 2026-07-28，按无状态模型设计，不需要实现握手、会话头与 `ping`。

两代协议的能力语义大体延续，差异集中在会话、发现与客户端反向请求的表达方式上。读文档时先看版本号：看到 `initialize` 与 `Mcp-Session-Id`，说明是 2025-11-25 一代；看到 `server/discover` 与 `_meta`，说明是 2026-07-28 一代。

## 八、小结

- MCP 是连接 AI 应用与外部系统的开放标准，官方类比为 AI 应用的 USB-C 口；
- 它把 M×N 的定制集成改写成 M+N：应用侧实现 Client，系统侧实现 Server；
- 协议分数据层与传输层：数据层用 JSON-RPC 2.0 定义语义，传输层用 stdio 与 Streamable HTTP 承载；
- Server 暴露 resources、prompts、tools 三原语，Client 可提供 sampling、roots、elicitation 能力；
- 四条设计原则约束了 Server 的构建方式、组合方式、隔离边界与演进方式；
- Function calling 解决模型如何表达调用意图，MCP 解决应用如何接入并调用外部能力；
- 2026-07-28 版走向无状态，新增 `server/discover`，并把 roots、sampling、logging 列入弃用。

接下来读[核心角色](/mcp/roles)，把 Host、Client、Server 的分工落到代码结构上；再看[MCP 与 A2A](/mcp/vs-a2a)，划清工具接入与 Agent 协作的边界。
