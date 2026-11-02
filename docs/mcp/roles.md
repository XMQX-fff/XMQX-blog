# 1.2 核心角色：Host / Client / Server

MCP 的架构只有三个角色：Host、Client、Server。三者关系看似简单，实际写代码时最容易混淆：Host 是用户直接操作的 AI 应用，Client 是 Host 内部为每个 Server 创建的协议连接器，Server 是暴露工具、资源与提示词的程序。把这三层分清，才能判断自己该写哪一部分、状态放在哪里、安全边界画在何处。协议定位见[什么是 MCP](/mcp/what-is-mcp)，两套协议的边界见[MCP 与 A2A](/mcp/vs-a2a)。

::: tip 本篇要点
- Host 是用户操作的 AI 应用本体。
- Client 由 Host 创建，一条连接对应一个 Server。
- Server 提供 tools、resources、prompts，可以是本地进程或远程服务。
:::

## 一、三个角色为什么容易混淆

先看三个常见说法：

| 说法 | 容易混淆的点 | 准确理解 |
| --- | --- | --- |
| 「我写了一个 MCP 客户端」 | 可能指 Host 应用，也可能指 Client 组件 | Host 是应用，Client 是 Host 内负责一条连接的组件 |
| 「MCP Server 在云端」 | 以为 Server 必须远程 | Server 可以是本地进程，也可以是远程服务 |
| 「客户端就是用户」 | 把协议角色与人类用户混为一谈 | 用户操作 Host；Client 不直接面对用户 |

这张表先放在这里，后文会逐条展开。

## 二、官方定义：容器、连接器、能力提供方

### 2.1 Host：容器与协调者

官方架构文档对 Host 的定义是：

> "The host process acts as the container and coordinator."

Host 的职责清单也来自同一页：

- 创建并管理多个 Client 实例；
- 控制 Client 的连接权限与生命周期；
- 执行安全策略与用户同意要求；
- 处理用户授权决策；
- 协调 AI/LLM 集成与 sampling；
- 管理跨 Client 的上下文聚合。

Host 是用户直接接触的 AI 应用，例如 Claude Desktop、VS Code、IDE 插件或企业聊天机器人。它负责创建 Client、决定连接哪些 Server、管理权限与生命周期，并把多个 Server 的上下文汇总给模型。

Host 通常持有模型访问能力、用户界面、授权对话框与全局配置。它也是唯一能同时看到多条 Server 连接的地方。

### 2.2 Client：Host 创建的连接器

官方定义：

> "Each client is created by the host and maintains an isolated server connection."

Client 的职责清单：

- 为每个 Server 建立一个有状态会话；
- 处理协议协商与能力交换；
- 双向路由协议消息；
- 管理订阅与通知；
- 维护 Server 之间的安全边界。

Client 是协议层组件，通常由 Host 的运行时或 SDK 创建。它维护一条到某个 Server 的会话，负责能力协商（capability negotiation）、消息路由、订阅与通知，并把 Server 的边界与其他 Server 隔开。

一个 Client 只对应一个 Server。Host 要连三个 Server，就创建三个 Client。

### 2.3 Server：能力提供方

官方定义：

> "Servers provide specialized context and capabilities."

Server 的职责清单：

- 通过 MCP 原语暴露 resources、tools 与 prompts；
- 独立运行，职责聚焦；
- 通过 Client 接口请求 sampling；
- 遵守安全约束；
- 可以是本地进程，也可以是远程服务。

Server 是实际提供能力的程序：文件系统 Server 读写文件，数据库 Server 执行查询，Sentry Server 拉取告警与事件。它可以是一个本地子进程，也可以是一个远程 HTTP 服务。

Server 的职责聚焦在一个领域，通过 resources、tools、prompts 三类原语暴露能力。

| 角色 | 一句话 | 典型实现 | 是否直接面对用户 |
| --- | --- | --- | --- |
| Host | AI 应用本体与协调器 | Claude Desktop、VS Code、聊天应用 | 是 |
| Client | Host 内的一条 Server 连接 | SDK 里的 Client 对象 | 否 |
| Server | 能力提供方 | 本地 stdio 进程、远程 HTTP 服务 | 否 |

