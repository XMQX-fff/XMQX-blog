# 2.4 生命周期与通知、心跳、错误机制

一条 MCP 连接从建立到断开，要经过三个明确的阶段：初始化、运行、关闭。初始化阶段完成版本与能力协商（capability negotiation），运行阶段按协商结果交换请求、响应与通知，关闭阶段交给传输层收尾。把这三段拆开看，专栏里 tools、resources、prompts 各篇讲的机制都只是运行阶段的分支。

本篇以 2025-11-25 版为主线。这一代协议用 `initialize` 请求建立会话，用 `notifications/initialized` 通知宣告就绪，用 `ping` 做心跳。2026-07-28 版把这些机制整体换成了无状态模型，差异集中在第八节。

## 一、三阶段总览

### 1.1 三个阶段

规范把生命周期定义为三段，每一段有各自的边界：

| 阶段 | 目的 | 关键动作 |
| --- | --- | --- |
| Initialization | 版本兼容、能力交换、实现信息交换 | 客户端发 `initialize`，服务端回结果，客户端再发 `notifications/initialized` |
| Operation | 按协商结果正常通信 | 请求、响应、通知 |
| Shutdown | 干净地终止连接 | 关闭底层传输，协议层没有专门的关闭消息 |

初始化阶段 **MUST** 是客户端与服务端之间的第一次交互。双方在运行阶段 **MUST** 遵守协商出的协议版本，并且只使用协商成功的能力。

关闭阶段没有定义任何关闭报文。规范明确要求用底层传输来发出终止信号，stdio 与 HTTP 的做法在第六节展开。

### 1.2 状态图

```mermaid
stateDiagram-v2
    [*] --> Uninitialized
    Uninitialized --> Handshaking: 客户端发送 initialize
    Handshaking --> Closed: 版本或能力不匹配
    Handshaking --> AwaitingInitialized: 收到 initialize 结果
    AwaitingInitialized --> Operating: 收到 initialized 通知
    Operating --> Operating: 请求 响应 通知
    Operating --> Closed: 任一方关闭传输
    Closed --> [*]
```

这条状态机里有两个容易忽略的点：

- `initialize` 结果返回成功，连接还没有进入可自由通信的状态。客户端必须补发 `notifications/initialized`。
- 版本或能力不匹配时，规范没有定义一条“协商失败”的专用报文。实现要么在 `initialize` 响应里选一个双方都能接受的版本，要么返回 JSON-RPC 错误，要么由客户端主动断开。

::: tip 版本口径
本篇报文按 2025-11-25 版给出。2026-07-28 版删除了 `initialize`、`notifications/initialized` 与 `ping`，改用每请求 `_meta` 和 `server/discover`，详见第八节。
:::

## 二、initialize 握手

### 2.1 客户端请求

客户端 **MUST** 主动发起初始化，请求里携带三项内容：自己支持的协议版本、自己的能力、自己的实现信息。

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
      "elicitation": { "form": {}, "url": {} },
      "tasks": {
        "requests": {
          "elicitation": { "create": {} },
          "sampling": { "createMessage": {} }
        }
      }
    },
    "clientInfo": {
      "name": "ExampleClient",
      "title": "Example Client Display Name",
      "version": "1.0.0",
      "description": "An example MCP client application",
      "icons": [{ "src": "https://example.com/icon.png", "mimeType": "image/png", "sizes": ["48x48"] }],
      "websiteUrl": "https://example.com"
    }
  }
}
```

`protocolVersion` 是双方后续所有报文共用的版本号。`capabilities` 声明客户端愿意提供哪些反向能力，空对象 `{}` 表示支持该能力但没有子项。`clientInfo` 里的 `name` 与 `version` 用于展示和排错，`title`、`description`、`icons`、`websiteUrl` 都是可选字段。

### 2.2 服务端响应

服务端 **MUST** 用自己的能力与实现信息回应：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "protocolVersion": "2025-11-25",
    "capabilities": {
      "logging": {},
      "prompts": { "listChanged": true },
      "resources": { "subscribe": true, "listChanged": true },
      "tools": { "listChanged": true },
      "tasks": {
        "list": {},
        "cancel": {},
        "requests": {
          "tools": { "call": {} }
        }
      }
    },
    "serverInfo": {
      "name": "ExampleServer",
      "title": "Example Server Display Name",
      "version": "1.0.0",
      "description": "An example MCP server providing tools and resources",
      "icons": [{ "src": "https://example.com/server-icon.svg", "mimeType": "image/svg+xml", "sizes": ["any"] }],
      "websiteUrl": "https://example.com/server"
    },
    "instructions": "Optional instructions for the client"
  }
}
```

