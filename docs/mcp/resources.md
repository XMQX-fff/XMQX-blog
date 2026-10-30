# 2.2 Resources：只读资源读取（文件、数据库、文档）

Resources 是 MCP 中由宿主应用决定如何使用的只读上下文，用 URI 标识，内容可以是文本或 base64 编码的二进制。文件、数据库 schema、接口文档、配置片段都适合做成资源：server 负责把它们暴露出来，client 决定哪些进入模型上下文、以什么方式进入。

这篇按“怎么选、怎么用、怎么实现”的顺序展开。三原语的控制权对照先看[Tools 篇](/mcp/tools)第一节，这里只保留结论：tools 由模型决定调用，resources 由宿主应用决定读取，prompts 由用户显式选择。

## 一、定位：application-driven

规范把 resources 定义为 **application-driven**：宿主应用根据自己的需要，决定如何把资源纳入上下文。规范列出的典型做法有三类：

- 在 UI 中以树或列表展示，让用户显式选择；
- 提供搜索和过滤，让用户在海量资源中定位；
- 按启发式规则或模型的选择自动纳入上下文。

第三种做法容易让人误以为资源也是模型控制的。实际链路是：模型可以影响“选哪个”，读取动作仍由 client 发起，`resources/read` 的方法调用权在宿主应用手里。协议没有给模型一个直接读取资源的工具接口；如果产品希望模型自主取文件，通常会再包一层 tool。

| 维度 | Tools | Resources | Prompts |
| --- | --- | --- | --- |
| 控制权 | model-controlled | application-driven | user-controlled |
| 发起者 | 模型选择，client 执行 | 宿主应用 | 用户显式选择 |
| 典型入口 | 对话中的自动工具调用 | 资源树、搜索框、自动上下文 | slash command、菜单 |
| 主要方法 | `tools/list`、`tools/call` | `resources/list`、`resources/templates/list`、`resources/read`、`resources/subscribe` | `prompts/list`、`prompts/get` |
| 副作用 | 可以产生 | 只读 | 不直接产生 |
| 返回 | `content[]`、`structuredContent` | `contents[]` | `messages[]` |

```mermaid
sequenceDiagram
    autonumber
    participant H as Host 应用
    participant C as MCP Client
    participant S as MCP Server

    H->>C: 需要可用资源清单
    C->>S: resources/list
    S-->>C: resources + nextCursor
    H->>C: 用户选择 README.md
    C->>S: resources/read { uri }
    S-->>C: contents [text]
    C-->>H: 纳入模型上下文
```

图中的分界线很重要：发现与读取都由 client 发起，宿主应用掌握“读不读、读哪些、放进哪段上下文”的决定权。

## 二、能力声明

支持 resources 的 server 必须在初始化时声明 `resources` 能力：

```json
{
  "capabilities": {
    "resources": {
      "subscribe": true,
      "listChanged": true
    }
  }
}
```

两个子能力相互独立，可以只开一个：

| 子能力 | 含义 | 开启后 server 要做什么 |
| --- | --- | --- |
| `subscribe` | client 可以订阅单个资源的变化 | 处理 `resources/subscribe` 与 `resources/unsubscribe`，变化时发 `notifications/resources/updated` |
| `listChanged` | server 会在资源列表变化时通知 | 发送 `notifications/resources/list_changed` |

两者都不支持时，声明空对象 `resources: {}` 即可。这时 client 仍然可以调用 `resources/list` 和 `resources/read`，只是不能订阅单资源变化，也不该期待列表变更通知。client 应当先看能力位，再决定是否调用订阅方法。

## 三、Resource 数据模型

`Resource` 描述一个 server 能读取的资源：

| 字段 | 必填 | 含义 |
| --- | --- | --- |
| `uri` | 是 | 资源唯一标识，按 URI 语法解析 |
| `name` | 是 | 程序化使用的名称，也是缺少 `title` 时的显示名 |
| `title` | 否 | 给人看的名称 |
| `description` | 否 | 资源说明，可作为给模型的提示 |
| `mimeType` | 否 | 内容类型 |
| `size` | 否 | 原始内容字节数，base64 编码或分词之前的大小 |
| `icons` | 否 | UI 图标数组 |
| `annotations` | 否 | `audience`、`priority`、`lastModified` |
| `_meta` | 否 | 实现方自定义元数据 |