## 三、连接关系：1:N 与 1:1

**每个 Host 可以创建多个 Client**

官方架构文档开篇就说明：每个 Host 可以运行多个 Client 实例。

Host 的连接数等于它配置的 Server 数。一个 Host 可以同时连本地文件系统、数据库、GitHub、Sentry 等多个 Server。

每个 Client 有自己的会话、能力协商结果与通知订阅。一个 Server 的变化不会自动出现在另一个 Client 的会话里。

### 3.1 每个 Client 与一个 Server 建立 1:1 会话

官方定义写得很明确：

> "A host application creates and manages multiple clients, with each client
> having a 1:1 relationship with a particular server."

这里的 1:1 指一条 Client-Server 连接。Server 进程或服务本身可以被多个 Client 连接，远程 Server 可能同时服务很多 Host 的 Client。

| 关系 | 数量 |
| --- | --- |
| Host → Client | 1:N |
| Client → Server | 1:1 |
| Server → Client | 1:N，远程 Server 常见 |

本地 stdio Server 通常只服务一个 Client，因为 Host 为它启动一个子进程；远程 Streamable HTTP Server 通常服务多个 Client。

### 3.2 拓扑图

```mermaid
flowchart TB
    subgraph HOST["Host：AI 应用进程"]
        H["Host 协调器"]
        C1["Client 1"]
        C2["Client 2"]
        C3["Client 3"]
        H --> C1
        H --> C2
        H --> C3
    end
    S1["Server A<br/>本地 stdio"]
    S2["Server B<br/>本地 stdio"]
    S3["Server C<br/>远程 Streamable HTTP"]
    C1 ---|"1:1"| S1
    C2 ---|"1:1"| S2
    C3 ---|"1:1"| S3
```

图中 Client 1 与 Server A 是 1:1，Client 3 与远程 Server C 也是 1:1。Server C 同时还可以被其他 Host 的 Client 连接。Host 是唯一能同时看到多条连接的地方。

## 四、Host 的职责

官方架构文档给 Host 列了六项职责。逐项拆开，能看出 Host 为什么是安全与编排的中心。

**创建与管理 Client，控制连接权限与生命周期**

Host 决定启动哪些 Server、何时建立连接、何时关闭。stdio 场景下，Host 往往负责拉起子进程；远程场景下，Host 负责保存端点与凭据，按配置建立连接。

生命周期包括启动、初始化、运行、关闭与异常重启。Client 自身通常只负责一条连接，跨连接的策略由 Host 决定。

**执行安全策略与用户授权**

Host 是用户授权的落点。工具调用前是否弹确认框、资源是否允许读取、某个 Server 能否访问网络或文件系统，这些策略由 Host 执行。

规范把安全原则放在 Host 侧：用户必须明确同意数据访问与操作；Host 在把用户数据暴露给 Server 前必须获得同意；调用工具前必须获得用户同意。

Host 还负责 OAuth 流程中的用户交互与令牌管理。远程 Server 的访问令牌通常由 Host 的凭据存储管理，Client 在请求中携带。

**集成 LLM，协调 sampling**

Host 持有模型访问能力。它把 Server 暴露的工具定义整理成模型可用的工具列表，接收模型的调用意图，再路由给对应 Client。

Sampling 是反向链路：Server 需要 LLM 补全时，向 Client 发 `sampling/createMessage`，Client 转给 Host，Host 调用模型并把结果送回。是否允许 sampling、用哪个模型、是否让用户确认，由 Host 决定。

2026-07-28 版把 Sampling 列入弃用，新的实现建议直接集成 LLM 提供方 API。阅读旧 Server 时仍会遇到这条链路。

### 4.1 跨 Client 聚合上下文

每个 Server 只看到自己需要的信息。Host 负责把多个 Client 的结果汇总成模型上下文：文件 Server 的内容、数据库 Server 的查询结果、搜索 Server 的摘要，都在 Host 侧合并。

这也是设计原则「Server 看不到完整对话，也看不到其他 Server」的落地方式。跨 Server 的交互由 Host 控制，Server 之间没有直接通道。

