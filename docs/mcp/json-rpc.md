# 1.4 底层协议：JSON-RPC 2.0

MCP 的报文只有一种外壳：JSON-RPC 2.0。无论工具调用、资源读取还是进度通知，抓包看到的都是一条带 `jsonrpc` 字段、版本号为 2.0 的 JSON 对象。规范对这一点没有留余地。

> All messages between MCP clients and servers **MUST** follow the
> [JSON-RPC 2.0](https://www.jsonrpc.org/specification) specification.
> —— [Base Protocol, 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/index.md)

2026-07-28 版把同一句话原样保留。这一篇把这个外壳拆开：三种消息的结构、字段约束、MCP 在它上面的增补，以及 2026 版对报文层做的几处改动。

## 一、为什么是 JSON-RPC

### 1.1 与传输无关

JSON-RPC 规范只定义消息的数据结构，不规定字节怎么走。MCP 沿用了这个分层：同一组报文可以走 stdio 的管道，也可以走 HTTP 的 POST。传输层换掉，方法名、参数、错误对象都不变。

这条性质对 MCP 很关键。本地工具用 stdio 启动子进程，远程服务用 Streamable HTTP 暴露端点，客户端可以复用同一套消息解析与分发代码。第 5 章会看到两种传输的帧格式差别很大，报文层却完全一致。

### 1.2 双向与通知

JSON-RPC 的请求可以从任意一端发出。MCP 2025-11-25 版利用这一点定义了 server→client 请求：`sampling/createMessage`（请客户端代跑一次 LLM 采样）、`elicitation/create`（请用户补充信息）、`roots/list`（请客户端列出根目录）。这些能力让服务器在一条连接上反向调用客户端。

通知是另一条单向通道。`notifications/progress`、`notifications/tools/list_changed` 这类消息只发不收，接收方不得回复。对于长任务进度、列表变更、日志这类高频事件，通知省掉了请求-响应的往返。

2026-07-28 版改了双向的实现方式：服务器不再发起 JSON-RPC 请求，采样、elicitation、roots 改为在 `InputRequiredResult` 里下发，由客户端重试原请求。JSON-RPC 的消息类型没有变，变化的是使用方式，详见第六节。

### 1.3 报文小、语言无关

一条请求的最小形态是四个字段：`jsonrpc`、`id`、`method`、`params`。没有 SOAP 的 Envelope、Header、Body 三层包装，也没有 gRPC 的 IDL 编译步骤。JSON 解析器几乎每种语言都有，实现一个 MCP 端点不需要引入代码生成工具链。

JSON 文本的体积比二进制编码大，这是事实。MCP 的取舍落在可读性与互操作性上：报文可以直接用 `curl` 发、用浏览器开发者工具看、用日志系统检索。对于工具调用这种以语义交换为主的场景，这点体积换来的调试便利更值钱。

## 二、三种消息

MCP 的报文只有三类：请求、响应、通知。下面的示例按 2025-11-25 版，2026-07-28 版的差异集中在第六节。

### 2.1 请求（request）

请求由客户端或服务器发出，用来发起一次操作。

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

字段约束：

- `jsonrpc` 必须是字符串 `"2.0"`。
- `id` 必须是字符串或整数。MCP 明确规定不得为 `null`，这一点比 JSON-RPC 2.0 更严；基础规范允许 `null`，同时不鼓励使用。
- `method` 是字符串，形如 `tools/call`。
- `params` 可选，MCP 的类型定义是对象（`{[key: string]: unknown}`）。JSON-RPC 2.0 还允许数组形式的位置参数，MCP 的请求不使用数组。

2025-11-25 版对 `id` 还有一条会话内约束：同一个请求方在同一个 session 内不得重复使用已经用过的 `id`。2026-07-28 版把范围改成“未完成请求之间”，第六节展开。

### 2.2 响应（response）

响应分为成功与失败两种，通常都要带回请求的 `id`。

成功响应：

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

失败响应：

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

约束：

- `id` 必须与请求一致。只有在请求格式损坏、`id` 无法读出时，错误响应才可以省略 `id`。
- `result` 与 `error` 二选一，不能同时出现。MCP 要求 `result` 是 JSON 对象，不能是字符串、数组或 `null`。
- `error.code` 必须是整数，`error.message` 是字符串，`error.data` 可选，类型不限。

### 2.3 通知（notification）

通知没有 `id`，接收方不得回复。

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/tools/list_changed"
}
```

参数放在 `params` 里。`notifications/progress` 会带回请求中给出的 `progressToken`，完整示例见 4.3。

约束：

- 不得包含 `id`。
- 接收方不得发送响应，包括错误响应。通知发出去就结束了，发送方无法确认对方是否处理。
- 通知里的错误只能通过日志或后续请求暴露，协议层没有回执。

### 2.4 三类消息速查

| 类型 | 必带字段 | 可选字段 | 是否要回复 |
| --- | --- | --- | --- |
| 请求 | `jsonrpc`、`id`、`method` | `params` | 必须回复 result 或 error |
| 成功响应 | `jsonrpc`、`id`、`result` | — | 不适用 |
| 错误响应 | `jsonrpc`、`error` | `id` | 不适用 |
| 通知 | `jsonrpc`、`method` | `params` | 不得回复 |

## 三、params、result 与 error 的约束

### 3.1 params 用对象

MCP 的方法参数统一用对象传递。`tools/call` 的 `params` 固定包含 `name` 与 `arguments`，`resources/read` 用 `uri`，`prompts/get` 用 `name` 与 `arguments`。JSON-RPC 2.0 允许的数组位置参数在 MCP 里没有出现。

这个选择让方法签名可以逐步扩展：新增可选字段不会破坏旧客户端，字段顺序也不参与解析。

### 3.2 result 必须是对象

JSON-RPC 2.0 对 `result` 的类型没有限制，成功时可以返回数字、字符串或数组。MCP 收紧了这一点：`result` 必须是 JSON 对象。工具结果因此可以携带 `content`、`structuredContent`、`isError` 等多个字段，而不用把整个结果塞进一个数组。

2026-07-28 版又加了一层：`result` 里必须有 `resultType`。这是 MCP 对 JSON-RPC 的第二次收紧，细节见第六节。

### 3.3 error 对象

`error` 至少包含 `code` 与 `message`。`data` 用来放结构化细节，比如校验失败的字段列表、上游服务的响应片段。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `code` | integer | 错误码，必须是整数 |
| `message` | string | 简短描述 |
| `data` | 任意 | 可选，附加信息 |

JSON-RPC 2.0 预定义的错误码：

| 错误码 | 名称 | 含义 |
| --- | --- | --- |
| `-32700` | Parse error | JSON 解析失败 |
| `-32600` | Invalid Request | 不是合法的请求对象 |
| `-32601` | Method not found | 方法不存在 |
| `-32602` | Invalid params | 参数不合法 |
| `-32603` | Internal error | 内部错误 |
| `-32000` ~ `-32099` | Server error | 留给实现定义的服务器错误 |

MCP 在 2025-11-25 版里还定义了少量协议级错误码，例如资源不存在用 `-32002`。2026-07-28 版把资源不存在的错误码从 `-32002` 改为 `-32602`，并给 MCP 专用错误码划了 `-32020` ~ `-32099` 的区间。错误码的完整清单可以对着规范的 schema 查。

## 四、MCP 在 JSON-RPC 之上的增补

JSON-RPC 只规定信封，不规定信里写什么。MCP 增补了三样东西：方法命名、`_meta` 通用字段、进度令牌的位置。

### 4.1 方法命名

MCP 的方法名大多用斜杠分隔命名空间，动词落在最后一段：

| 方法 | 用途 | 方向 |
| --- | --- | --- |
| `tools/list` | 列出工具 | client→server |
| `tools/call` | 调用工具 | client→server |
| `resources/list` | 列出资源 | client→server |
| `resources/read` | 读取资源 | client→server |
| `prompts/list` | 列出提示词模板 | client→server |
| `prompts/get` | 取提示词模板 | client→server |
| `sampling/createMessage` | 请求客户端执行 LLM 采样 | server→client（2025） |
| `elicitation/create` | 请求用户补充信息 | server→client（2025） |
| `roots/list` | 请求客户端列出根目录 | server→client（2025） |
| `notifications/tools/list_changed` | 工具列表变化 | server→client |
| `notifications/progress` | 进度更新 | 双向 |

命名空间的好处是路由简单：服务端按第一个斜杠前的字符串分组，再把整条方法名分发给对应的处理器。新增一类能力时，方法名不会和已有的 `tools/*`、`resources/*` 冲突。

2026-07-28 版新增了 `server/discover` 与 `subscriptions/listen`，同时移除了 `initialize`、`ping` 和 `logging/setLevel`。方法表会随版本变化，报文结构保持稳定。

### 4.2 `_meta` 通用字段

`_meta` 是 MCP 保留的扩展位，可以出现在请求参数、结果、通知参数等位置。它用来放协议级元数据，避免把传输细节塞进业务字段。

键名格式是“可选前缀 + 名称”。前缀以点分隔的标签开头，以斜杠结尾；第二个标签是 `modelcontextprotocol` 或 `mcp` 的前缀由 MCP 保留。

| 前缀 | 状态 | 说明 |
| --- | --- | --- |
| `io.modelcontextprotocol/` | 保留 | MCP 官方使用 |
| `dev.mcp/` | 保留 | 第二个标签是 `mcp` |
| `org.modelcontextprotocol.api/` | 保留 | 第二个标签是 `modelcontextprotocol` |
| `com.mcp.tools/` | 保留 | 第二个标签是 `mcp` |
| `com.example.mcp/` | 可用 | 第二个标签是 `example`，不触发保留规则 |
| `com.example/` | 可用 | 反向域名写法，推荐 |

自定义扩展应使用自己的反向域名前缀，例如 `com.acme.reports/`。名称部分除非为空，否则必须以字母或数字开头和结尾，中间可以包含连字符、下划线和点。

`_meta` 里有一个 MCP 预定义的键：`progressToken`。它不带前缀，直接放在 `_meta` 下。

### 4.3 progressToken 与进度通知

客户端希望收到某个请求的进度时，在请求的 `_meta` 里放一个 `progressToken`：

```json
{
  "jsonrpc": "2.0",
  "id": 42,
  "method": "tools/call",
  "params": {
    "name": "export_report",
    "arguments": {
      "month": "2026-06"
    },
    "_meta": {
      "progressToken": "export-2026-06"
    }
  }
}
```

服务端处理过程中发送通知，带回同一个令牌：

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/progress",
  "params": {
    "progressToken": "export-2026-06",
    "progress": 50,
    "total": 100,
    "message": "正在写入第 2 个工作表"
  }
}
```

约束：

- `progressToken` 必须是字符串或整数，并且在所有活跃请求之间唯一。
- `progress` 每次通知都必须递增，`total` 可以省略，两者都允许浮点数。
- 进度通知只针对仍在进行中的请求，请求结束后必须停止。
- 接收方可以选择不发进度，也可以自行决定发送频率。

令牌放在 `_meta` 里，方法参数本身保持干净。工具作者不需要为每个方法定义 `progressToken` 字段，SDK 可以在统一的拦截层处理。

## 五、批量请求的来龙去脉

JSON-RPC 2.0 本身支持批量：客户端发送一个数组，服务端返回一个响应数组。MCP 曾经跟进过这个能力，后来又撤掉了。

| 版本 | 批量支持 | 变更来源 |
| --- | --- | --- |
| 2024-11-05 | 不支持 | 初始版本 |
| 2025-03-26 | 支持 | [changelog](https://modelcontextprotocol.io/specification/2025-03-26/changelog.md)，PR #228 |
| 2025-06-18 | 移除 | [changelog](https://modelcontextprotocol.io/specification/2025-06-18/changelog.md)，PR #416 |
| 2025-11-25 | 不支持 | 延续移除状态 |
| 2026-07-28 | 不支持 | 延续移除状态 |

2025-03-26 版的 changelog 写的是 “Added support for JSON-RPC batching (PR #228)”；2025-06-18 版的 changelog 第一条是 “Remove support for JSON-RPC batching (PR #416)”。两个版本相隔不到三个月。

历史上，批量以 JSON 数组承载多条消息。现行规范的报文类型里没有批量数组，实现不应发送或依赖它。需要并发时，客户端可以并行发送多条独立的请求，用 `id` 关联响应。

规范 changelog 没有给出移除理由，下面是从工程角度的分析：批量的响应顺序不固定，通知又不需要响应，错误处理要区分“整批失败”和“单条失败”；在流式传输里，批量还会和 SSE 的事件边界纠缠。MCP 选择让一条 HTTP POST 或一行 stdio 只承载一条消息，关联逻辑退化成简单的 `id` 匹配。

## 六、2026-07-28 的报文变化

2026-07-28 版对报文层动了四处：`resultType`、每请求 `_meta`、`id` 唯一性规则，以及 server→client 请求的替代方案。这些变化与无状态化改版配套。

### 6.1 result 必须带 resultType

2026-07-28 版要求每个 `result` 带 `resultType` 字段。普通成功结果是 `"complete"`：

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "result": {
    "resultType": "complete",
    "content": [
      {
        "type": "text",
        "text": "报表已生成"
      }
    ],
    "isError": false
  }
}
```

需要客户端补充信息时，结果是 `"input_required"`：

```json
{
  "jsonrpc": "2.0",
  "id": 8,
  "result": {
    "resultType": "input_required",
    "inputRequests": {
      "github_login": {
        "method": "elicitation/create",
        "params": {
          "mode": "form",
          "message": "请输入 GitHub 用户名",
          "requestedSchema": {
            "type": "object",
            "properties": {
              "name": {
                "type": "string"
              }
            },
            "required": ["name"]
          }
        }
      }
    },
    "requestState": "AEAD-protected blob"
  }
}
```

规则：

- `"complete"` 表示请求完成，结果里是最终内容。
- `"input_required"` 表示请求未完成，结果里是 `InputRequiredResult`，携带 `inputRequests`、`requestState` 或两者。
- 客户端不认识的 `resultType` 必须按无效结果处理。
- 旧版服务器不返回 `resultType`，客户端必须把它当作 `"complete"`。

`input_required` 只允许出现在 `tools/call`、`resources/read`、`prompts/get` 三个客户端请求的响应里。客户端拿到后补齐输入，用新的请求 `id` 重试原请求；若结果里带 `requestState`，重试时原样带回，没有则不要自行添加。

### 6.2 每请求 `_meta` 携带协议版本与能力

2025-11-25 版靠 `initialize` 握手协商版本与能力，之后的请求共享握手结果。2026-07-28 版移除了握手，把协议版本与客户端能力放进每个请求的 `_meta`：

```json
{
  "jsonrpc": "2.0",
  "id": 9,
  "method": "tools/list",
  "params": {
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": {
        "name": "example-client",
        "version": "1.0.0"
      },
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

`protocolVersion` 与 `clientCapabilities` 是必填字段，缺一个就会被当作无效参数拒绝（`-32602`）。`clientInfo` 可选。服务端建议在每个结果的 `_meta` 里回 `io.modelcontextprotocol/serverInfo`，方便日志与调试。

版本不匹配时，服务端返回 `UnsupportedProtocolVersionError`（2026-07-28 版定义为 `-32022`）。客户端要选择新版协议时，可以先调用 `server/discover` 读取服务端支持的版本与能力，再发业务请求。

这条改动直接决定传输层的形态：请求自带元数据，服务端就不需要为每个连接保存握手状态，负载均衡可以把同一个客户端的请求分发到任意实例。

### 6.3 id 唯一性规则

2025-11-25 版：

> The request ID **MUST NOT** have been previously used by the requestor within the same session.

2026-07-28 版：

> The request ID **MUST NOT** match the ID of any other request the sender has issued and not yet received a response for.

差别在作用域。旧规则以会话为边界，一个 `id` 在会话内只能用一次；新规则只约束“在途请求”，收到响应后，该 `id` 就退出了禁止复用的范围。实现上，客户端维护一个未完成请求的 `id` 集合即可，不必随着会话增长而无限扩张。

### 6.4 server→client 请求改为 MRTR

2025-11-25 版里，服务器可以在 SSE 流或 stdio 上反向发请求，客户端用普通响应回复。2026-07-28 版取消了这条路径：服务器不得发起 JSON-RPC 请求，采样、elicitation、roots 统一走 Multi Round-Trip Requests（MRTR）。

| 能力 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 采样 | server 发 `sampling/createMessage` | `InputRequiredResult` 里的 `inputRequests` |
| 用户补充信息 | server 发 `elicitation/create` | `InputRequiredResult` 里的 `inputRequests` |
| 根目录 | server 发 `roots/list` | `InputRequiredResult` 里的 `inputRequests` |
| 客户端回复 | 普通 JSON-RPC response | 重试原请求，携带 `inputResponses` |

这张表解释了一个常见困惑：2026 版规范里，JSON-RPC 的通知仍可由服务器发往客户端，但服务器已经不再发起请求。双向能力被收进了“请求-响应”这一种模式，靠重试完成多轮交互。

## 七、与 REST / OpenAPI 的对比

### 7.1 为什么 MCP 不用 REST

REST 把操作建模成资源与 HTTP 方法：`GET /tools`、`POST /tools/{name}/call`。MCP 把操作收进请求体的 `method` 字段：所有工具共用 `tools/call`，工具名放在 `params.name`。

- **工具是动态的。** 一个 MCP Server 可以在运行时增减工具，客户端通过 `tools/list` 发现。如果每个工具对应一个 REST 端点，新增工具就要新增路由，网关、鉴权、监控都要跟着改；统一到 `tools/call` 之后，新增工具只改数据。
- **消息有方向。** MCP 需要服务器主动发通知，2025 版还需要服务器反向发请求。REST 的请求-响应模型没有内建这些方向，通常要靠轮询、webhook 或 WebSocket 补。
- **错误语义统一。** JSON-RPC 用 `error` 对象承载所有方法的错误，客户端只需要一套解析逻辑；REST 要对齐 HTTP 状态码、业务错误码与响应体格式。
- **流式是传输层的事。** Streamable HTTP 用 SSE 承载流，JSON-RPC 报文本身不变；REST 的流式约定通常要按接口单独设计。

REST 也能表达这些能力，代价是每个工具都要约定端点、方法、状态码和错误映射。MCP 选择把操作收进 `method` 字段，让协议层保持一层薄薄的分发逻辑。

### 7.2 对照表

| 维度 | REST + OpenAPI | JSON-RPC 2.0（MCP） |
| --- | --- | --- |
| 操作寻址 | HTTP 方法 + 路径 | 请求体里的 `method` |
| 接口描述 | OpenAPI 文档 | TypeScript schema / JSON Schema |
| 成功响应 | HTTP 状态码 + 资源表示 | `result` 对象 |
| 失败响应 | HTTP 状态码 + 错误体 | `error` 对象 |
| 服务端主动消息 | 轮询、webhook 或另行约定 | 通知；2025 版另有 server→client 请求 |
| 流式 | 分块传输或 SSE，按接口约定 | 传输层承载，Streamable HTTP 用 SSE |
| 工具调用 | 每个工具一组端点 | 统一 `tools/call` + `name` |

MCP 跑在 HTTP 上时，HTTP 仍然负责状态码、头部、连接管理。`Accept`、`MCP-Protocol-Version`、`Mcp-Session-Id` 这些头部属于传输层；请求体里的 `method` 与 `params` 属于 JSON-RPC 层。两层各管一段，排错时先看 HTTP 状态，再看 JSON-RPC 错误对象。

### 7.3 HTTP 状态码与 JSON-RPC 错误的分工

一个常见误区是把 HTTP 200 当成“业务成功”。在 Streamable HTTP 里，HTTP 200 只说明 HTTP 层成功；业务失败可能藏在一个 HTTP 200 的 `error` 对象里。反过来，HTTP 400 也可能携带一条结构完整的 JSON-RPC 错误。

| 层 | 表达方式 | 典型例子 |
| --- | --- | --- |
| HTTP | 状态码、响应头 | 403 Origin 校验失败、404 会话失效、405 不支持 GET |
| JSON-RPC | `result` 或 `error` 对象 | `-32602` 参数错误、`-32601` 方法不存在 |
| 工具 | `result.isError` | 工具执行失败，但请求本身合法 |

## 八、错误响应与工具错误的区分

### 8.1 JSON-RPC 错误

协议级错误用 `error` 响应。它表示请求本身有问题，或者服务器在处理请求时发生了协议层故障。

```json
{
  "jsonrpc": "2.0",
  "id": 10,
  "error": {
    "code": -32602,
    "message": "Invalid params",
    "data": {
      "field": "location",
      "reason": "must be a non-empty string"
    }
  }
}
```

### 8.2 工具执行错误

工具被成功调用，但执行过程中失败，用 `result.isError: true` 表达：

```json
{
  "jsonrpc": "2.0",
  "id": 11,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Invalid departure date: must be in the future."
      }
    ],
    "isError": true
  }
}
```

这时 JSON-RPC 层是成功的：请求合法、工具存在、服务器正常响应。失败信息放在工具结果里，客户端可以把它交给模型，让模型调整参数后重试。

### 8.3 两种错误的边界

| 维度 | JSON-RPC `error` | 工具 `isError: true` |
| --- | --- | --- |
| 出问题的层 | 协议层 | 工具执行层 |
| 典型原因 | 未知工具、参数结构错误、服务器异常 | API 失败、输入校验失败、业务逻辑错误 |
| 报文位置 | 顶层 `error` | `result` 内部 |
| 是否带 `id` | 带，且与请求一致 | 带，且与请求一致 |
| 模型能否看到 | 客户端 MAY 传给模型 | 客户端 SHOULD 传给模型 |
| 是否适合重试 | 修正请求结构后再试 | 模型可调整参数后重试 |

判断方法很简单：请求有没有被正确接收并路由到工具。没有，走 `error`；路由到了，工具自己失败，走 `isError`。工具结果的完整字段与 `structuredContent` 见 [Tools：工具调用](/mcp/tools)，逐条报文的抓包视角见 [协议报文看懂](/mcp/protocol-messages)。

## 九、小结

- MCP 的全部报文都是 JSON-RPC 2.0：请求、响应、通知三种结构，加上 `_meta` 扩展位。
- 请求的 `id` 必须是字符串或整数，MCP 禁止 `null`；响应通常必须带回同一个 `id`，并给出 `result` 或 `error`；通知不得带 `id`，也不得回复。
- `result` 必须是对象，`error.code` 必须是整数，`error.data` 类型不限。MCP 的方法名采用 `tools/call` 这样的斜杠命名空间。
- `_meta` 用来放协议级元数据，`io.modelcontextprotocol/` 与 `dev.mcp/` 等前缀保留给 MCP，`progressToken` 就放在这里。
- 批量请求在 2025-03-26 加入、2025-06-18 移除，现行规范不支持；并发靠多条独立请求与 `id` 关联。
- 2026-07-28 版要求 `resultType`、把协议版本与能力放进每请求 `_meta`、把 `id` 唯一性缩到在途请求，并用 MRTR 取代 server→client 请求。
- 协议错误与工具执行错误分属两层：前者用 JSON-RPC `error`，后者用 `isError: true`。

下一篇进入传输层，看这些报文如何通过 stdio 与 Streamable HTTP 送达：[1.5 传输层速览](/mcp/transports-overview)。