字段组合可参考第四节的 `resources/list` 响应示例。`size` 用原始字节数，方便宿主估算上下文占用。如果内容会动态变化，这个值只能算提示，client 不应把它当作强约束。

## 四、resources/list：列出资源

发现资源用 `resources/list`，支持分页：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "resources/list",
  "params": {
    "cursor": "optional-cursor-value"
  }
}
```

响应：

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "resources": [
      {
        "uri": "file:///project/README.md",
        "name": "README.md",
        "title": "Project Documentation",
        "description": "Project overview and setup guide",
        "mimeType": "text/markdown",
        "size": 4821,
        "annotations": {
          "audience": ["user", "assistant"],
          "priority": 0.8,
          "lastModified": "2025-01-12T15:00:58Z"
        }
      }
    ],
    "nextCursor": "eyJwYWdlIjogMn0="
  }
}
```

`nextCursor` 存在就继续请求，把它原样放进下一次的 `cursor`，直到响应里没有 `nextCursor`。分页大小由 server 决定，client 不能假设固定条数。

资源很多时，列表接口只应返回元数据，别把内容塞进 `description`。真正的内容留给 `resources/read`，这样列表可以缓存、可以快速过滤，也不会在启动时把上下文撑满。

## 五、资源模板与 completion

固定资源用 `resources/list` 列出。参数化的资源族用 `resources/templates/list` 暴露模板：

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "resources/templates/list"
}
```

响应：

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "result": {
    "resourceTemplates": [
      {
        "uriTemplate": "file:///{path}",
        "name": "Project Files",
        "title": "Project Files",
        "description": "Access files in the project directory",
        "mimeType": "application/octet-stream",
        "icons": [
          {
            "src": "https://example.com/folder-icon.png",
            "mimeType": "image/png",
            "sizes": ["48x48"]
          }
        ]
      }
    ],
    "nextCursor": "next-page-cursor"
  }
}
```

`uriTemplate` 遵循 RFC 6570，`{path}` 是模板变量。client 拿到模板后，用具体值展开成真实 URI，再发 `resources/read`。模板本身不能直接读，读取的永远是展开后的 URI。

### 5.1 用 completion 补全模板参数

server 声明 `completions` 能力后，client 可以在用户输入参数时请求补全：

```json
{
  "capabilities": {
    "completions": {}
  }
}
```

补全请求通过 `ref/resource` 指向模板，`argument.name` 对应模板变量：

```json
{
  "jsonrpc": "2.0",
  "id": 6,
  "method": "completion/complete",
  "params": {
    "ref": {
      "type": "ref/resource",
      "uri": "file:///{path}"
    },
    "argument": {
      "name": "path",
      "value": "src/ma"
    }
  }
}
```

响应：

```json
{
  "jsonrpc": "2.0",
  "id": 6,
  "result": {
    "completion": {
      "values": ["src/main.rs", "src/main_test.rs"],
      "total": 2,
      "hasMore": false
    }
  }
}
```

`values` 最多 100 条，按相关性排序；`total` 是可选的匹配总数，`hasMore` 表示是否还有更多。多参数模板可以带 `context.arguments`，把已经确定的参数值作为上下文传过去。补全属于交互辅助，client 不应把没补全的参数当成非法；用户仍可自由输入。

## 六、resources/read：读取内容

读取请求只需要 URI：

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "resources/read",
  "params": {
    "uri": "file:///project/README.md"
  }
}
```

文本内容放在 `text` 字段：

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "contents": [
      {
        "uri": "file:///project/README.md",
        "mimeType": "text/markdown",
        "text": "# Project\n\nRun `npm install` to get started."
      }
    ]
  }
}
```