| 职责 | 具体动作 | 典型失败 |
| --- | --- | --- |
| 连接管理 | 创建与关闭 Client，启动本地 Server | Server 泄漏、僵尸进程 |
| 权限与生命周期 | 决定哪些 Server 可用、何时断开 | 越权连接、连接未回收 |
| 安全策略 | 工具确认、资源访问控制、沙箱 | 未授权数据外泄 |
| 用户授权 | OAuth、同意对话框、凭据存储 | 令牌泄漏、混淆代理 |
| LLM 集成 | 工具定义注入、调用路由、sampling | 工具结果错配 |
| 上下文聚合 | 合并多 Server 结果、裁剪上下文 | 上下文污染、超限 |

## 五、Client 的职责

**每个 Server 一个有状态会话**

官方定义：Client 为每个 Server 建立一个有状态会话（stateful session）。2025-11-25 版里，Client 与 Server 通过 `initialize` 建立会话，协商协议版本与能力；会话期间双方按协商结果通信。

有状态意味着 Client 要保存协议版本、Server 能力、自己声明的能力、订阅状态与进行中的请求 ID。

2026-07-28 版移除了协议级会话，Client 不再依赖 `initialize` 握手；每个请求在 `_meta` 中自带版本与能力。这里的「有状态」只适用于 2025-11-25 一代。

### 5.1 能力协商

Client 在 `initialize` 请求中发送 `protocolVersion`、`capabilities`、`clientInfo`；Server 返回自己支持的 `protocolVersion`、`capabilities`、`serverInfo`。双方只能使用协商成功的能力。

下面是一组按 2025-11-25 规范简化的报文：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-11-25",
    "capabilities": {
      "roots": { "listChanged": true },
      "sampling": {},
      "elicitation": { "form": {}, "url": {} }
    },
    "clientInfo": {
      "name": "ExampleClient",
      "version": "1.0.0"
    }
  }
}
```

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "protocolVersion": "2025-11-25",
    "capabilities": {
      "tools": { "listChanged": true },
      "resources": { "subscribe": true, "listChanged": true },
      "prompts": { "listChanged": true }
    },
    "serverInfo": {
      "name": "ExampleServer",
      "version": "1.0.0"
    }
  }
}
```

例如 Client 没有声明 sampling，Server 就不能发 `sampling/createMessage`；Server 没有声明 tools，Client 就不应发 `tools/call`。

能力协商把可选功能变成会话内可验证的契约，避免双方对支持范围做假设。

**双向路由、订阅与通知**

Client 的职责超出 HTTP 封装范围。它要处理两个方向的消息：

- Client 到 Server：`tools/call`、`resources/read` 等请求，以及取消、进度等通知；
- Server 到 Client：`sampling/createMessage`、`elicitation/create`、`roots/list` 等反向请求，以及资源变更、工具列表变更等通知。

Client 负责把 Server 的请求转给 Host 的对应处理逻辑，把 Host 的响应送回 Server；同时维护订阅，把资源变更、工具列表变更通知给 Host。

在 2025-11-25 中，资源订阅用 `resources/subscribe`；2026-07-28 改成 `subscriptions/listen` 长连接流。

### 5.2 安全边界

官方定义：Client 维护 Server 之间的安全边界。

每个 Client 只连一个 Server，Server A 的会话里看不到 Server B 的请求、响应或上下文。这条边界靠 Host 的架构保证：Host 为每个 Server 创建独立 Client，不把其他 Server 的数据注入当前会话。

Client 自身还要校验消息来源、处理超时与取消、避免把凭据发给错误的 Server。

| 职责 | 具体动作 |
| --- | --- |
| 会话管理 | `initialize`、版本协商、关闭 |
| 能力交换 | 声明 Client 能力，记录 Server 能力 |
| 双向路由 | 转发请求、响应、通知、反向请求 |
| 订阅 | `resources/subscribe` 或 `subscriptions/listen` |
| 安全边界 | 每 Server 独立会话，隔离上下文与凭据 |

## 六、Server 的职责

**暴露三原语**

