---
description: MCP 协议版本演进：2025-11-25 到 2026-07-28 的无状态化改版，涵盖握手与会话移除、每请求 _meta、server discover、resultType 与 MRTR、subscriptions listen、错误码调整和迁移清单。
---

# 版本演进：从 2025-11-25 到 2026-07-28

本专栏以 **2025-11-25 版**为叙事主线，因为它仍是生态里现成 Server、教程和客户端最常见的一代。2026-07-28 版做了一次无状态化大改，差异集中在这一页。

读者只需要记住一条判断方法：

| 看到的特征 | 对应版本 |
| --- | --- |
| `initialize` 握手、`notifications/initialized`、`ping`、`Mcp-Session-Id` | 2025-11-25 及更早 |
| 每请求 `_meta`、`server/discover`、`resultType`、`subscriptions/listen` | 2026-07-28 |

其他章节遇到行为变化时，只留一句「2026 版改用 X，详见本页」，不再重复展开。

## 一、版本时间线

| 版本 | 关键变化 |
| --- | --- |
| `2024-11-05` | 初始版本，三原语与 stdio / HTTP+SSE |
| `2025-03-26` | 加入 JSON-RPC 批量请求，引入 OAuth 2.1 |
| `2025-06-18` | 移除批量请求，补充结构化工具输出 |
| `2025-11-25` | 引入 Tasks、`execution`、图标等，生态最普及的一代 |
| `2026-07-28` | 无状态化：删握手、删会话、删 ping，新增 `server/discover` |

批量请求在仓库里只活了不到三个月，现行两代都不支持。并发请发多条独立请求，用 `id` 关联。

## 二、核心变化：无状态协议

2026-07-28 把 MCP 从「先建会话再通信」改成「每个请求自带上下文」。

**删除的东西：**

- `initialize` 与 `notifications/initialized` 握手；
- 协议级会话，以及 Streamable HTTP 的 `Mcp-Session-Id`；
- `ping` 心跳；
- HTTP GET 端点、SSE 的 `Last-Event-ID` 与事件 ID 重放；
- `resources/subscribe` / `resources/unsubscribe`；
- `logging/setLevel`。

**换上的机制：**

| 原来 | 现在 |
| --- | --- |
| 握手协商版本与能力 | 每个请求在 `params._meta` 里携带 |
| `initialize` 响应返回服务端能力 | `server/discover` 公布 |
| 会话 ID 维持跨请求状态 | 服务端签发显式句柄，作为普通工具参数传递 |
| GET SSE 流 + 资源订阅 | `subscriptions/listen` 长连接流 |
| 服务端反向发请求 | Multi Round-Trip Requests（MRTR），客户端重试原请求 |

一条连接不再构成会话。同一 stdio 进程、同一条 HTTP 连接上可以交错处理互不相关的请求，负载均衡可以把请求分到任意实例。

## 三、每请求 `_meta`

每个客户端请求都要在 `params._meta` 里带协议版本与能力：

| 键 | 必填 | 说明 |
| --- | --- | --- |
| `io.modelcontextprotocol/protocolVersion` | 是 | 本次请求使用的版本 |
| `io.modelcontextprotocol/clientCapabilities` | 是 | 与本次请求相关的客户端能力 |
| `io.modelcontextprotocol/clientInfo` | 否 | 客户端名称与版本，建议每次带 |
| `io.modelcontextprotocol/logLevel` | 否 | 本次请求希望的最低日志级别 |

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

缺少必填字段时，服务端返回 `-32602`；走 HTTP 时状态码为 `400`。`clientInfo` 与 `serverInfo` 由发送方自报，协议不做验证，只能用于展示、日志与排错。

## 四、服务发现：server/discover

服务端必须实现 `server/discover`，用它公布支持的版本、能力与身份。客户端可以在首个业务请求之前调用，先选定版本。

```json
{
  "jsonrpc": "2.0",
  "id": "discover-1",
  "result": {
    "resultType": "complete",
    "supportedVersions": ["2026-07-28"],
    "capabilities": { "tools": {}, "resources": {} },
    "instructions": "This server provides weather and resource utilities.",
    "ttlMs": 3600000,
    "cacheScope": "public"
  }
}
```

`ttlMs` 与 `cacheScope` 让客户端可以缓存发现结果。同时支持新旧两代的客户端，在 stdio 上可以先发 `server/discover` 探测，失败再回退到 `initialize`。

## 五、结果类型与 MRTR

每个结果都要带 `resultType`：

- `"complete"`：请求完成，结果是最终内容；
- `"input_required"`：还缺输入，结果里带 `inputRequests`、`requestState` 或两者。

`input_required` 只出现在 `tools/call`、`resources/read`、`prompts/get` 的响应里。客户端补齐输入后，用新的请求 `id` 重试原请求。`requestState` 必须原样带回，没有就不要自行添加。

旧版服务端不返回 `resultType`，客户端必须按 `"complete"` 处理。这条兼容规则让新客户端能同时接新旧服务端。

2025 版里服务端可以通过 `sampling/createMessage`、`elicitation/create`、`roots/list` 反向请求客户端。2026 版禁止服务端发起 JSON-RPC 请求，这三类能力统一收进 `InputRequiredResult`，由客户端重试完成多轮交互。