二进制内容放在 `blob` 字段，值是 base64：

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "contents": [
      {
        "uri": "file:///assets/logo.png",
        "mimeType": "image/png",
        "blob": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3Q6wAAAABJRU5ErkJggg=="
      }
    ]
  }
}
```

`contents` 是数组，一次读取可以返回多个内容项。适合目录、聚合文档、一个逻辑资源对应多个底层文件的场景。`text` 与 `blob` 二选一：能表示为文本的用 `text`，二进制用 `blob`。

### 6.1 文本与二进制

| 形态 | 字段 | 编码 | 适用 |
| --- | --- | --- | --- |
| 文本 | `text` | 原文 | Markdown、JSON、源码、日志 |
| 二进制 | `blob` | base64 | 图片、PDF、压缩包、音视频 |

base64 会膨胀约三分之一，大文件读取要考虑传输和上下文成本。资源内容进入模型上下文前，client 通常还要做截断、摘要或转成引用，具体策略由宿主应用决定。

## 七、订阅与变更通知

资源会变化。server 声明 `subscribe: true` 后，client 可以对单个 URI 订阅：

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "method": "resources/subscribe",
  "params": {
    "uri": "file:///project/README.md"
  }
}
```

成功时返回空的 result：

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "result": {}
}
```

此后资源变化，server 发送：

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/resources/updated",
  "params": {
    "uri": "file:///project/README.md"
  }
}
```

规范明确：只有 client 之前发过 `resources/subscribe`，server 才应发送对应 URI 的 [`notifications/resources/updated`](https://modelcontextprotocol.io/specification/2025-11-25/server/resources.md#subscriptions)。没订阅就推送，属于越界。

取消订阅用 `resources/unsubscribe`：

```json
{
  "jsonrpc": "2.0",
  "id": 5,
  "method": "resources/unsubscribe",
  "params": {
    "uri": "file:///project/README.md"
  }
}
```

列表变化则走另一条通知：

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/resources/list_changed"
}
```

两者要分清：`list_changed` 表示“资源清单变了”，可能是新增、删除或重命名；`updated` 表示“某个已订阅资源的内容变了”。收到 `list_changed` 后重新拉列表；收到 `updated` 后重新读对应 URI。

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant S as Server

    C->>S: resources/subscribe { uri }
    S-->>C: result {}
    Note over S: 资源内容发生变化
    S--)C: notifications/resources/updated { uri }
    C->>S: resources/read { uri }
    S-->>C: contents
    C->>S: resources/unsubscribe { uri }
```

订阅粒度是具体 URI；`file:///{path}` 这样的模板不能直接订阅，必须先展开成具体 URI。

## 八、annotations：使用提示

Resources、ResourceTemplate 与内容块都支持同一套注解：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `audience` | `("user" \| "assistant")[]` | 目标受众，可以同时包含两者 |
| `priority` | number | 重要程度，0.0 到 1.0；1 表示几乎必需，0 表示完全可选 |
| `lastModified` | string | 最后修改时间，ISO 8601 格式，例如 `2025-01-12T15:00:58Z` |

client 可以用这些字段做三件事：按受众过滤、按优先级决定上下文预算、按修改时间排序或展示。访问控制由 server 的权限检查负责；`audience: ["assistant"]` 不意味着用户无权查看，只表示这段内容更适合给模型。

## 九、常见 URI scheme

规范列出了几个标准 scheme，并允许自定义：

| scheme | 用途 | 注意 |
| --- | --- | --- |
| `https://` | 表示 web 上可访问的资源 | 仅当 client 能自行抓取时使用；否则改用其他 scheme 或自定义 scheme |
| `file://` | 类文件系统资源 | 不必映射真实文件系统；目录可用 XDG MIME 类型 `inode/directory` |
| `git://` | Git 版本控制集成 | 由 server 解释具体语义 |
| 自定义 scheme | 业务专属资源 | 必须符合 RFC 3986 |

`https://` 的边界值得强调。如果资源必须经过 MCP server 读取、鉴权或转换，就不该标成 `https://` 让 client 直接抓。server 应改用自定义 scheme，或者用 `file://` 这类由 server 解释的标识。反过来，如果内容本来就是公开网页，client 直接抓更省一次转发，`https://` 合适。

`file://` 不要求对应真实磁盘。一个内存中的文档、数据库里的一行记录，都可以用 `file://` 风格的 URI 表示，只要 server 能解释。目录资源建议标 `inode/directory`，避免 client 把它当普通文件读取。