Server 通过 resources、tools、prompts 暴露能力。三者的控制方不同：

| 原语 | 用途 | 方法 | 控制方 |
| --- | --- | --- | --- |
| Resources | 上下文与数据 | `resources/list`、`resources/read` | 应用 |
| Prompts | 模板化消息与工作流 | `prompts/list`、`prompts/get` | 用户 |
| Tools | 可执行函数 | `tools/list`、`tools/call` | 模型 |

一个 Server 可以只暴露一种原语，也可以同时暴露多种。能力必须在 `initialize` 响应中声明。

**独立运行与聚焦职责**

官方定义：Server 独立运行，职责聚焦。

一个 Server 聚焦一个领域：文件系统、数据库、GitHub、Sentry、浏览器。聚焦带来可组合性：Host 可以同时连多个 Server，把不同领域的能力拼成一个工作流。Server 之间不需要互相知道对方存在。

**可以请求 sampling**

Server 可以通过 Client 请求 LLM 补全，这样 Server 不需要内置模型 SDK，也不需要持有模型凭据。

这条链路适合「Server 需要模型判断，但模型访问权在 Host」的场景。2026-07-28 版弃用 Sampling，新实现应直接调用 LLM 提供方 API；存量的 2025-11-25 Server 仍可能使用 `sampling/createMessage`。

**本地进程或远程服务**

官方定义明确：Server 可以是本地进程，也可以是远程服务。Server 的本质是提供上下文的程序，运行位置不改变角色。

本地 Server 常用 stdio，远程 Server 常用 Streamable HTTP。传输方式影响部署、鉴权与生命周期，不影响三原语的语义。

## 七、本地部署与远程部署

**本地 stdio：通常一个 Client 一个进程**

本地 stdio Server 由 Host 作为子进程启动，通过标准输入输出交换 JSON-RPC 消息。它通常只服务一个 Client，因为进程实例与连接一一对应。

优点是没有网络开销，凭据可以从环境变量读取，适合访问本机文件与开发工具。代价是 Server 的生命周期绑在 Host 上；进程崩溃、编码问题、stderr 日志处理都需要 Host 或 SDK 处理。

**远程 Streamable HTTP：一个 Server 服务多个 Client**

远程 Server 通过 HTTP 暴露端点，Client 用 POST 发送消息，需要流式响应时使用 SSE。一个远程 Server 通常同时服务多个 Client。

远程部署要处理鉴权、租户隔离、限流、可观测性与会话管理。2025-11-25 版用 `Mcp-Session-Id` 维持会话；2026-07-28 版移除会话头，按无状态请求处理。

### 7.1 两个具体例子

| 场景 | 部署 | 角色关系 |
| --- | --- | --- |
| Claude Desktop 加 filesystem Server | 本地 stdio | Claude Desktop 是 Host；它为 filesystem Server 创建一个 Client；Server 是同一台机器上的子进程 |
| VS Code 加 Sentry MCP Server | 远程 Streamable HTTP | VS Code 是 Host；它为 Sentry Server 创建一个 Client；Sentry Server 运行在 Sentry 平台，服务多个客户端 |

Claude Desktop 启动 filesystem Server 时，Server 与 Host 同机运行，使用 stdio。Sentry Server 运行在 Sentry 平台，使用 Streamable HTTP。

如果 VS Code 同时连本地 filesystem Server，它会再创建一个 Client；两个 Client 各自与自己的 Server 保持 1:1。

| 维度 | 本地 stdio | 远程 Streamable HTTP |
| --- | --- | --- |
| 运行位置 | 同机子进程 | 远端服务 |
| 连接数 | 通常一个 Client | 多个 Client |
| 鉴权 | 环境变量与本机权限 | OAuth 2.1 等 HTTP 鉴权 |
| 生命周期 | Host 管理子进程 | 服务端独立运维 |
| 典型 Server | filesystem、git | Sentry、云端 SaaS |

## 八、一条消息的旅程

### 8.1 正向：用户请求到工具结果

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
    H->>U: 展示调用并请求授权
    U-->>H: 同意
    H->>C: 路由到对应 Client
    C->>S: tools/call
    S-->>C: 工具结果
    C-->>H: 结果
    H->>L: 工具结果
    L-->>H: 最终回答
    H-->>U: 回答
