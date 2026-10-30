# 2.1 Tools：工具调用（最常用）

Tools 是 MCP 中由模型决定何时调用的能力：server 把可执行的操作和参数 schema 暴露给 client，模型在对话中选择工具、填好参数，由 client 发起 `tools/call`。查数据库、调 API、执行计算、发消息，这些会改变外部状态或需要实时数据的动作，通常都落在 tools 上。

它是三原语里使用频率最高的一项。Resources 解决上下文从哪来，[Prompts](/mcp/prompts) 解决工作流如何被用户一键触发，Tools 解决模型能做什么。三者的控制权与副作用边界，先在这里划清，后面两篇会反复引用这张表。

## 一、三原语的分工

| 维度 | Tools | Resources | Prompts |
| --- | --- | --- | --- |
| 控制权 | model-controlled，模型决定是否调用 | application-driven，宿主应用决定如何纳入上下文 | user-controlled，用户显式选择 |
| 典型入口 | 模型根据对话自动选择 | 资源列表、搜索框、自动上下文策略 | slash command、菜单、按钮 |
| 是否产生副作用 | 可以产生 | 只读读取 | 不直接产生 |
| 主要方法 | `tools/list`、`tools/call` | `resources/list`、`resources/templates/list`、`resources/read`、`resources/subscribe` | `prompts/list`、`prompts/get` |
| 返回形态 | `content[]` 与可选的 `structuredContent` | `contents[]`，文本或 base64 blob | `messages[]`，每条是一个内容块 |
| 适合放什么 | 动作、查询、计算、写入 | 文件、数据库 schema、文档 | 固定流程、审查模板、写作指令 |

这张表的关键在控制权。模型能主动发起工具调用，因此工具的风险面最大；资源由宿主应用决定怎么读、何时读；提示词必须由用户选中才会展开。协议本身不强制任何 UI 形式，client 可以给工具加确认框，也可以把资源做成文件树，把提示词做成斜杠命令。

```mermaid
flowchart LR
    U["用户"] --> H["Host 应用"]
    H --> M["模型"]
    M -->|"选择工具与参数"| H
    H -->|"确认后发 tools/call"| S["MCP Server"]
    S -->|"CallToolResult"| H
    H -->|"工具结果回填上下文"| M
```

图中有一个容易忽略的点：模型不直接连接 server。它输出的是工具名与参数，真正发请求、做权限判断、弹确认框的是 host 里的 client。

## 二、定位与能力声明

规范把 tools 定义为 **model-controlled**：语言模型可以基于上下文和用户提示，自动发现并调用工具。规范同时说明，实现方可以用任何界面形式暴露工具，协议不规定具体的交互模型。

支持 tools 的 server 必须在初始化时声明能力：

```json
{
  "capabilities": {
    "tools": {
      "listChanged": true
    }
  }
}
```

`listChanged` 表示 server 是否会在工具列表变化时发通知。它的值决定 client 要不要监听 `notifications/tools/list_changed`，也决定列表缓存是否需要更短的 TTL 或轮询兜底。

工具调用涉及真实动作，规范在安全章节给出一条强提示：

> For trust & safety and security, there **SHOULD** always be a human in the loop with the ability to deny tool invocations.

工程上通常落成三件事：把当前暴露给模型的工具列出来、调用时给出明显的视觉反馈、对敏感操作弹确认。是否每一次调用都确认由产品决定，但“用户可以拒绝”这条能力应当保留。

## 三、tools/list：发现工具

client 通过 `tools/list` 获取工具清单。这个操作支持分页，请求可以带 `cursor`：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/list",
  "params": {
    "cursor": "optional-cursor-value"
  }
}
```

响应里的 `tools` 是工具定义数组，`nextCursor` 存在时表示还有下一页：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "tools": [
      {
        "name": "get_weather",
        "title": "Weather Information Provider",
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
        },
        "outputSchema": {
          "type": "object",
          "properties": {
            "temperature": { "type": "number" },
            "conditions": { "type": "string" }
          },
          "required": ["temperature", "conditions"]
        },
        "annotations": {
          "title": "Weather",
          "readOnlyHint": true,
          "destructiveHint": false,
          "idempotentHint": true,
          "openWorldHint": true
        },
        "execution": {
          "taskSupport": "optional"
        },
        "icons": [
          {
            "src": "https://example.com/weather-icon.png",
            "mimeType": "image/png",
            "sizes": ["48x48"]
          }
        ],
        "_meta": {
          "com.example/owner": "platform-team"
        }
      }
    ],
    "nextCursor": "next-page-cursor"
  }
}
```