## 十、错误处理

2025-11-25 版规定资源不存在返回 `-32002`：

```json
{
  "jsonrpc": "2.0",
  "id": 5,
  "error": {
    "code": -32002,
    "message": "Resource not found",
    "data": {
      "uri": "file:///nonexistent.txt"
    }
  }
}
```

内部错误用 `-32603`。`data` 可以带上出错的 URI，方便 client 定位。

2026-07-28 版把资源不存在的错误码改为 `-32602`（Invalid Params），与 JSON-RPC 的参数错误对齐，报文形状不变。为了兼容旧 server，新版建议 client 同时接受 `-32002` 作为“资源不存在”的信号。新版 server 不得对不存在的资源返回空的 `contents` 数组：空数组有歧义，无法区分“资源存在但没有内容”和“资源不存在”。

## 十一、嵌入资源与 resource_link

在 tools 或 prompts 的结果里，资源有两种出现方式。

| 形态 | 类型 | 是否携带内容 | 典型用途 |
| --- | --- | --- | --- |
| 嵌入资源 | `resource` | 是，含 `text` 或 `blob` | 小文件、配置片段、随结果一起返回的文档 |
| 资源链接 | `resource_link` | 否，只有 URI 与元数据 | 大文件、可订阅资源、让 client 自行决定是否读取 |

嵌入资源的结构：

```json
{
  "type": "resource",
  "resource": {
    "uri": "file:///project/standards/python.md",
    "mimeType": "text/markdown",
    "text": "# Python Style Guide\n\nUse four spaces for indentation.",
    "annotations": {
      "audience": ["assistant"],
      "priority": 0.6,
      "lastModified": "2025-06-01T09:00:00Z"
    }
  }
}
```

资源链接的结构：

```json
{
  "type": "resource_link",
  "uri": "file:///project/src/main.rs",
  "name": "main.rs",
  "description": "Primary application entry point",
  "mimeType": "text/x-rust"
}
```

`resource_link` 继承 Resource 的字段，可以带 `title`、`size`、`icons`、`annotations`。它只是引用，client 需要再发 `resources/read` 才能拿到内容。

规范特别提醒：工具返回的 `resource_link` 不保证出现在 `resources/list` 的结果里。列表可能只展示“可发现”的资源，工具返回的链接可能来自动态查询或临时视图。client 不能因为列表里没有就拒绝读取。

使用嵌入资源的 server 应当实现 `resources` 能力。嵌入资源把内容直接塞进结果，读取路径绕过了 `resources/read`，但资源的 URI、MIME 类型和注解语义仍应保持一致。

## 十二、分页规则

`resources/list`、`resources/templates/list` 以及 tools、prompts 的列表方法都使用同一套游标分页：

- `cursor` 是不透明字符串，client 不得解析、修改或猜测格式；
- 页大小由 server 决定，client 不得假设固定条数；
- 响应带 `nextCursor` 表示还有下一页，缺失表示结束；
- 无效游标应返回 `-32602`；
- client 不得跨会话持久化游标。

游标里可能编码了偏移量、排序键或快照版本，这些都属于 server 实现细节。client 把它当黑盒，才能兼容不同 server。分页过程中资源列表发生变化时，server 应尽量提供稳定的游标语义；client 则要接受重复项或缺失项，并在需要强一致时重新拉取。

## 十三、安全

规范对 resources 的安全要求有三条 MUST/SHOULD：

- server **MUST** 校验所有资源 URI；
- 敏感资源 **SHOULD** 实现访问控制；
- 二进制数据 **MUST** 正确编码。

2026-07-28 版补了两条：资源权限应在操作前检查；用 `file://` 提供内容时，必须净化文件路径，防止目录穿越。

工程上还要注意这些点：

- URI 是外部输入，解析前要按 RFC 3986 校验 scheme、host、path，拒绝 `..`、空字节、超长路径；
- 访问控制按调用者身份和资源归属判断，不能把 URI 难以猜测当作权限；
- 自定义 scheme 要定义清楚授权模型，避免把内部标识直接暴露成可枚举的 URI；
- `https://` 资源由 client 直接抓取时，按 URL 白名单和网络策略处理，防止 SSRF；
- base64 解码前限制大小，避免内存耗尽；
- 资源内容可能包含注入文本，client 应把它当数据，不当作指令。