`instructions` 是可选的自由文本，服务端可以用它告诉客户端或模型该如何使用自己。它属于提示性内容，协议没有规定格式。

### 2.3 protocolVersion 协商规则

版本协商的规则很简短，责任划分也清楚：

| 环节 | 客户端 | 服务端 |
| --- | --- | --- |
| 发起 | **MUST** 发送一个自己支持的版本，**SHOULD** 使用自己支持的最新版 | — |
| 服务端支持请求版本 | — | **MUST** 返回同一个版本 |
| 服务端不支持请求版本 | — | **MUST** 返回另一个自己支持的版本，**SHOULD** 使用自己支持的最新版 |
| 客户端不支持响应版本 | **SHOULD** 断开连接 | — |

这套规则把选择权分成了两段：服务端先给出一个可接受的版本，客户端再判断自己能不能用。客户端收到一个不认识的版本时，规范建议的动作是断开，继续通信会带来解析与语义风险。

走 HTTP 时还有一条传输层要求：客户端 **MUST** 在所有后续请求上带 `MCP-Protocol-Version: <protocol-version>` 头。这个头的值就是握手协商出的版本号，服务端据此判断后续报文该按哪一版解析。

### 2.4 能力表

能力协商决定会话期间哪些可选特性可用。规范列出的核心能力如下：

| 类别 | 能力 | 含义 |
| --- | --- | --- |
| Client | `roots` | 能提供文件系统根目录列表 |
| Client | `sampling` | 支持服务端发起的 LLM 采样请求 |
| Client | `elicitation` | 支持服务端发起的用户信息补充请求 |
| Client | `tasks` | 支持任务增强的客户端请求 |
| Client | `experimental` | 声明非标准的实验特性 |
| Server | `prompts` | 提供提示词模板 |
| Server | `resources` | 提供可读资源 |
| Server | `tools` | 暴露可调用工具 |
| Server | `logging` | 发送结构化日志消息 |
| Server | `completions` | 支持参数自动补全 |
| Server | `tasks` | 支持任务增强的服务端请求 |
| Server | `experimental` | 声明非标准的实验特性 |

能力对象还可以带子能力，规范明确列出两个：

- `listChanged`：支持列表变更通知，适用于 prompts、resources、tools。
- `subscribe`：支持订阅单个条目的变更，只适用于 resources。

2025-11-25 版里 `tasks` 仍标注为实验性，具体形状按请求类别分组；`elicitation` 则分为 `form` 与 `url` 两种模式。省略某个能力，等价于声明不支持它。

### 2.5 初始化失败

初始化阶段的失败常见于三类原因：协议版本无法协商、必需能力缺失、初始化请求超时。规范给出的版本错误示例是 `-32602`：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "error": {
    "code": -32602,
    "message": "Unsupported protocol version",
    "data": { "supported": ["2024-11-05"], "requested": "1.0.0" }
  }
}
```

`data.supported` 列出服务端支持的版本，`data.requested` 是客户端请求的版本。这两个字段属于规范示例的补充信息，协议没有为它们规定固定结构。实现若选择返回错误、放弃降级响应，客户端应当把这段信息呈现给用户或上层应用。

## 三、notifications/initialized

### 3.1 就绪通知

初始化成功后，客户端 **MUST** 发送一条通知：

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/initialized"
}
```