工具定义的主要字段：

| 字段 | 必填 | 作用 |
| --- | --- | --- |
| `name` | 是 | 唯一标识，模型调用时用它匹配工具 |
| `title` | 否 | 给人看的名称，适合放在 UI |
| `description` | 否 | 给模型看的说明，决定它会不会选对工具 |
| `inputSchema` | 是 | 参数 JSON Schema，根节点必须是 object |
| `outputSchema` | 否 | 结构化输出的 JSON Schema |
| `annotations` | 否 | 行为提示，见第六节 |
| `execution` | 否 | 任务增强执行的支持情况，2025-11-25 版有 |
| `icons` | 否 | UI 图标 |
| `_meta` | 否 | 实现方自定义元数据 |

### 3.1 inputSchema 的硬约束

`inputSchema` 必须是合法的 JSON Schema 对象，不能是 `null`。规范要求工具参数始终是 JSON 对象，因此根节点的 `type` 必须是 `"object"`。没有 `$schema` 字段时，默认按 JSON Schema 2020-12 解释；也可以显式写 `$schema` 指定 draft-07 等版本。

无参数工具推荐写成显式拒绝额外属性的形式：

```json
{
  "name": "get_current_time",
  "description": "Returns the current server time",
  "inputSchema": {
    "type": "object",
    "additionalProperties": false
  }
}
```

`{ "type": "object" }` 也合法，但它会接受任意对象，模型多传一个字段也不会被 schema 挡住。无参工具用前者，能在校验层直接暴露参数误传。

### 3.2 命名规则

规范建议工具名满足以下条件：

- 长度 1 到 128 个字符，区分大小写；
- 只使用大小写 ASCII 字母、数字、下划线、连字符与点；
- 不含空格、逗号和其他特殊字符；
- 在单个 server 内唯一。

合法示例包括 `getUser`、`DATA_EXPORT_v2`、`admin.tools.list`。工具名是模型和代码共同依赖的稳定标识，发布后随意改名会破坏缓存、审计记录和调用方逻辑。

### 3.3 title 的优先级

工具显示名的优先级是 `title`、`annotations.title`、`name`。也就是说，顶层 `title` 最高，`annotations.title` 只在没有顶层标题时兜底，最后才退回 `name`。做 UI 时按这个顺序取，能保持和规范一致。

## 四、tools/call：调用工具

调用请求只需工具名与参数对象：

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

`arguments` 的值是任意 JSON 值组成的对象，具体形状由 `inputSchema` 约束。server 必须按 schema 校验，不认识的字段、类型不对的值都应当拒绝。