```

这条链路可以拆成五步：

1. Host 收到用户请求，准备模型上下文与工具定义；
2. 模型返回工具调用意图；
3. Host 做授权与路由，找到对应 Client；
4. Client 发 `tools/call`，Server 执行；
5. 结果沿原路返回，Host 交给模型生成最终回答。

Host 可能在这一步插入用户确认。规范建议对敏感操作保留人工确认。

### 8.2 反向：sampling 请求怎么走

```mermaid
sequenceDiagram
    autonumber
    participant S as MCP Server
    participant C as MCP Client
    participant H as Host
    participant U as 用户
    participant L as LLM

    S->>C: sampling/createMessage
    C->>H: 转发采样请求
    H->>U: 请求确认
    U-->>H: 同意
    H->>L: 调用模型
    L-->>H: 生成结果
    H-->>C: 返回结果
    C-->>S: 返回结果
```

反向链路里，Server 是请求发起方，Client 负责转给 Host，Host 决定是否调用模型、用哪个模型、是否让用户确认。

2026-07-28 版把这类 Server 发起的请求改成 Multi Round-Trip Requests：Server 在响应里返回 `InputRequiredResult`，Client 收集输入后重试原请求。Sampling 本身已弃用。

**状态放在哪里**

| 状态 | 存放位置 | 说明 |
| --- | --- | --- |
| 完整对话历史 | Host | Server 看不到 |
| 协议版本与能力 | Client 会话（2025-11-25） | 2026-07-28 改为每请求 `_meta` |
| Server 内部数据 | Server | 例如数据库连接、缓存 |
| 用户授权与凭据 | Host | Client 按需使用 |

这张表解释了为什么 Server 可以很简单：复杂的状态与编排留在 Host。

## 九、常见误解澄清

**Client 不等于用户**

用户面对的是 Host。Client 是 Host 内部对象，用户通常看不到它。一个 Host 可能同时创建多个 Client，用户只感知到一个应用界面。

把 Client 当成用户，会导致在 Client 层做本应属于 Host 的授权与 UI 决策。

**Server 不必须远程**

官方架构文档写得很清楚：

> "MCP server refers to the program that serves context data, regardless of
> where it runs."

本地 stdio Server 与远程 Streamable HTTP Server 都是 Server。判断角色看它是否提供上下文与能力，不看它跑在本机还是云端。

**Host 通常就是 AI 应用本体**

官方文档把 Host 描述为 AI application，例如 Claude Code、Claude Desktop。用户安装、配置、使用的就是 Host。

在 IDE 里，VS Code 是 Host；在聊天产品里，聊天应用是 Host；在自研 Agent 平台里，平台进程是 Host。

**误解对照表**

| 误解 | 实际 |
| --- | --- |
| Client 就是用户 | 用户操作 Host，Client 是协议连接器 |
| Server 必须部署在远程 | Server 可以是本地子进程 |
| Host 就是 MCP Server | Host 是 AI 应用，Server 是能力提供方 |
| 一个 Client 可以连多个 Server | Client 与 Server 是 1:1 |
| Server 能看到完整对话 | Server 只看到 Host 提供的必要上下文 |

## 十、小结

- Host 是 AI 应用本体与协调器，负责 Client 生命周期、权限、安全、用户授权、LLM 集成与上下文聚合；
- Client 由 Host 创建，每个 Client 与一个 Server 建立 1:1 会话，负责能力协商、双向路由、订阅与隔离；
- Server 提供 resources、tools、prompts，独立运行，可以是本地进程或远程服务；
- 本地 stdio Server 通常服务一个 Client，远程 Streamable HTTP Server 通常服务多个 Client；
- 一条消息从用户到 Host、Client、Server 再返回，sampling 走反向链路；
- 2026-07-28 版移除协议级会话与 `initialize` 握手，Client 的会话职责随之变化，阅读旧代码时先确认版本；
- 分清三个角色，才能判断代码写在哪一层、状态放在哪里、安全边界画在哪里。