这条通知没有参数，也没有 `id`。服务端收到它，才认为客户端已经准备好接收常规流量。

### 3.2 初始化前后的消息约束

规范用两条 `SHOULD NOT` 划出了握手期间的静默窗口：

| 时间点 | 客户端 | 服务端 |
| --- | --- | --- |
| `initialize` 响应到达前 | **SHOULD NOT** 发送 `ping` 以外的请求 | — |
| 收到成功且版本可接受的 `initialize` 响应后 | **MUST** 发送 `notifications/initialized` | — |
| 收到 `initialized` 前 | — | **SHOULD NOT** 发送 `ping` 与 `logging` 以外的请求 |
| 收到 `initialized` 后 | 正常发送请求 | 正常发送请求与通知 |

服务端那一侧的例外里，`logging` 在这一步走通知通道。规范把它列在允许提前发送的范围内，实际含义是服务端可以在客户端宣告就绪之前先输出日志。除此之外，双方都应把 `initialized` 当作分界线。

## 四、Operation 阶段通知全景

### 4.1 通知一览

运行阶段的通知按方向、能力依赖和触发条件可以排成一张表：

| 方法 | 方向 | 依赖能力 | 触发与要求 |
| --- | --- | --- | --- |
| `notifications/initialized` | client → server | 无 | `initialize` 成功后 **MUST** 发送 |
| `notifications/tools/list_changed` | server → client | server `tools.listChanged` | 工具列表变化时 **SHOULD** 发送 |
| `notifications/resources/list_changed` | server → client | server `resources.listChanged` | 资源列表变化时 **SHOULD** 发送 |
| `notifications/prompts/list_changed` | server → client | server `prompts.listChanged` | 提示词列表变化时 **SHOULD** 发送 |
| `notifications/resources/updated` | server → client | server `resources.subscribe` | 客户端已订阅的资源发生变化时发送 |
| `notifications/progress` | 双向 | 请求 `_meta.progressToken` | 长任务进度，**MAY** 发送 |
| `notifications/cancelled` | 双向 | 无 | 取消在途请求时发送 |
| `notifications/message` | server → client | server `logging` | 产生日志时发送 |
| `notifications/roots/list_changed` | client → server | client `roots.listChanged` | roots 变化时 **MUST** 发送 |
| `notifications/tasks/status` | 双向 | `tasks` | 任务状态变化时 **MAY** 发送 |
| `notifications/elicitation/complete` | server → client | client `elicitation.url` | URL 模式 elicitation 完成后 **MAY** 发送 |

`notifications/tasks/status` 的方向取决于谁接收了任务增强请求：接收方（receiver）向请求方（requestor）发送。任务可能由客户端发起，也可能由服务端发起，所以表里记为双向。

列表变更通知有一个共同前提：服务端必须在 `initialize` 响应里声明对应的 `listChanged` 子能力。没有声明就发通知，客户端无法预期这类消息，协商结果也失去意义。

### 4.2 progress

请求方希望收到进度时，在请求的 `_meta` 里放一个 `progressToken`：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "some_method",
  "params": {
    "_meta": { "progressToken": "abc123" }
  }
}
```

规范用一个占位方法 `some_method` 演示这个字段，真实请求可以是 `tools/call`、`resources/read` 等任意方法。

接收方随后可以发送进度通知：

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/progress",
  "params": {
    "progressToken": "abc123",
    "progress": 50,
    "total": 100,
    "message": "Reticulating splines..."
  }
}
```

规则集中在 token 与数值上：