一个成功响应：

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Current weather in New York:\nTemperature: 72°F\nConditions: Partly cloudy"
      }
    ],
    "structuredContent": {
      "temperature": 22.5,
      "conditions": "Partly cloudy"
    },
    "isError": false,
    "_meta": {
      "com.example/cache": "hit"
    }
  }
}
```

`CallToolResult` 的字段：

| 字段 | 必填 | 含义 |
| --- | --- | --- |
| `content` | 是 | 非结构化结果，内容块数组，可以有多个不同类型的块 |
| `structuredContent` | 否 | 结构化结果，形状由 `outputSchema` 描述 |
| `isError` | 否 | 工具执行是否失败，缺省视为 `false` |
| `_meta` | 否 | 结果附加元数据 |

### 4.1 content 的五种内容块

| 类型 | 关键字段 | 用途 |
| --- | --- | --- |
| `text` | `text` | 纯文本结果，最常用 |
| `image` | `data`、`mimeType` | 图片，`data` 是 base64 |
| `audio` | `data`、`mimeType` | 音频，`data` 是 base64 |
| `resource_link` | `uri`、`name`，以及可选的 `title`、`description`、`mimeType`、`size` | 指向一个资源，client 可以再读取或订阅 |
| `resource` | `resource`，内含 `uri`、`mimeType` 与 `text` 或 `blob` | 直接内嵌资源内容 |

所有内容块都支持可选的 `annotations`，字段与 resources 的注解一致：`audience`、`priority`、`lastModified`。

`resource_link` 的一个例子：

```json
{
  "type": "resource_link",
  "uri": "file:///project/src/main.rs",
  "name": "main.rs",
  "description": "Primary application entry point",
  "mimeType": "text/x-rust"
}
```

这里返回的是引用，内容没有随响应传输。client 拿到 URI 后可以再发 `resources/read`，也可以订阅变化。规范特别注明：工具返回的 `resource_link` 不保证出现在 `resources/list` 的结果里，client 不能拿列表当作链接有效性的依据。

如果要直接携带内容，改用嵌入资源：

```json
{
  "type": "resource",
  "resource": {
    "uri": "file:///project/src/main.rs",
    "mimeType": "text/x-rust",
    "text": "fn main() {\n    println!(\"Hello world!\");\n}",
    "annotations": {
      "audience": ["user", "assistant"],
      "priority": 0.7,
      "lastModified": "2025-05-03T14:30:00Z"
    }
  }
}
```

嵌入资源适合小文件、配置片段、查询结果快照。大文件仍应走链接，避免单次响应撑爆上下文。

## 五、结构化输出

`outputSchema` 和 `structuredContent` 是一对：前者声明输出的 JSON Schema，后者承载实际数据。

规范的要求分两侧：

- server 提供 `outputSchema` 时，**MUST** 返回符合该 schema 的结构化结果；
- client **SHOULD** 用这个 schema 校验结构化结果。

一个带 outputSchema 的工具，其调用结果通常同时包含两份数据：

```json
{
  "jsonrpc": "2.0",
  "id": 5,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "{\"temperature\": 22.5, \"conditions\": \"Partly cloudy\", \"humidity\": 65}"
      }
    ],
    "structuredContent": {
      "temperature": 22.5,
      "conditions": "Partly cloudy",
      "humidity": 65
    }
  }
}
```

`content` 里的文本是同一份 JSON 的序列化结果，这样做是为了向后兼容：只认识 `content` 的旧 client 仍能拿到完整数据，支持结构化输出的新 client 可以直接读 `structuredContent`，不必再解析字符串。

2025-11-25 版的 schema 把 `structuredContent` 定义为 JSON 对象，`outputSchema` 的根节点也限制为 object。2026-07-28 版放宽为任意 JSON 值，详见第十节。

还有一点容易混淆：`structuredContent` 是 server 产出的结果数据，与 LLM 领域的“结构化输出”（用 schema 约束模型生成）是两回事。前者描述工具返回什么，后者约束模型怎么生成。

## 六、annotations：行为提示

`ToolAnnotations` 用四个布尔字段描述工具行为，外加一个可选的 `title`：

| 字段 | 默认值 | 语义 |
| --- | --- | --- |
| `readOnlyHint` | `false` | 为 `true` 时，工具不修改环境 |
| `destructiveHint` | `true` | 为 `true` 时，工具可能执行破坏性更新；为 `false` 时只做追加式更新。仅在 `readOnlyHint == false` 时有意义 |
| `idempotentHint` | `false` | 为 `true` 时，用相同参数重复调用不会产生额外影响。仅在 `readOnlyHint == false` 时有意义 |
| `openWorldHint` | `true` | 为 `true` 时，工具会与开放世界的外部实体交互；为 `false` 时交互域是封闭的 |
| `title` | 无 | 工具的人类可读标题 |

默认值值得记住：一个没写 annotations 的工具，按规范会被理解为“可能写、可能破坏、不保证幂等、面向开放世界”。这是偏保守的默认，适合让 client 先弹确认。

`openWorldHint` 常被忽略。规范给的对照是：网页搜索面向开放世界，记忆工具面向封闭域。前者结果不可穷举、可能受外部影响，后者只在本系统内操作。这个区分会影响 client 是否要对结果做额外可信度处理。

规范对 annotations 的定性非常明确：

> NOTE: all properties in ToolAnnotations are **hints**. They are not guaranteed to provide a faithful description of tool behavior (including descriptive properties like `title`). Clients should never make tool use decisions based on ToolAnnotations received from untrusted servers.

配合另一句：来自不可信 server 的 annotations，client **MUST** 视为不可信。也就是说，`readOnlyHint: true` 不能成为自动放行的唯一依据；它只适合在已建立信任的 server 上减少确认弹窗。对来源不明的 server，仍要按真实权限和沙箱策略处理。

## 七、错误处理

工具调用有两条错误通道，边界要分清。

| 通道 | 形态 | 典型场景 | 模型能否自纠 |
| --- | --- | --- | --- |
| 协议错误 | JSON-RPC `error` 对象 | 未知工具、请求结构不合法、server 内部错误 | 通常不能 |
| 工具执行错误 | `result.isError: true` | API 失败、参数格式错误、业务规则不满足 | 通常能 |

未知工具属于协议错误，规范示例用 `-32602`：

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

工具执行失败则放回结果里，让模型看见失败原因：

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "Invalid departure date: must be in the future. Current date is 08/08/2025."
      }
    ],
    "isError": true
  }
}
```