资源常被当作“可信上下文”直接塞给模型，这个假设不成立。数据库字段、用户上传的文档、网页抓取结果都可能携带诱导性内容。读取侧做来源标记、内容分隔和权限过滤，比事后靠模型分辨更可靠。

## 十四、2026-07-28 的变化

::: warning 订阅接口换了
2026-07-28 用 `subscriptions/listen` 统一承载变更通知，`resources/subscribe` 与 `resources/unsubscribe` 不再是核心方法。资源内容变化的通知仍叫 `notifications/resources/updated`，但只在订阅流里推送。这一版同时移除了 initialize 握手，能力声明改由 `server/discover` 的 `DiscoverResult` 承载。
:::

新版订阅请求把要监听的 URI 放进 `resourceSubscriptions`：

```json
{
  "jsonrpc": "2.0",
  "id": 7,
  "method": "subscriptions/listen",
  "params": {
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": {
        "name": "ExampleClient",
        "version": "1.0.0"
      },
      "io.modelcontextprotocol/clientCapabilities": {}
    },
    "notifications": {
      "resourcesListChanged": true,
      "resourceSubscriptions": ["file:///project/config.json"]
    }
  }
}
```

server 先回 `notifications/subscriptions/acknowledged`，确认实际接受的过滤项；后续每条通知都带 `io.modelcontextprotocol/subscriptionId`，用于区分多条并发订阅。`listChanged` 也走同一条流，用 `resourcesListChanged` 打开。能力位 `subscribe` 仍然保留，含义变为是否支持 `resourceSubscriptions` 过滤项。

其余变化：

| 变化 | 内容 |
| --- | --- |
| `resultType` | 所有结果必须带 `resultType`，普通结果取 `"complete"`；旧 server 缺省时 client 按 `"complete"` 处理 |
| 资源不存在 | 错误码从 `-32002` 改为 `-32602`，client 仍应兼容 `-32002` |
| 列表缓存 | `resources/list`、`resources/templates/list`、`resources/read` 增加 `ttlMs` 与 `cacheScope` |
| 多内容读取 | 明确一次 `resources/read` 可以返回多个内容项，例如读取目录 |
| 直接抓取 | `https://` 资源允许 client 绕过 server 直接获取 |
| 多轮往返 | `resources/read` 可以返回 `InputRequiredResult`，要求补充输入后重试 |

`ttlMs` 与 `cacheScope` 的语义和 tools 列表一致：前者是毫秒级新鲜度提示，后者取 `"public"` 或 `"private"`，控制共享缓存能否跨授权上下文复用。它们不替代 `listChanged`，一个管短期缓存，一个管失效通知。

## 十五、小结

- Resources 是 application-driven 的只读能力，宿主应用决定读哪些、何时读、怎么放进上下文。
- server 必须声明 `resources` 能力，`subscribe` 与 `listChanged` 可以独立开启。
- `Resource` 用 URI 唯一标识，`name` 供程序使用，`title` 供界面展示，`size` 是原始字节数。
- `resources/list` 列固定资源，`resources/templates/list` 暴露 RFC 6570 模板，参数可用 `completion/complete` 补全。
- `resources/read` 返回 `contents[]`，文本走 `text`，二进制走 base64 的 `blob`。
- 单资源变化要先订阅才会收到 `notifications/resources/updated`；列表变化走 `notifications/resources/list_changed`。
- 嵌入资源携带内容，`resource_link` 只带引用；后者不保证出现在 `resources/list` 里。
- 2025-11-25 的资源不存在错误码是 `-32002`，2026-07-28 改为 `-32602` 并保留向后兼容。
- 2026-07-28 用 `subscriptions/listen` 取代单资源订阅方法，并给列表与读取结果加上缓存字段。

资源解决的是“给模型看什么”，下一节 [Prompts](/mcp/prompts) 解决“用户如何一键发起一套固定流程”。