- `progressToken` **MUST** 是字符串或整数，并且在所有活跃请求之间 **MUST** 唯一。
- `progress` **MUST** 随每条通知递增，即使 `total` 未知。
- `progress` 与 `total` **MAY** 为浮点数。
- `message` **SHOULD** 提供便于人阅读的进度说明。
- 进度通知 **MUST** 只引用活跃请求中提供过的 token，并且该操作仍在进行中。
- 操作完成后，进度通知 **MUST** 停止。
- 双方 **SHOULD** 跟踪活跃 token，并 **SHOULD** 做限流，避免通知洪水。

任务增强请求有一条延长规则：初始请求里的 `progressToken` 在任务整个生命周期内继续有效，即使 `CreateTaskResult` 已经返回。任务进入终态（`completed`、`failed`、`cancelled`）后，进度通知必须停止。

### 4.3 cancelled

取消通过一条通知完成，参数里带要取消的请求 ID 与可选原因：

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/cancelled",
  "params": {
    "requestId": "123",
    "reason": "User requested cancellation"
  }
}
```

规则如下：

- 取消通知 **MUST** 只引用同一方向上先前发出、且被认为仍在进行中的请求。
- 客户端 **MUST NOT** 取消 `initialize` 请求。
- 任务增强请求改用 `tasks/cancel`，`notifications/cancelled` 不适用于任务。
- 接收方 **SHOULD** 停止处理、释放资源，并且不再为被取消的请求发送响应。
- 接收方 **MAY** 忽略未知请求、已完成请求、不可取消请求的取消通知。
- 取消方 **SHOULD** 忽略之后才到达的原请求响应。

取消与完成之间存在天然竞态。通知可能在一个响应已经发出之后才到达，双方都 **MUST** 优雅处理这种时序：接收方按处理是否完成决定停止或忽略，取消方忽略随后到达的响应。

无效的取消通知 **SHOULD** 被忽略，包括未知 ID、已完成请求、格式错误的通知。这条设计保留了通知“发完即走”的性质，也容忍异步通信里的乱序。

### 4.4 通知的投递语义

通知没有 `id`，接收方 **MUST NOT** 回复，发送方无法从协议层确认对方是否收到或处理。关键状态要有兜底：任务状态靠 `tasks/get` 轮询，资源内容在收到 `notifications/resources/updated` 后仍要 `resources/read`。通知也可能丢失或迟到，取消按竞态处理，进度靠最大等待时间兜底，都不能让连接永久挂住。

## 五、心跳机制

### 5.1 ping 报文

MCP 的心跳由 `ping` 请求实现，双方都可以发起。请求没有参数：

```json
{ "jsonrpc": "2.0", "id": "123", "method": "ping" }
```

接收方 **MUST** 尽快返回一个空结果：

```json
{ "jsonrpc": "2.0", "id": "123", "result": {} }
```

### 5.2 行为要求

规范对 ping 的要求分布在收发两端：

- 接收方 **MUST** 尽快回应空结果 `{}`。
- 发送方在合理时间内没有收到响应时，**MAY** 认为连接已失效、终止连接、尝试重连。
- 实现 **SHOULD** 周期性发送 ping 来探测连接健康。
- ping 频率 **SHOULD** 可配置，超时时间 **SHOULD** 与网络环境匹配。
- 过频的 ping **SHOULD** 避免，以减少网络开销。
- 超时 **SHOULD** 被视为连接失败，多次失败 **MAY** 触发连接重置，失败 **SHOULD** 记入日志。

### 5.3 心跳就是 ping

**MCP 里的心跳就是 `ping`。规范没有单独的 keep-alive 方法。** 规范也没有定义 `keepalive`、`heartbeat` 之类的方法名；需要探活时发 `ping`，收到空 `result` 就说明对端仍在响应。

HTTP 的 keep-alive 属于传输层的连接复用，与协议级 ping 是两件事。前者由 HTTP 栈管理，后者由 MCP 实现按业务需要发起。stdio 没有 HTTP 连接复用的概念，ping 是这一层定义的标准探活手段。

### 5.4 2026-07-28 删除了 ping

2026-07-28 版的变更日志明确列出移除 `ping`。新版不再提供协议级心跳方法，连接是否可用交由传输层与实现自行判断。依赖 ping 做断线检测的代码，在升级到新版协议时需要把这部分逻辑移到传输层或应用层。

## 六、关闭与超时

### 6.1 stdio 的关闭顺序

stdio 传输下，客户端 **SHOULD** 按固定顺序发起关闭：

1. 关闭子进程（服务端）的输入流。
2. 等待服务端退出；若在合理时间内没有退出，发送 `SIGTERM`。
3. 若 `SIGTERM` 之后合理时间内仍未退出，发送 `SIGKILL`。

这个顺序给服务端留出了收尾窗口：输入流关闭后，服务端可以读完剩余请求、刷新输出、释放资源，然后自行退出。`SIGTERM` 是升级手段，`SIGKILL` 是最后手段。

服务端也 **MAY** 主动关闭：关闭自己到客户端的输出流并退出。

### 6.2 HTTP 的关闭

HTTP 传输下，关闭通过关闭关联的 HTTP 连接来表示。协议层没有 `shutdown` 方法，也没有“再见”报文。连接的终止本身就是信号。

### 6.3 请求超时

实现 **SHOULD** 为所有发出的请求设置超时，防止连接挂死与资源耗尽。超时后的动作有明确规定：

| 情形 | 规定动作 |
| --- | --- |
| 请求在超时内没有收到成功或错误响应 | 发送 `notifications/cancelled`，停止等待响应 |
| 收到对应的进度通知 | **MAY** 重置计时，因为工作确实在推进 |
| 无论是否收到进度 | **SHOULD** 始终执行最大超时，限制异常对端的影响 |
| SDK 与中间件 | **SHOULD** 支持按请求配置超时 |

超时与取消在这里是同一条链路：超时触发取消通知，取消通知让对端停止工作。发送方在发出取消后不应继续等待原响应；如果响应仍然到达，按 4.3 的规则忽略。

## 七、错误机制

### 7.1 错误响应结构

JSON-RPC 的错误响应把失败放在顶层 `error` 对象里：

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "error": {
    "code": -32602,
    "message": "Unknown tool: invalid_tool_name"
  }
}
```