规范的建议是：client **SHOULD** 把工具执行错误交给模型，让它调整参数后重试；协议错误 **MAY** 交给模型，但模型能恢复的概率低。实践里，`isError` 的文本要写成“哪里错、应该怎么改”，例如给出合法范围、期望格式、当前值。只写 `failed` 对模型没有帮助。

## 八、列表变更通知

server 声明 `listChanged: true` 后，工具列表变化时应当发通知：

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/tools/list_changed"
}
```

client 收到后重新调用 `tools/list`，刷新本地缓存和模型可见的工具清单。通知不带变化详情，因此刷新是整体重拉；如果工具数量多，可以结合分页和短期缓存，避免每次变更都全量重建。

工具列表变化常见于三种情况：server 动态注册了新工具、权限变化导致部分工具不可见、后端插件启停。通知机制让 client 不必轮询，但它只是“有变化”的信号，不保证顺序，也不携带差异。

## 九、安全边界

工具是模型能触达外部系统的手，安全责任由 client 与 server 分担。

client 侧：

- 对敏感操作要求用户确认，并允许拒绝；
- 调用前把工具入参展示给用户，防止恶意或误发的数据外泄；
- 对工具结果做校验再交给模型，避免把不可信内容直接当成指令；
- 为调用设置超时，避免长时间挂起。

server 侧规范写的是 MUST：

- 校验所有工具输入；
- 实现访问控制；
- 对工具调用限流；
- 净化工具输出。

这四项里，输入校验和访问控制最容易做浅。schema 校验只保证形状，权限判断仍要按调用者身份、资源归属、操作范围逐项检查。限流要区分读操作与写操作，写操作还需要考虑重复提交。输出净化则针对注入：工具返回的网页、文件、数据库字段都可能包含诱导模型的文本，client 应把它当作数据，不当作更高优先级指令。

## 十、2026-07-28 的变化

2025-11-25 是当前生态里最常见的一代，2026-07-28 对 tools 做了几处调整。写新实现或升级 SDK 时，需要知道这些差异。

::: warning 版本差异
2026-07-28 要求所有结果带 `resultType`；把 `inputSchema`、`outputSchema` 放宽到 JSON Schema 2020-12 的更多关键字；`tools/list` 增加 `ttlMs` 与 `cacheScope`；工具列表变更通知改由 `subscriptions/listen` 订阅。这一版同时移除了 initialize 握手，能力声明改由 `server/discover` 的 `DiscoverResult` 承载。下面逐项说明。
:::

### 10.1 resultType

每个结果都要带 `resultType`。普通结果取 `"complete"`，需要多轮往返时取 `"input_required"`：

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "resultType": "complete",
    "content": [
      {
        "type": "text",
        "text": "ok"
      }
    ],
    "isError": false
  }
}
```

client 收到旧版本 server 的结果、发现没有 `resultType` 时，必须按 `"complete"` 处理。这个兼容规则让新 client 能同时接新旧 server。

### 10.2 schema 放宽

SEP-2106 放宽了 schema 限制：

- `inputSchema` 根节点仍必须是 `"type": "object"`，但除此之外可以使用任意 JSON Schema 2020-12 关键字，包括 `oneOf`、`anyOf`、`allOf`、`not`、`if`/`then`/`else`、`$ref`、`$defs`、`$anchor`；
- `outputSchema` 可以是任意合法的 JSON Schema 2020-12，不再限制根节点为 object；
- `structuredContent` 可以是任意 JSON 值，包括对象、数组、字符串、数字、布尔与 `null`。

这组变化让工具能表达联合类型、条件约束和顶层数组输出，但也提高了 client 校验器的要求。2026-07-28 还补了 `$ref` 解析要求，client 在校验前要能正确解析引用。

### 10.3 列表缓存

`tools/list` 的结果新增两个必填字段（SEP-2549）：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "resultType": "complete",
    "tools": [],
    "ttlMs": 300000,
    "cacheScope": "public"
  }
}
```

`ttlMs` 是毫秒级的缓存新鲜度提示，语义接近 HTTP 的 `Cache-Control: max-age`；`cacheScope` 取 `"public"` 或 `"private"`，后者表示只能在同一个授权上下文内复用缓存。两者与 `listChanged` 通知互补：TTL 管短期复用，通知管失效。

同版还要求 `tools/list` 的结果不能随连接变化，可以随请求的授权变化；server 应当按确定性顺序返回工具，方便 client 缓存，也提高模型侧 prompt cache 的命中率。

### 10.4 订阅与任务

2026-07-28 用 `subscriptions/listen` 统一承载变更通知。client 在请求里打开 `toolsListChanged`，工具变化时从这条长连接上收到 `notifications/tools/list_changed`。旧的“声明 listChanged 后直接推送”仍然描述语义，但传输路径换成了订阅流。

任务增强执行（task-augmented execution）从核心协议移到 `io.modelcontextprotocol/tasks` 扩展，核心 `Tool` 里不再有 `execution` 字段。用到长任务工具的读者，需要单独看该扩展。

## 十一、设计一个好工具

以下内容属于工程经验，规范没有强制。目标是让模型选得准、参数填得对、失败后能恢复。

### 11.1 描述写清楚三件事

工具描述至少要回答：这个工具做什么、什么时候该用、返回什么。模型靠描述做选择，含糊的描述会让它在相近工具之间反复试错。

一个可用的写法：

```text
Search the internal knowledge base and return the most relevant articles.

