# 附录：参考链接与协议规范索引

这份附录把专栏里反复用到的官方入口、版本差异、方法名、通知、能力字段、错误码和数据模型收在一处，方便写作、评审和排错时快速查表。正文的基准版本是 2025-11-25，2026-07-28 的变化单独标注；两代协议并存时，先看版本列，再看方法或字段。完整的版本差异与迁移清单见[版本演进](/mcp/versions)。

表中的 URL 均指向官方站点或官方仓库。规范页面提供 `.md` 版本，抓取和引用时优先用 `.md`，避免被页面导航干扰。

## 一、官方资源索引

| 资源 | 地址 | 用途 |
| --- | --- | --- |
| 官方网站 | [modelcontextprotocol.io](https://modelcontextprotocol.io/) | 文档、规范、示例与社区入口 |
| 规范目录 | [specification](https://modelcontextprotocol.io/specification/) | 按日期列出的全部协议 revision |
| 文档索引 | [llms.txt](https://modelcontextprotocol.io/llms.txt) | 官方给抓取工具准备的页面清单，含各版本文档与 SEP 链接 |
| 文档中心 | [docs](https://modelcontextprotocol.io/docs/) | 按版本组织的指南与教程 |
| 2025-11-25 文档入口 | [docs/2025-11-25](https://modelcontextprotocol.io/docs/2025-11-25/getting-started/intro.md) | 本专栏主体对应的文档代际 |
| 2026-07-28 文档入口 | [docs/2026-07-28](https://modelcontextprotocol.io/docs/2026-07-28/getting-started/intro.md) | 最新无状态化代际的文档 |
| 官方 Registry | [registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io/) | server 元数据目录与检索 API |
| Registry 文档 | [registry 文档](https://modelcontextprotocol.io/registry/) | 发布、认证、版本与审核规则 |
| 官方服务器仓库 | [modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers) | 参考服务器与官方集成索引 |
| 归档服务器仓库 | [modelcontextprotocol/servers-archived](https://github.com/modelcontextprotocol/servers-archived) | 停止维护的历史实现 |
| Inspector 文档 | [tools/inspector](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector.md) | Web、CLI、TUI 三种调试客户端 |
| Inspector 仓库 | [modelcontextprotocol/inspector](https://github.com/modelcontextprotocol/inspector) | 源码、issue 与发布记录 |
| SDK 列表 | [docs/sdk](https://modelcontextprotocol.io/docs/2026-07-28/sdk.md) | 各语言官方 SDK 与 Tier 说明 |
| 安全最佳实践 | [security_best_practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices.md) | 攻击面、威胁模型与实现要求 |
| 授权教程 | [authorization](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/authorization.md) | OAuth 2.1 与资源服务器发现 |
| 路线图 | [development/roadmap](https://modelcontextprotocol.io/development/roadmap) | 下一版规范的优先方向 |
| SEP 索引 | [seps/index](https://modelcontextprotocol.io/seps/index.md) | 全部 Specification Enhancement Proposal |
| SEP 指南 | [sep-guidelines](https://modelcontextprotocol.io/community/sep-guidelines.md) | 提案流程、状态与评审规则 |
| 官方示例 | [examples](https://modelcontextprotocol.io/examples.md) | 示例 server 与客户端实现清单 |
| 一致性测试 | [modelcontextprotocol/conformance](https://github.com/modelcontextprotocol/conformance) | 协议一致性测试套件 |
| 规范源码仓库 | [modelcontextprotocol/modelcontextprotocol](https://github.com/modelcontextprotocol/modelcontextprotocol) | schema 与规范文本的 source of truth |
| 扩展总览 | [extensions/overview](https://modelcontextprotocol.io/extensions/overview.md) | 2026-07-28 引入的扩展机制 |
| Tasks 扩展 | [modelcontextprotocol/ext-tasks](https://github.com/modelcontextprotocol/ext-tasks) | 2026 tasks 扩展的规范与实现 |
| 弃用特性登记表 | [deprecated](https://modelcontextprotocol.io/specification/2026-07-28/deprecated.md) | Active、Deprecated、Removed 状态与时间窗 |

## 二、规范版本时间线

MCP 用日期字符串标识 revision，版本序列如下。每版的规范入口固定在 `specification/<版本>/`，changelog 记录相对上一版的增删。

| 版本 | 关键变化 | 规范 | changelog |
| --- | --- | --- | --- |
| 2024-11-05 | 首个 revision，确立 `initialize` 握手、stdio 与 HTTP+SSE、三原语与基础错误模型 | [2024-11-05](https://modelcontextprotocol.io/specification/2024-11-05/) | 无独立 changelog；变更见 [2025-03-26 changelog](https://modelcontextprotocol.io/specification/2025-03-26/changelog.md) |
| 2025-03-26 | 增加 OAuth 2.1 授权框架、Streamable HTTP、JSON-RPC batch、工具注解、音频内容与 `completions` 能力位 | [2025-03-26](https://modelcontextprotocol.io/specification/2025-03-26/) | [changelog](https://modelcontextprotocol.io/specification/2025-03-26/changelog.md) |
| 2025-06-18 | 移除 batch；加入结构化工具输出、elicitation、resource links；要求 HTTP 后续请求带 `MCP-Protocol-Version` | [2025-06-18](https://modelcontextprotocol.io/specification/2025-06-18/) | [changelog](https://modelcontextprotocol.io/specification/2025-06-18/changelog.md) |
| 2025-11-25 | 加入 icons、URL 模式 elicitation、sampling 工具调用、实验性 tasks；JSON Schema 2020-12 成为默认方言 | [2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/) | [changelog](https://modelcontextprotocol.io/specification/2025-11-25/changelog.md) |
| 2026-07-28 | 无状态化，删除 `initialize`、`ping` 与协议级会话；加入 `server/discover`、MRTR、`resultType`、`subscriptions/listen` 与扩展机制 | [2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/) | [changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog.md) |

### 2.1 2024-11-05

第一个 revision 定义了专栏前几篇讲的基础结构：JSON-RPC 2.0 报文、`initialize` 与 `notifications/initialized` 生命周期、stdio 与 HTTP+SSE 两条传输、tools/resources/prompts 三原语，以及 `ping`、`logging`、`sampling`、`roots`。HTTP+SSE 后来被 Streamable HTTP 取代，2026-07-28 又把 HTTP+SSE 正式列入 Deprecated。

该版本没有独立的 changelog 页面，`specification/2024-11-05/changelog.md` 返回 404。要看它之后改了什么，读 2025-03-26 的 changelog 即可，那份文档明确以 2024-11-05 为比较基线。

### 2.2 2025-03-26

这一版把远程传输从 HTTP+SSE 换成 Streamable HTTP，并引入 OAuth 2.1 授权框架。JSON-RPC batch、工具注解（`readOnlyHint`、`destructiveHint` 等）、音频内容块和 `completions` 能力位也在这版出现。

规范同时补了 `ProgressNotification.message`，让进度通知可以带人类可读的状态说明。Streamable HTTP 的会话头 `Mcp-Session-Id` 属于这一代及后续 2025 版本，2026-07-28 已删除。

### 2.3 2025-06-18

这一版移除了 JSON-RPC batch，加入结构化工具输出（`outputSchema` 与 `structuredContent`）、elicitation、resource links，并把 MCP server 明确归类为 OAuth Resource Server。客户端被要求实现 RFC 8707 的 Resource Indicators，HTTP 后续请求必须携带协商出的 `MCP-Protocol-Version` 头。

安全章节也在这一版扩充，新增独立的 security best practices 页面。专栏里 [协议报文](/mcp/protocol-messages) 与 [安全](/mcp/security) 两篇的不少细节来自这里。

### 2.4 2025-11-25

这一版增加了 icons 元数据、URL 模式 elicitation、sampling 的工具调用参数，以及实验性的 tasks。授权侧补了 OpenID Connect Discovery、增量 scope 同意和 Client ID Metadata Documents；schema 侧把 JSON Schema 2020-12 设为默认方言，并给 `name` 之外的展示名补了 `title`。

tasks 在这一版仍是核心协议里的实验能力，提供 `tasks/get`、`tasks/result`、`tasks/list`、`tasks/cancel` 与 `notifications/tasks/status`。2026-07-28 把它移出核心，改成 `io.modelcontextprotocol/tasks` 扩展；扩展保留 `tasks/get` 与 `tasks/cancel`，新增 `tasks/update`，移除阻塞式的 `tasks/result` 和 `tasks/list`。

### 2.5 2026-07-28

这一版把 MCP 改成无状态协议：删除 `initialize`、`notifications/initialized`、`ping`、`logging/setLevel` 与 `Mcp-Session-Id`，每个请求在 `params._meta` 里携带协议版本与客户端能力。服务端必须实现 `server/discover`，用它公布支持的版本、能力与身份。

服务端发起的 `roots/list`、`sampling/createMessage`、`elicitation/create` 改为通过 Multi Round-Trip Requests（MRTR）嵌入 `InputRequiredResult`，所有结果新增 `resultType`。资源订阅与列表变更统一到 `subscriptions/listen`。HTTP+SSE 进入 Deprecated，roots、sampling、logging 也进入弃用窗口。扩展通过 `extensions` 字段协商，tasks 是首批官方扩展之一。

## 三、方法名总表

表中方法名一律用规范拼写。代码里常见的 `callTools`、`readResource` 之类是 SDK 或业务层命名，抓包和日志过滤应以本表为准。方向列里的 C→S 表示客户端发往服务端，S→C 表示服务端发往客户端；tasks 相关方法在 2025 版可能双向出现，因为任务增强请求可以由任一方发起。

### 3.1 生命周期与发现

| 方法 | 方向 | 能力依赖 | 版本状态 |
| --- | --- | --- | --- |
| `initialize` | C→S | 无（核心） | 2024-11-05 起；2026-07-28 移除 |
| `notifications/initialized` | C→S | 无（核心） | 2024-11-05 起；2026-07-28 移除 |
| `ping` | 双向 | 无（核心） | 2024-11-05 起；2026-07-28 移除 |
| `server/discover` | C→S | 无（服务端 MUST 实现） | 2026-07-28 新增 |

### 3.2 Tools、Resources 与 Prompts

| 方法 | 方向 | 能力依赖 | 版本状态 |
| --- | --- | --- | --- |
| `tools/list` | C→S | server `tools` | 全版本 |
| `tools/call` | C→S | server `tools` | 全版本；2026 可返回 `input_required` |
| `resources/list` | C→S | server `resources` | 全版本 |
| `resources/templates/list` | C→S | server `resources` | 全版本 |
| `resources/read` | C→S | server `resources` | 全版本；2026 可返回 `input_required` |
| `resources/subscribe` | C→S | server `resources.subscribe` | 2024-11-05 起；2026-07-28 移除 |
| `resources/unsubscribe` | C→S | server `resources.subscribe` | 2024-11-05 起；2026-07-28 移除 |
| `prompts/list` | C→S | server `prompts` | 全版本 |
| `prompts/get` | C→S | server `prompts` | 全版本；2026 可返回 `input_required` |

### 3.3 补全、日志与客户端反向能力

| 方法 | 方向 | 能力依赖 | 版本状态 |
| --- | --- | --- | --- |
| `completion/complete` | C→S | server `completions`（能力位 2025-03-26 起） | 2024-11-05 起有方法 |
| `logging/setLevel` | C→S | server `logging` | 2024-11-05 起；2026-07-28 移除 |
| `sampling/createMessage` | S→C | client `sampling` | 2024-11-05 起；2026 Deprecated，经 MRTR 传递 |
| `roots/list` | S→C | client `roots` | 2024-11-05 起；2026 Deprecated，经 MRTR 传递 |
| `elicitation/create` | S→C | client `elicitation` | 2025-06-18 起；2026 经 MRTR 传递 |

### 3.4 Tasks 与订阅

| 方法 | 方向 | 能力依赖 | 版本状态 |
| --- | --- | --- | --- |
| `tasks/get` | 2025 双向；2026 C→S | `tasks` / `io.modelcontextprotocol/tasks` | 2025-11-25 实验性；2026 扩展沿用 |
| `tasks/result` | 2025 双向 | `tasks` | 2025-11-25 实验性；2026 扩展移除 |
| `tasks/list` | 2025 双向 | `tasks.list` | 2025-11-25 实验性；2026 扩展移除 |
| `tasks/cancel` | 2025 双向；2026 C→S | `tasks.cancel` / tasks 扩展 | 2025-11-25 实验性；2026 扩展沿用 |
| `tasks/update` | C→S | tasks 扩展 | 2026-07-28 扩展新增 |
| `subscriptions/listen` | C→S | 无（按请求的 `notifications` 过滤器订阅） | 2026-07-28 新增 |

`tasks/update` 不在最初的任务书清单里，它属于 2026 tasks 扩展的输入回传方法，和 `tasks/result` 的移除配套出现。写 2026 客户端时，任务进入 `input_required` 后要用 `tasks/get` 取 `inputRequests`，再用 `tasks/update` 提交 `inputResponses`。

2026 的 `subscriptions/listen` 没有独立的能力位，客户端在请求的 `notifications` 对象里逐项选择要接收的通知类型。服务端只发被显式请求的类型，并在流的第一条消息用 `notifications/subscriptions/acknowledged` 确认实际接受的子集。

## 四、通知总表

通知没有 `id`，接收方不能回复。列表变更类通知在 2025 版依赖 `listChanged` 子能力，在 2026 版依赖 `subscriptions/listen` 的显式订阅；这一点在表格最后一列单独说明。

| 通知 | 方向 | 触发条件 | 版本状态 |
| --- | --- | --- | --- |
| `notifications/initialized` | C→S | `initialize` 成功后客户端宣告就绪 | 2024-11-05 起；2026-07-28 移除 |
| `notifications/tools/list_changed` | S→C | 工具列表变化，需 `tools.listChanged` | 2025 版直接发送；2026 需先订阅 `toolsListChanged` |
| `notifications/prompts/list_changed` | S→C | 提示词列表变化，需 `prompts.listChanged` | 2025 版直接发送；2026 需先订阅 `promptsListChanged` |
| `notifications/resources/list_changed` | S→C | 资源列表变化，需 `resources.listChanged` | 2025 版直接发送；2026 需先订阅 `resourcesListChanged` |
| `notifications/resources/updated` | S→C | 已订阅 URI 的内容变化，需 `resources.subscribe` | 2025 用 `resources/subscribe`；2026 用 `resourceSubscriptions` |
| `notifications/progress` | 双向 | 请求的 `_meta.progressToken` 有效且操作进行中 | 全版本；2026 走所属请求的响应流 |
| `notifications/cancelled` | 双向 | 取消同方向的在途请求 | 全版本；2026 HTTP 改为关闭流，stdio 仍用通知 |
| `notifications/message` | S→C | 服务端产生日志，需 `logging` 能力 | 2025 版常用；2026 仅请求带 `_meta.logLevel` 时发送 |
| `notifications/roots/list_changed` | C→S | roots 变化，需 `roots.listChanged` | 2024-11-05 起；2026-07-28 移除 |
| `notifications/tasks/status` | 双向 | 任务状态变化，需 `tasks` | 2025-11-25 实验性；2026 核心移除 |
| `notifications/elicitation/complete` | S→C | URL 模式 elicitation 完成，需 `elicitation.url` | 2025-11-25 起；2026-07-28 移除 |
| `notifications/subscriptions/acknowledged` | S→C | `subscriptions/listen` 建立后服务端确认订阅子集 | 2026-07-28 新增 |
| `notifications/tasks` | S→C | tasks 扩展中的任务状态变化 | 2026-07-28 扩展新增 |

`notifications/subscriptions/acknowledged` 是 2026 版订阅流的第一条消息，`_meta` 里带 `io.modelcontextprotocol/subscriptionId`。同一订阅流上的后续通知也带这个字段，stdio 上客户端靠它把通知分派到对应的 `subscriptions/listen` 请求。

## 五、能力声明字段总表

能力在 2025 版通过 `initialize` 交换，在 2026 版通过每请求 `_meta` 的 `io.modelcontextprotocol/clientCapabilities` 与服务端 `server/discover` 的结果交换。省略某个字段表示不支持对应能力。

### 5.1 ClientCapabilities

| 字段 | 子字段或形状 | 含义 | 版本状态 |
| --- | --- | --- | --- |
| `roots` | `{ "listChanged": boolean }`；2026 为 `{}` | 客户端能提供文件系统根目录列表 | 2024-11-05 起；2026 Deprecated |
| `sampling` | `{ "context": {}, "tools": {} }` | 客户端支持服务端发起的 LLM 采样 | 2024-11-05 起；2026 Deprecated，经 MRTR |
| `elicitation` | `{ "form": {}, "url": {} }` | 客户端支持服务端请求用户补充信息 | 2025-06-18 起；`url` 于 2025-11-25 加入；2026 经 MRTR |
| `tasks` | `{ "list": {}, "cancel": {}, "requests": { "sampling": { "createMessage": {} }, "elicitation": { "create": {} } } }` | 客户端支持任务增强请求 | 2025-11-25 实验性；2026 迁到 `extensions` |
| `experimental` | `{ [key: string]: object }` | 非标准实验能力 | 全版本 |
| `extensions` | `{ [key: string]: object }` | 官方扩展协商，键必须带前缀 | 2026-07-28 新增 |

### 5.2 ServerCapabilities

| 字段 | 子字段或形状 | 含义 | 版本状态 |
| --- | --- | --- | --- |
| `prompts` | `{ "listChanged": boolean }` | 提供提示词模板 | 2024-11-05 起 |
| `resources` | `{ "subscribe": boolean, "listChanged": boolean }` | 提供可读资源 | 2024-11-05 起；2026 的 `subscribe` 对应 `subscriptions/listen` 的 `resourceSubscriptions` |
| `tools` | `{ "listChanged": boolean }` | 暴露可调用工具 | 2024-11-05 起 |
| `logging` | `{}` | 发送结构化日志 | 2024-11-05 起；2026 Deprecated |
| `completions` | `{}` | 支持参数自动补全 | 2025-03-26 起 |
| `tasks` | `{ "list": {}, "cancel": {}, "requests": { "tools": { "call": {} } } }` | 支持任务增强的服务端请求 | 2025-11-25 实验性；2026 迁到 `extensions` |
| `experimental` | `{ [key: string]: object }` | 非标准实验能力 | 全版本 |
| `extensions` | `{ [key: string]: object }` | 官方扩展协商，键必须带前缀 | 2026-07-28 新增 |

2026 版的 ClientCapabilities 核心 schema 不再有 `tasks` 字段，tasks 改由 `extensions["io.modelcontextprotocol/tasks"]` 声明。读 2025 与 2026 的配置时，先确认 `tasks` 出现在顶层还是 `extensions` 里。

## 六、错误码总表

MCP 沿用 JSON-RPC 2.0 的标准错误码，并在服务器错误保留区里分配自己的码。2026-07-28 重新划分了 `-32000` 到 `-32099`，新旧实现的适用范围要分开看。

| 码 | 名称 | 来源与含义 | 版本适用范围 |
| --- | --- | --- | --- |
| `-32700` | Parse error | JSON-RPC 2.0，内容无法解析为 JSON | 全版本 |
| `-32600` | Invalid Request | JSON-RPC 2.0，JSON 合法但不符合请求结构 | 全版本 |
| `-32601` | Method not found | JSON-RPC 2.0，方法不存在 | 全版本 |
| `-32602` | Invalid params | JSON-RPC 2.0，参数结构或取值不合法；2026 起资源不存在也用它 | 全版本；资源语义 2026 起 |
| `-32603` | Internal error | JSON-RPC 2.0，服务端内部故障 | 全版本 |
| `-32002` | Resource not found | MCP 资源规范，资源 URI 不存在（[2024-11-05 资源页](https://modelcontextprotocol.io/specification/2024-11-05/server/resources.md#error-handling)） | 2024-11-05 至 2025-11-25；2026 新实现不得发送，客户端仍应接受旧服务端的该码 |
| `-32042` | URLElicitationRequiredError | 需要先完成 URL 模式 elicitation | 2025-11-25 专用；2026 新实现不得发送 |
| `-32020` | HeaderMismatch | HTTP 头与请求 body 中的版本或方法信息不一致 | 2026-07-28 新增 |
| `-32021` | MissingRequiredClientCapability | 请求依赖的客户端能力未声明，`data.requiredCapabilities` 列出缺失项 | 2026-07-28 新增 |
| `-32022` | UnsupportedProtocolVersion | 请求的协议版本不受支持 | 2026-07-28 新增 |
| `-32000`～`-32019` | Legacy implementation-defined | 2026 版划为历史遗留区，新代码不得再分配 | 2026 版的分配口径 |
| `-32020`～`-32099` | MCP specification reserved | 2026 版保留给 MCP 规范，实现不得发送未定义的码 | 2026 版的分配口径 |

`-32002` 与 `-32042` 都落在 JSON-RPC 保留给实现的区间内，MCP 在不同版本里给它们分配了固定含义。应用自定义错误码应避开这两个值，放到 `-32768` 到 `-32000` 之外。

2026 版把资源不存在的错误统一到 `-32602`，与参数错误对齐。服务端不得再对不存在的资源返回空的 `contents` 数组，空数组无法区分“资源存在但没有内容”和“资源不存在”。客户端处理旧服务端时，仍要把 `-32002` 当作资源不存在。

一个 2026 版的版本错误响应如下，`data.supported` 与 `data.requested` 是规范示例里的补充信息：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "error": {
    "code": -32022,
    "message": "Unsupported protocol version",
    "data": {
      "supported": ["2026-07-28", "2025-11-25"],
      "requested": "1900-01-01"
    }
  }
}
```

HTTP 传输下，缺少必填 `_meta` 字段返回 `-32602` 且状态码为 400；HTTP 头与 body 不一致返回 `-32020`；请求依赖未声明的客户端能力返回 `-32021`。这三类错误的响应体仍是标准 JSON-RPC 错误对象。

## 七、核心数据模型速查表

以下字段取自 2025-11-25 schema，2026 有增删的地方在表后注明。只列主要字段，`_meta` 与 `icons` 的结构在正文对应篇目展开。

### 7.1 Tool

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `name` | 是 | 工具唯一标识，模型调用时用它匹配 |
| `title` | 否 | 展示名，优先级高于 `annotations.title` |
| `description` | 否 | 给模型看的用途说明 |
| `inputSchema` | 是 | 参数 JSON Schema，根节点必须是 object |
| `outputSchema` | 否 | 结构化输出的 JSON Schema |
| `annotations` | 否 | `readOnlyHint`、`destructiveHint`、`idempotentHint`、`openWorldHint`、`title` |
| `execution` | 否 | 2025-11-25 的任务执行提示，如 `taskSupport`；2026 核心 schema 移除 |
| `icons` | 否 | UI 图标数组 |
| `_meta` | 否 | 实现方自定义元数据 |

### 7.2 Resource 与 ResourceTemplate

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `uri` | 是 | 资源唯一标识，按 URI 语法解析 |
| `name` | 是 | 程序化名称 |
| `title` | 否 | 展示名 |
| `description` | 否 | 资源说明 |
| `mimeType` | 否 | 内容类型 |
| `size` | 否 | 原始内容字节数 |
| `icons` | 否 | UI 图标数组 |
| `annotations` | 否 | `audience`、`priority`、`lastModified` |
| `_meta` | 否 | 实现方自定义元数据 |

`ResourceTemplate` 把 `uri` 换成 `uriTemplate`，其余字段基本一致。`uriTemplate` 遵循 RFC 6570，模板本身不能直接读取，必须先展开成具体 URI。

### 7.3 Prompt

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `name` | 是 | 模板唯一标识，`prompts/get` 用它定位 |
| `title` | 否 | 展示名 |
| `description` | 否 | 模板说明 |
| `arguments` | 否 | `PromptArgument` 数组 |
| `icons` | 否 | UI 图标数组 |
| `_meta` | 否 | 实现方自定义元数据 |

`PromptArgument` 的字段是 `name`（必填）、`title`、`description`、`required`。`arguments` 省略表示无参模板，`prompts/get` 的参数值统一是字符串。

### 7.4 CallToolResult 与 ContentBlock

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `content` | 是 | 非结构化结果，`ContentBlock` 数组 |
| `structuredContent` | 否 | 结构化结果，形状由 `outputSchema` 描述 |
| `isError` | 否 | 工具执行失败时为 `true`，缺省按 `false` 处理 |
| `_meta` | 否 | 结果附加元数据 |
| `resultType` | 2026 是 | 2026 起所有结果必须带，普通结果取 `complete` |

`structuredContent` 在 2025-11-25 定义为 JSON 对象，2026-07-28 放宽为任意 JSON 值。`annotations` 的四个布尔字段都是行为提示，来自不可信 server 时客户端不能把它们当作自动放行的依据。

`ContentBlock` 的常用类型：

| 类型 | 关键字段 | 用途 |
| --- | --- | --- |
| `text` | `text` | 纯文本结果 |
| `image` | `data`、`mimeType` | 图片，`data` 是 base64 |
| `audio` | `data`、`mimeType` | 音频，`data` 是 base64 |
| `resource_link` | `uri`、`name`，可选 `title`、`description`、`mimeType`、`size` | 指向资源，客户端可再读取 |
| `resource` | `resource`，内含 `uri`、`mimeType` 与 `text` 或 `blob` | 直接内嵌资源内容 |

### 7.5 ReadResourceResult

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `contents` | 是 | 内容数组，元素为文本项或二进制项 |
| `contents[].uri` | 是 | 资源 URI |
| `contents[].mimeType` | 否 | 内容类型 |
| `contents[].text` | 文本项是 | 文本内容，与 `blob` 二选一 |
| `contents[].blob` | 二进制项是 | base64 编码的二进制内容 |
| `ttlMs` | 2026 是 | 2026 起缓存新鲜度提示，毫秒 |
| `cacheScope` | 2026 是 | 2026 起缓存范围，`public` 或 `private` |

一次读取可以返回多个内容项，适合目录、聚合文档或一个逻辑资源对应多个底层文件的场景。

### 7.6 Task（2025 实验性）

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `taskId` | 是 | 任务唯一标识，轮询与取消都用它 |
| `status` | 是 | `working`、`input_required`、`completed`、`failed`、`cancelled` |
| `statusMessage` | 否 | 人类可读的状态说明，失败时可放错误细节 |
| `createdAt` | 是 | 创建时间，ISO 8601 |
| `ttl` | 是 | 从创建起可被删除的毫秒数，`null` 表示不限 |
| `pollInterval` | 否 | 建议的轮询间隔，毫秒 |
| `lastUpdatedAt` | 是 | 状态最后更新时间，ISO 8601 |

2025 版的任务由 `CreateTaskResult` 包装，最终结果通过 `tasks/result` 获取。2026 扩展把结果放进 `tasks/get` 的返回值，任务进入终态后直接读取 `result` 或 `error`，不再有阻塞式 `tasks/result`；扩展里的 `CreateTaskResult` 用 `resultType: "task"` 标识。

## 八、示例与 Demo

### 8.1 官方示例与仓库

官方示例页 [modelcontextprotocol.io/examples](https://modelcontextprotocol.io/examples.md) 按参考服务器、官方集成、社区实现三类列出 server。参考实现集中在 [modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers)，停止维护的实现移到 [servers-archived](https://github.com/modelcontextprotocol/servers-archived)。

需要验证协议行为时，除了读规范，还可以跑 [conformance](https://github.com/modelcontextprotocol/conformance) 测试套件。它覆盖请求/响应形状、版本协商与错误码等可自动检查的部分，适合接进 CI。

### 8.2 MCP Inspector

Inspector 的 Web 界面可以直接连本地 server，查看 Protocol 面板里的每一帧报文：

```bash
npx @modelcontextprotocol/inspector node path/to/server/index.js
```

CLI 适合脚本化验证，例如只拉工具列表：

```bash
npx @modelcontextprotocol/inspector --cli node path/to/server/index.js --method tools/list
```

2026 年的 Inspector 把协议代际作为独立设置，取值为 `legacy`、`auto`、`modern`。CLI 与 TUI 可以用 `--protocol-era` 覆盖单个连接；`auto` 先探测 `server/discover`，失败再回退到 `initialize`。Inspector 的完整参数见 [官方文档](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector.md)。

### 8.3 本专栏示例代码

正文里的 JSON 报文可以直接复制到 Inspector、`curl` 或测试客户端里改字段验证。Python 与 TypeScript 片段按 2025-11-25 与对应 SDK 主版本编写，运行前先锁定 SDK 版本；SDK 的导入路径、服务端入口和传输启动方式在大版本之间会变。

本专栏未单独发布 Demo 仓库，文中也没有指向某个示例仓库的地址。需要完整可运行项目时，以官方 [examples](https://modelcontextprotocol.io/examples.md) 与 [servers](https://github.com/modelcontextprotocol/servers) 为准，再把正文的报文替换进去。

### 8.4 A2A 联动示例

A2A 与 MCP 的官方联动说明在 [a2a-and-mcp](https://a2a-protocol.org/latest/topics/a2a-and-mcp/)。A2A 面向 agent 之间的任务协作，MCP 面向 agent 与工具、数据源的连接；同一个系统里可以让 A2A 负责跨 agent 委派，让 MCP 负责把工具能力接进 agent。专栏的 [A2A 与 MCP](/mcp/a2a-mcp) 与 [MCP 与 A2A 对比](/mcp/vs-a2a) 两篇展开过这条边界。

## 九、小结

- 官方入口集中在 `modelcontextprotocol.io`：规范在 `specification/<版本>/`，文档在 `docs/<版本>/`，SEP 在 `seps/`，扩展在 `extensions/`。
- 版本序列是 2024-11-05、2025-03-26、2025-06-18、2025-11-25、2026-07-28。2024-11-05 没有独立 changelog，2026-07-28 是最新无状态化版本。
- 方法名以规范为准：`tools/call`、`resources/read`、`prompts/get`、`server/discover`、`subscriptions/listen`。tasks 在 2025 是核心实验能力，在 2026 是扩展。
- 通知分列表变更、单资源更新、进度、取消、日志、roots、任务状态与订阅确认几类。2026 把列表与资源订阅收进 `subscriptions/listen`。
- 能力字段分客户端与服务端两组，子能力主要是 `listChanged` 与 `subscribe`。2026 新增 `extensions`，tasks 从核心字段迁到扩展。
- 错误码分三层看：JSON-RPC 标准码、MCP 专用码、工具结果的 `isError`。2026 新增 `-32020`、`-32021`、`-32022`，资源不存在改用 `-32602`。
- 数据模型围绕 Tool、Resource、ResourceTemplate、Prompt、CallToolResult、ContentBlock、ReadResourceResult 与 Task 展开，字段形状以 schema 为准。
- 示例代码与报文可以直接复制验证；本专栏没有独立 Demo 仓库，完整项目以官方 examples 与 servers 仓库为准。