字段约束：

- `id` **MUST** 与请求一致；只有在请求格式损坏、无法读出 `id` 时才可以省略。
- `error.code` **MUST** 是整数，`error.message` **MUST** 是字符串。
- `error.data` 可选，类型不限，常用于放结构化的补充信息。

### 7.2 错误码表

MCP 沿用 JSON-RPC 2.0 的标准错误码，并在此基础上占用了个别服务器错误码：

| 码 | 名称 | 来源与用途 |
| --- | --- | --- |
| `-32700` | Parse error | JSON-RPC 2.0，JSON 解析失败 |
| `-32600` | Invalid Request | JSON-RPC 2.0，请求对象不合法 |
| `-32601` | Method not found | JSON-RPC 2.0，方法不存在 |
| `-32602` | Invalid params | JSON-RPC 2.0，参数不合法 |
| `-32603` | Internal error | JSON-RPC 2.0，内部错误 |
| `-32002` | Resource not found | MCP 2025-11-25，资源不存在 |
| `-32042` | URL elicitation required | MCP 2025-11-25，需要 URL 模式 elicitation |
| `-32000`～`-32099` | Implementation-defined | JSON-RPC 2.0 保留给实现自定义的服务器错误 |

`-32002` 与 `-32042` 落在 JSON-RPC 保留给实现的区间里，MCP 在这一版中给它们分配了固定含义。实现自定义错误码时，应避开这两个值，避免与协议语义冲突。

### 7.3 协议错误与工具 isError

MCP 把错误分成两层，分别放在不同的位置：