## 六、通知订阅：subscriptions/listen

2026 版用一条 `subscriptions/listen` 长连接流替代 GET 流和资源订阅。客户端在请求里声明要接收哪些通知：

| 字段 | 接收的通知 |
| --- | --- |
| `toolsListChanged` | `notifications/tools/list_changed` |
| `promptsListChanged` | `notifications/prompts/list_changed` |
| `resourcesListChanged` | `notifications/resources/list_changed` |
| `resourceSubscriptions` | 指定 URI 的 `notifications/resources/updated` |

服务端先回 `notifications/subscriptions/acknowledged`，确认接受的通知子集。后续通知在 `_meta` 里带 `io.modelcontextprotocol/subscriptionId`，值就是订阅请求的 `id`。stdio 只有一条通道，客户端靠这个字段分派。

`notifications/progress` 与 `notifications/message` 属于请求级通知，继续走各自请求的响应流。

## 七、HTTP 传输的变化

| 维度 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 端点方法 | POST + GET | 仅 POST |
| 会话 | `Mcp-Session-Id` | 移除 |
| 初始化 | `initialize` 握手 | 每请求 `_meta` + `server/discover` |
| 请求头 | `MCP-Protocol-Version` | 增加 `Mcp-Method`、`Mcp-Name` |
| 服务端反向请求 | SSE 流上直接发 | 禁止，改 MRTR |
| 长连接通知 | GET SSE 流 | `subscriptions/listen` |
| 断流恢复 | `Last-Event-ID` 重放 | 移除，用新 `id` 重发 |

2026 版要求把关键字段镜像到 HTTP 头，方便网关在不解析 body 的情况下路由：

| 头 | 来源 |
| --- | --- |
| `MCP-Protocol-Version` | body `_meta` 里的协议版本 |
| `Mcp-Method` | `method` |
| `Mcp-Name` | `params.name` 或 `params.uri` |

头与 body 不一致时返回 `400` 与 `HeaderMismatch`（`-32020`）。`Mcp-Name` 含非 ASCII 时用 `=?base64?...?=` 包裹。

旧客户端发来的 GET、DELETE 请求，2026 服务端应返回 `405`；`Mcp-Session-Id` 与 `Last-Event-ID` 直接忽略。断流后客户端用新请求 ID 重发，有副作用的工具先确认幂等。

## 八、工具 schema 与列表缓存

- `inputSchema` 根节点仍必须是 object，但可用全部 JSON Schema 2020-12 关键字，包括 `oneOf`、`anyOf`、`not`、`if`/`then`/`else`、`$ref`、`$defs`；
- `outputSchema` 不再限制根节点为 object；
- `structuredContent` 可以是任意 JSON 值；
- `tools/list` 结果新增 `ttlMs` 与 `cacheScope`，语义分别接近 HTTP 的 `max-age` 与 `private`/`public` 缓存范围；
- 列表结果不能随连接变化，只随请求的授权变化，服务端应按确定性顺序返回。

客户端校验器要能解析 `$ref`，否则放宽后的 schema 会校验失败。

## 九、错误码调整

| 场景 | 2026-07-28 行为 |
| --- | --- |
| 缺少必填 `_meta` 字段 | `-32602`，HTTP 400 |
| 客户端能力未声明 | `-32021` MissingRequiredClientCapability |
| 协议版本不支持 | `-32022` UnsupportedProtocolVersion |
| HTTP 头与 body 不一致 | `-32020` HeaderMismatch |
| 资源不存在 | 从 `-32002` 改为 `-32602` |

`-32000`～`-32019` 划为历史遗留区，新代码不再分配；`-32020`～`-32099` 保留给 MCP。新版服务端不得再发 `-32002` 与 `-32042`，新版客户端应继续接受旧服务端发来的这两个码。

## 十、弃用清单

| 项目 | 状态 | 替代方向 |
| --- | --- | --- |
| roots | Deprecated | 工具参数、资源 URI 或服务端配置 |
| sampling | Deprecated | 直接对接 LLM 提供方 API |
| logging | Deprecated | stderr 或 OpenTelemetry |
| HTTP+SSE | Deprecated | Streamable HTTP |
| tasks | 移出核心 | `io.modelcontextprotocol/tasks` 扩展 |

弃用不等于立即失效。弃用窗口内这些能力仍可用，新实现不要再增加支持。

## 十一、迁移清单

**客户端：**

- 每个请求带齐必填 `_meta`；
- 需要选版时先调 `server/discover`；
- 结果没有 `resultType` 时按 `complete` 处理；
- 断流后用新 `id` 重发，把 `subscriptions/listen` 纳入重连流程；
- 校验头与 body 一致性，别只信头。

**服务端：**

- 去掉进程内会话依赖，跨调用状态改成显式句柄；
- 对旧客户端的 GET、DELETE 返回 405；
- 校验 `MCP-Protocol-Version` 与 body 版本一致；
- SSE 响应加 `X-Accel-Buffering: no`，长连接按需发注释行保活。

**网关：**

- 不要按会话 ID 路由，新版本没有这个头；
- 要按 `Mcp-Method`、`Mcp-Name` 做策略时，先确认版本头表明服务端会做头体校验。

下一站：[附录：参考链接与规范索引](/mcp/appendix)。