Use this when the user asks about company policies, onboarding, or IT setup.
Do not use it for web search or for questions about customer accounts.

Returns a list of articles with title, URL, and a short excerpt.
```

描述里写清适用与不适用范围，比堆关键词有效。返回形态也要写，模型才知道调用后能拿到什么。参数级别的描述放在 `inputSchema` 的 `description` 里，尤其要写单位、格式、取值范围和默认值。

### 11.2 参数粒度

参数设计的常见错误是把多个动作塞进一个工具，用 `action` 字段分流。这样看似工具数量少，实际让 schema 变成大联合体，模型容易选错分支，校验也难写。

更稳的做法是按动作拆工具：`create_ticket`、`update_ticket`、`close_ticket` 分开，共享的参数用 `$ref` 复用。工具数量增加会占用上下文，但换来的是清晰的选择边界。工具很多时，可以按会话或权限动态暴露子集，配合 `list_changed` 更新。

参数尽量扁平，避免深层嵌套。模型填充多层嵌套对象时更容易出错。枚举、日期格式、ID 前缀这些约束写进 schema，让错误在协议层就被挡住。

### 11.3 幂等性与重试

网络超时、client 重连、模型重试都会造成重复调用。写操作要明确幂等策略：

- 查询类工具标 `readOnlyHint: true`，client 可以安全重试；
- 创建类工具接受客户端生成的幂等键，重复键返回同一结果；
- 更新类工具用版本号或条件更新，避免覆盖并发修改；
- 删除类工具标 `destructiveHint: true`，让 client 有机会确认。

annotations 要如实填写。把写操作标成只读，短期能减少确认弹窗，长期会破坏 client 的自动化策略和审计。

### 11.4 错误语义

错误信息是给模型看的接口。可恢复的输入问题走 `isError: true`，并给出修正方向；请求结构错误、未知工具、server 崩溃走协议错误。不要把业务失败包装成成功响应，也不要把所有失败都塞进 JSON-RPC error，否则模型看不到细节，无法自纠。

一个实用的检查清单：

- 错误文本是否包含字段名、当前值、期望格式；
- 是否区分“重试也没用”和“改参数可重试”；
- 是否避免把内部堆栈、密钥、SQL 语句原样返回；
- 是否对同一类错误保持稳定的措辞，方便模型学习。

### 11.5 输出设计

有稳定结构的工具尽量提供 `outputSchema`，并同时给文本序列化结果。结构化数据便于程序消费，文本结果保证旧 client 和纯文本模型仍可用。输出字段用稳定命名，避免把内部数据库列名直接暴露；对外字段一旦发布，改动要考虑兼容。

## 十二、小结

- Tools 是 model-controlled 能力，模型选择工具与参数，client 负责实际调用、确认与权限判断。
- server 必须声明 `tools` 能力，`listChanged` 决定是否支持列表变更通知。
- `tools/list` 返回工具定义与分页游标；`inputSchema` 根节点必须是 object，无参工具推荐 `additionalProperties: false`。
- `tools/call` 的结果由 `content[]`、可选的 `structuredContent` 与 `isError` 组成，内容块支持文本、图片、音频、资源链接与嵌入资源。
- `outputSchema` 约束 `structuredContent`，server 必须符合，client 应当校验；同时返回文本 JSON 是向后兼容的常规做法。
- annotations 只是提示，来自不可信 server 时必须视为不可信；默认值偏保守。
- 协议错误用 JSON-RPC `error`，工具执行错误用 `isError: true`，后者才适合交给模型自纠。
- 2026-07-28 引入 `resultType`、列表缓存字段、更宽的 JSON Schema 支持，并把变更通知迁到 `subscriptions/listen`。

下一篇讲 [Resources](/mcp/resources)：同样是把外部数据接进模型，控制权从模型转到宿主应用，读取方式也换成 URI。