| 维度 | JSON-RPC 协议错误 | 工具执行错误 `isError` |
| --- | --- | --- |
| 位置 | 响应顶层 `error` | `result` 内的 `isError: true` |
| 典型触发 | 未知工具、请求结构不合法、服务器内部错误 | API 失败、输入校验失败、业务逻辑错误 |
| 模型可修复性 | 较低 | 较高，内容通常带有可操作的反馈 |
| 客户端处理 | **MAY** 提供给模型 | **SHOULD** 提供给模型，便于自我修正 |

协议错误的例子见 7.1。工具执行错误的例子：

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "result": {
    "content": [
      { "type": "text", "text": "Invalid departure date: must be in the future. Current date is 08/08/2025." }
    ],
    "isError": true
  }
}
```

这条分界的工程含义很直接：请求结构本身有问题，模型再试也很难修好；工具参数或外部依赖失败，把错误文本交给模型往往能触发一次有效重试。客户端应当把 `isError: true` 的结果当作正常响应处理；传输层故障另有判断路径。

任务增强调用还有第三层：工具结果 `isError: true` 时，包装它的任务进入 `failed` 状态，`tasks/result` 仍会返回原请求本该返回的内容。

### 7.4 初始化版本不匹配

版本不匹配时，规范的首选路径是服务端在 `initialize` 结果里给出一个自己支持的版本。下面这段交换里，客户端请求 2025-11-25，服务端只支持 2024-11-05：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "initialize",
  "params": {
    "protocolVersion": "2025-11-25",
    "capabilities": {},
    "clientInfo": { "name": "ExampleClient", "version": "1.0.0" }
  }
}
```

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "protocolVersion": "2024-11-05",
    "capabilities": { "tools": {} },
    "serverInfo": { "name": "ExampleServer", "version": "0.9.0" }
  }
}
```

客户端收到 `2024-11-05` 后检查自己是否支持。不支持就 **SHOULD** 断开。实现也可以选择直接返回错误，此时报文形状见 2.5 的 `-32602` 示例。

2026-07-28 版把这条路径改成了按请求判定的 `UnsupportedProtocolVersionError`（`-32022`），详见 8.4。

## 八、2026-07-28 的变化

::: warning 版本分界
2026-07-28 版把 MCP 改成无状态协议（stateless protocol）：删除 `initialize`/`notifications/initialized` 握手与协议级会话，删除 `ping`，改用每请求 `_meta` 携带版本与能力，并新增 `server/discover`。下面按变化点逐项说明；运行在 2025-11-25 及更早版本的实现仍按前七节的模型工作。
:::

### 8.1 握手与会话被移除

新版删除了 `initialize` 与 `notifications/initialized`，同时移除协议级会话与 Streamable HTTP 的 `Mcp-Session-Id` 头。`tools/list`、`resources/list`、`prompts/list` 这些列表端点不再随连接变化。

服务端 **MUST NOT** 依赖同一连接上的先前请求来推断上下文，包括能力、协议版本、客户端身份。需要跨请求保留的状态，必须由客户端在每次请求里通过显式标识传递。规范还特别说明：一条打开的连接（例如 stdio 进程）不构成会话，客户端可以在同一传输上交错发送互不相关的请求。

### 8.2 每请求 _meta

每个客户端请求都要在 `params._meta` 里带上协议版本与客户端能力：

| 键 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `io.modelcontextprotocol/protocolVersion` | string | 是 | 本次请求使用的协议版本 |
| `io.modelcontextprotocol/clientCapabilities` | ClientCapabilities | 是 | 与本次请求相关的客户端能力 |
| `io.modelcontextprotocol/clientInfo` | Implementation | 否 | 客户端名称与版本，**SHOULD** 每次都带 |
| `io.modelcontextprotocol/logLevel` | LoggingLevel | 否 | 本次请求希望服务端输出的最低日志级别 |

一个带齐字段的请求：

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "method": "tools/call",
  "params": {
    "name": "get_weather",
    "arguments": { "location": "Shanghai" },
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": { "name": "ExampleClient", "version": "1.0.0" },
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

缺少任一必填字段，请求即为格式错误，服务端 **MUST** 返回 `-32602`；走 HTTP 时响应状态 **MUST** 为 `400 Bad Request`。

服务端 **SHOULD** 在每个结果的 `_meta` 里带 `io.modelcontextprotocol/serverInfo`，除非明确配置为不带。`clientInfo` 与 `serverInfo` 都由发送方自报，协议不做验证，适合展示、日志与调试，安全决策不能依赖它们。

### 8.3 server/discover

新版要求服务端 **MUST** 实现 `server/discover`，用它公布自己支持的协议版本、能力与身份。客户端 **MAY** 在发其他请求之前调用它，提前选定版本。

请求除标准 `_meta` 外没有其他参数：

```json
{
  "jsonrpc": "2.0",
  "id": "discover-1",
  "method": "server/discover",
  "params": {
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": { "name": "ExampleClient", "version": "1.0.0" },
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

响应带回支持的版本、能力、身份与缓存提示：

```json
{
  "jsonrpc": "2.0",
  "id": "discover-1",
  "result": {
    "resultType": "complete",
    "supportedVersions": ["2026-07-28"],
    "capabilities": { "tools": {}, "resources": {} },
    "_meta": {
      "io.modelcontextprotocol/serverInfo": { "name": "ExampleServer", "version": "1.0.0" }
    },
    "instructions": "This server provides weather and resource utilities.",
    "ttlMs": 3600000,
    "cacheScope": "public"
  }
}
```

`supportedVersions` 是客户端后续选版的依据，`ttlMs` 与 `cacheScope` 让客户端可以缓存这次发现结果。stdio 上没有 HTTP 状态码可用，客户端若同时支持新旧两代协议，**SHOULD** 先发 `server/discover` 做探测，再根据结果决定走新模型还是回退到 `initialize`。

### 8.4 错误码变化

新版对请求级校验给出了三个明确的错误码：

| 场景 | 新版行为 |
| --- | --- |
| 缺少必填 `_meta` 字段 | `-32602` Invalid params，HTTP 400 |
| 请求依赖的客户端能力未声明 | `-32021` MissingRequiredClientCapability |
| 协议版本不支持 | `-32022` UnsupportedProtocolVersion |

`-32021` 的 `data.requiredCapabilities` 会列出缺失的能力。`-32022` 的响应示例：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "error": {
    "code": -32022,
    "message": "Unsupported protocol version",
    "data": { "supported": ["2026-07-28", "2025-11-25"], "requested": "1900-01-01" }
  }
}
```

新版同时重划了 `-32000`～`-32099` 的分配：`-32000`～`-32019` 视为历史遗留区，新代码不再分配；`-32020`～`-32099` 保留给 MCP 规范使用，其中 `-32020` 是 `HeaderMismatch`，`-32021` 是 `MissingRequiredClientCapability`，`-32022` 是 `UnsupportedProtocolVersion`。

资源未找到的码也从 `-32002` 改成 `-32602`，与 JSON-RPC 的参数错误对齐。新版服务端 **MUST NOT** 再发 `-32002`；新版客户端 **SHOULD** 继续接受旧版服务端发来的 `-32002`。`-32042` 同样属于旧版专用码，新版实现 **MUST NOT** 再发。

### 8.5 通知订阅改为 subscriptions/listen

新版移除了 HTTP GET 端点与 `resources/subscribe`/`resources/unsubscribe`，改用 `subscriptions/listen`：一条长连接的 POST 响应流，承载客户端主动订阅的服务端变更通知。

客户端在 `notifications` 过滤器里选择要接收的类型：

| 字段 | 类型 | 接收的通知 |
| --- | --- | --- |
| `toolsListChanged` | boolean | `notifications/tools/list_changed` |
| `promptsListChanged` | boolean | `notifications/prompts/list_changed` |
| `resourcesListChanged` | boolean | `notifications/resources/list_changed` |
| `resourceSubscriptions` | string[] | 指定 URI 的 `notifications/resources/updated` |

服务端 **MUST NOT** 发送客户端没有显式请求的通知类型。订阅建立后，服务端先发一条 `notifications/subscriptions/acknowledged`，确认自己接受的通知子集；确认消息与后续通知都在 `_meta` 里带 `io.modelcontextprotocol/subscriptionId`，值就是 `subscriptions/listen` 请求的 JSON-RPC `id`。stdio 上所有消息共用一条通道，客户端必须靠这个字段把通知分派到对应的订阅。

请求级的通知（例如 `notifications/progress` 与 `notifications/message`）继续走它们所属请求的响应流，不进入 `subscriptions/listen` 的流。

### 8.6 删除与弃用清单

新版把生命周期相关的若干能力做了清理：

| 项目 | 状态 | 说明 |
| --- | --- | --- |
| `ping` | 已移除 | 协议级心跳取消 |
| `logging/setLevel` | 已移除 | 改用每请求 `_meta` 的 `logLevel` |
| `notifications/roots/list_changed` | 已移除 | roots 整体进入 Deprecated |
| `notifications/elicitation/complete` | 已移除 | URL elicitation 的结果通过重试原请求获取 |
| roots、sampling、logging | Deprecated | SEP-2577，弃用窗口内仍可用 |
| HTTP+SSE 传输 | Deprecated | SEP-2596，迁移到 Streamable HTTP |
| tasks | 移出核心 | 改为 `io.modelcontextprotocol/tasks` 扩展 |

弃用不等于立即失效。roots、sampling、logging 在弃用窗口内保持完整功能，新实现不应再增加支持。规范给出的迁移方向是：用工具参数、资源 URI 或服务端配置替代 roots；直接对接 LLM 提供方 API 替代 sampling；用 stderr（stdio）或 OpenTelemetry 替代 logging。

## 九、小结

- 生命周期分三段：初始化、运行、关闭。初始化 **MUST** 是第一次交互，关闭没有专用报文，交给传输层。
- `initialize` 交换版本、能力与实现信息。客户端 **MUST** 发自己支持的版本并 **SHOULD** 用最新版；服务端支持就回同一版本，不支持就回另一个自己支持的版本；客户端不支持响应版本时 **SHOULD** 断开。
- 能力表分客户端与服务端两组，子能力只有 `listChanged` 与 `subscribe`。HTTP 后续请求必须带 `MCP-Protocol-Version` 头。
- 初始化成功后客户端 **MUST** 发 `notifications/initialized`。`initialize` 响应前客户端 **SHOULD NOT** 发 ping 以外的请求；收到 initialized 前服务端 **SHOULD NOT** 发 ping 与 logging 以外的请求。
- 运行阶段的通知覆盖列表变更、资源更新、进度、取消、日志、roots 变更、任务状态与 elicitation 完成。通知没有响应，关键状态要有轮询或超时兜底。
- `progressToken` 必须在活跃请求间唯一，`progress` 必须递增；取消只针对同方向在途请求，`initialize` 不可取消，取消后不再回响应。
- MCP 的心跳就是 `ping`。规范没有单独的 keep-alive 方法。接收方必须尽快回空结果，发送方可以据此判断连接失效。
- 所有请求都 **SHOULD** 设超时；超时后 **SHOULD** 发 `notifications/cancelled` 并停止等待，收到进度可以重置计时，但仍 **SHOULD** 有最大超时。
- 错误分两层：协议错误走 JSON-RPC `error`，工具执行错误走 `result.isError`。2025-11-25 的 MCP 专用码是 `-32002` 与 `-32042`。
- 2026-07-28 版删除握手、会话与 ping，改为每请求 `_meta` 加 `server/discover`，用 `-32602`、`-32021`、`-32022` 表达请求校验失败，并把通知订阅统一到 `subscriptions/listen`。
