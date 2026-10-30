# 1.5 传输层速览：stdio / HTTP / WebSocket

传输层负责把 JSON-RPC 报文送到对端：谁启动谁、消息怎么分帧、连接怎么建立、断了怎么恢复。官方标准传输只有 stdio 与 Streamable HTTP，WebSocket 属于社区与 SDK 实现。

这一篇给全貌，把三种常被放在一起比较的传输放回各自的位置：stdio、Streamable HTTP，以及经常被误当成官方标准的 WebSocket。逐项参数、代理配置、重连策略留到[第 5 章](/mcp/transport-deep)。

## 一、官方标准传输只有两种

MCP 规范的定义很明确：

> The protocol currently defines two standard transport mechanisms for client-server
> communication:
>
> 1. stdio, communication over standard in and standard out
> 2. Streamable HTTP
> —— [Transports, 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports.md)

2026-07-28 版维持同样的两种：stdio 与 Streamable HTTP。规范同时允许实现自定义传输（custom transports），但自定义传输要自己承担分帧、鉴权、互操作这些事。

先把几个名词的状态摆清楚：

| 传输 | 官方状态 | 版本节点 |
| --- | --- | --- |
| **stdio** | 标准传输 | 2024-11-05 起一直保留 |
| **Streamable HTTP** | 标准传输 | 2025-03-26 引入，替代 HTTP+SSE |
| **HTTP+SSE** | 旧传输，已废弃 | 2024-11-05 引入；2025-03-26 起 deprecated；2026-07-28 列入 Deprecated 名册（SEP-2596） |
| **WebSocket** | 未进入标准传输列表 | 截至 2026-07-28 仍未进入；规范允许 custom transports，社区与个别 SDK 有实现 |

“deprecated”在 MCP 的语境里有明确含义：功能仍写在规范里，旧实现还能按它互通，新实现不应再采用。HTTP+SSE 的迁移路径是 Streamable HTTP；Deprecated 名册给出的最早移除时间是 SEP-2596 进入 Final 之后的三个月。

自定义传输的约束写在规范里：实现 **MAY** 增加自己的传输，但 **MUST** 保留 JSON-RPC 消息格式与生命周期要求，**SHOULD** 文档化连接建立与消息交换方式。2026-07-28 版又把“每请求元数据”加进了必须保留的清单。换句话说，自定义传输可以换通道，不能换协议语义。

## 二、stdio

### 2.1 谁启动谁

stdio 的方向是反的：客户端启动服务端进程，然后通过子进程的标准流通信。

```mermaid
sequenceDiagram
    participant C as MCP Client
    participant S as MCP Server 子进程

    C->>S: 启动进程（命令行 + 环境变量）
    loop 消息交换
        C->>S: 写入 stdin（一行一条 JSON-RPC）
        S->>C: 写入 stdout（一行一条 JSON-RPC）
        S--)C: stderr（日志，可选）
    end
    C->>S: 关闭 stdin
    S-->>C: 进程退出
```

服务端从 `stdin` 读消息，往 `stdout` 写消息，日志写 `stderr`。客户端可以捕获、转发或忽略 `stderr`，规范明确要求客户端不要假设 `stderr` 输出就代表错误。

### 2.2 帧格式与硬性约束

stdio 的帧格式是 **newline-delimited JSON**：一行一条 JSON-RPC 消息，消息内部不得再有换行。JSON 字符串里的换行会转义成 `\n`，所以正常序列化不会破坏分帧。

一条消息长这样：

```text
{"jsonrpc":"2.0","id":1,"method":"tools/list"}
```

约束清单：

| 约束 | 要求 |
| --- | --- |
| 编码 | UTF-8 |
| 分帧 | 以换行分隔，消息内不得嵌入换行 |
| 服务端 `stdout` | 只能写合法的 MCP 消息 |
| 客户端 `stdin` | 只能写合法的 MCP 消息 |
| 服务端 `stderr` | 可写任意 UTF-8 日志 |
| 客户端对 `stderr` | 可捕获、转发或忽略，不应据此判断错误 |

最后一条容易被忽略：很多库会把调试信息打到 `stdout`，一旦混进 MCP 报文，客户端解析就会失败。日志统一走 `stderr`，这是 stdio 服务端最常见的排错点之一。

### 2.3 生命周期与鉴权

客户端关闭子进程的 `stdin`；超时未退出，再按操作系统机制终止进程（POSIX 上通常是 `SIGTERM`，必要时 `SIGKILL`）。2026-07-28 版明确建议服务端读到 EOF 后尽快退出。

2026-07-28 版多了一条无状态化约定：服务端意外退出后，客户端重启进程即可，在途请求会丢失，客户端用新的请求 `id` 重试。服务端不应把进程生命周期当成会话边界。

鉴权方面，stdio 不走 HTTP 授权框架。规范的建议是从环境变量读取凭据。这也符合本机工具的常识：进程以当前用户身份运行，权限边界由操作系统账户决定。

### 2.4 适用场景

stdio 适合本机、单用户、由客户端拉起的场景：IDE 插件、CLI 工具、桌面 AI 应用。它的优点是零网络配置、零证书、启动快；代价是服务端与客户端共享同一台机器和同一套文件权限。

远程部署、多用户共享、集中鉴权这些需求，stdio 都不合适。这时看 Streamable HTTP。

## 三、Streamable HTTP

### 3.1 单端点与两种响应

Streamable HTTP 把服务端做成独立进程，暴露一个 MCP endpoint。客户端每发一条 JSON-RPC 消息，就发一次 HTTP POST。

- **2025-11-25 版**：endpoint 同时支持 POST 与 GET。POST 用来发客户端消息，GET 用来打开一条服务器到客户端的 SSE 流。
- **2026-07-28 版**：endpoint 只要求支持 POST，GET 流被移除。

客户端发 POST 时，`Accept` 头必须同时列出 `application/json` 与 `text/event-stream`。服务端可以二选一：

- 返回 `Content-Type: application/json`，一个 JSON 对象就是完整响应；
- 返回 `Content-Type: text/event-stream`，用 SSE 流承载进度通知与最终响应。

客户端必须同时支持这两种返回。

### 3.2 一次请求的形态

2025-11-25 版的一次调用大致如下。请求头里带会话 ID 与协议版本：

```http
POST /mcp HTTP/1.1
Content-Type: application/json
Accept: application/json, text/event-stream
Mcp-Session-Id: 1868a90c7e5b4f0a
MCP-Protocol-Version: 2025-11-25

{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_weather","arguments":{"location":"Seattle"}}}
```

服务端如果选择流式返回，SSE 流里可能是这样：

```text
data: {"jsonrpc":"2.0","method":"notifications/progress","params":{"progressToken":"wx-1","progress":50,"total":100}}

data: {"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"Seattle: 12°C, rain"}],"isError":false}}
```

2026-07-28 版换了请求头与请求体：没有会话 ID，协议版本与客户端能力放进 `_meta`，同时用 `MCP-Protocol-Version`、`Mcp-Method`、`Mcp-Name` 三个头把关键字段镜像出来。

```http
POST /mcp HTTP/1.1
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
Mcp-Method: tools/call
Mcp-Name: get_weather

{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_weather","arguments":{"location":"Seattle"},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
```

### 3.3 2025 版的会话、版本头与恢复

2025-11-25 版的 Streamable HTTP 有三套连接级机制：

| 机制 | 作用 |
| --- | --- |
| `Mcp-Session-Id` | 服务端在 `InitializeResult` 里下发，客户端后续请求都要带上；会话失效返回 404，客户端重新 `initialize` |
| `MCP-Protocol-Version` | 客户端在后续请求里声明协商后的版本；缺失时服务端可按 `2025-03-26` 处理，非法值返回 400 |
| `Last-Event-ID` | SSE 断线后恢复流，服务端可以重放断点之后的消息 |

会话可以由客户端用 HTTP DELETE 主动终止，服务端也可以随时让会话过期。SSE 事件可以带 `id`，客户端断线后用 `Last-Event-ID` 请求续传。这些机制让 2025 版偏向有状态部署：负载均衡要粘会话，网关要支持长连接。

### 3.4 2026 版的变化

2026-07-28 版把上述连接级状态全部移除，改成每请求自带元数据：

| 能力 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 端点方法 | POST + GET | 仅 POST |
| 会话 | `Mcp-Session-Id` | 移除 |
| SSE 恢复 | `Last-Event-ID` 与事件 ID | 移除；断流即丢请求，换新 `id` 重试 |
| 服务器反向请求 | 允许在 SSE 流上发 | 禁止，改用 MRTR |
| 请求元数据 | 握手协商 + 请求头 | 每请求 `_meta` + 镜像头 |
| 长连接通知 | GET SSE 流、资源订阅 | `subscriptions/listen` |

这套改动的直接效果是服务端可以无状态部署：任意实例都能处理任意请求，负载均衡不再需要粘会话。头缺失，或版本、方法名、名称与 body 不一致时，2026 版返回 400 与 `HeaderMismatch`（`-32020`）。代价是每次请求都要携带协议版本与能力，断流恢复要由客户端重新发起。

### 3.5 适用场景

Streamable HTTP 适合跨网络、多用户、需要集中鉴权的场景：远程 MCP 服务、SaaS 平台的工具网关、企业内网的共享工具层。它复用 HTTP 基础设施，能接 OAuth、API 网关、WAF、可观测性系统。

SSE 对反向代理有额外要求。2026-07-28 版建议服务端在 SSE 响应里加 `X-Accel-Buffering: no`，避免 nginx 缓冲事件。代理超时、重连、连接数这些细节在第 5 章展开。

## 四、HTTP+SSE 与 WebSocket 的位置

### 4.1 HTTP+SSE：历史传输

HTTP+SSE 是 2024-11-05 版的传输。它用两个端点：客户端先 GET 一个 SSE 流，服务端通过 `endpoint` 事件告诉客户端消息该发到哪个地址；客户端再向那个地址 POST 消息。

2025-03-26 版引入 Streamable HTTP 后，HTTP+SSE 被标记为 deprecated。2026-07-28 版又按特性生命周期政策把它列入 Deprecated 名册，迁移路径是 Streamable HTTP。规范仍然描述了兼容做法：建议服务端同时托管新旧端点；客户端先尝试 POST，按状态码与错误体判断后再回退到 GET + `endpoint` 事件。

新项目直接选 Streamable HTTP。只有对接旧客户端或旧服务端时，才需要实现这套回退逻辑。

### 4.2 WebSocket：官方状态与社区状态

WebSocket 经常出现在“MCP 传输”的讨论里，需要把两个层面分开看。

| 维度 | 官方状态 | 社区 / SDK 状态 |
| --- | --- | --- |
| 规范列表 | 不在 stdio、Streamable HTTP 两种标准传输之列 | — |
| 规范依据 | 允许 custom transports；实现 **MUST** 保留 JSON-RPC 格式、消息模式与每请求元数据 | — |
| 分帧 | 无规定 | 由实现约定，常见是一条 JSON-RPC 消息一个文本帧 |
| 子协议 | 无规定 | Python SDK 1.x 历史版本曾用 `mcp` 子协议；该传输已在 2026-06 移除 |
| 鉴权 | 无规定 | 由实现约定 |
| 代表实现 | — | Python SDK 1.x 历史源码 `src/mcp/client/websocket.py`（已移除）；npm 包 `mcp-websocket`；stdio 与 WebSocket 之间的桥接工具 |
| 互操作性 | 不保证 | 取决于两端是否采用同一套实现约定 |

Python SDK 是官方 SDK，1.x 的部分历史版本曾提供 `websocket_client`；官方仓库在 [2026-06-08 的 #2785](https://github.com/modelcontextprotocol/python-sdk/pull/2785) 中移除了这条不受支持的传输。这不改变 WebSocket 在规范里的地位：它属于 SDK 自带的自定义传输实现，规范没有为它定义帧格式、鉴权或会话语义。用旧版官方 SDK 的客户端对接第三方 WebSocket 服务端，仍然可能因为分帧或子协议不一致而失败。

### 4.3 三种传输对比

| 维度 | stdio | Streamable HTTP | WebSocket（社区） |
| --- | --- | --- | --- |
| **部署位置** | 客户端本机，子进程 | 远程服务端，独立进程 | 远程或本机，独立服务 |
| **帧格式** | 按行分隔的 UTF-8 JSON | HTTP POST 体；SSE 事件流 | WebSocket 帧内的 JSON，实现约定 |
| **双向能力** | 全双工；2026 版通知可用，反向请求改 MRTR | 请求-响应 + SSE 通知；2025 版支持服务器反向请求，2026 版改 MRTR | 全双工 |
| **鉴权方式** | 环境变量、进程权限 | OAuth 2.1 授权框架（规范定义），也可自定义 | 无规范定义，由实现约定 |
| **典型场景** | 本机 IDE、CLI、桌面应用 | 远程服务、多用户、工具网关 | 已有 WebSocket 基础设施、强实时推送 |
| **官方状态** | 标准传输 | 标准传输 | 未进入标准列表，自定义传输 |

## 五、怎么选

### 5.1 决策流程

```mermaid
flowchart TD
    A["服务部署在哪里？"] --> B{"本机、单用户<br/>由客户端拉起进程？"}
    B -- "是" --> C["stdio"]
    B -- "否" --> D{"跨网络、多用户<br/>需要集中鉴权？"}
    D -- "是" --> E["Streamable HTTP"]
    D -- "否" --> F{"已有 WebSocket 基础设施<br/>或强实时推送需求？"}
    F -- "是" --> G["评估社区 WebSocket 方案<br/>标注：非标准传输"]
    F -- "否" --> E
```

这张图覆盖大多数情况。两个补充判断：

- 远程部署但只需要普通请求-响应，Streamable HTTP 仍然合适；服务端可以返回单个 JSON 对象，不必强制开 SSE。
- WebSocket 只在已有成熟基础设施、或者业务确实需要低延迟双向推送时才有吸引力。选它之前先确认客户端支持，并接受互操作风险。

### 5.2 四个判断问题

| 问题 | 倾向 stdio | 倾向 Streamable HTTP |
| --- | --- | --- |
| 信任边界在哪 | 同机、同用户 | 跨网络、多租户 |
| 凭据怎么发 | 环境变量、进程权限 | OAuth、网关、请求头 |
| 谁负责进程 | 客户端拉起与回收 | 服务端独立部署、弹性伸缩 |
| 是否需要远程推送 | 本机管道足够 | SSE 流、通知、订阅 |

WebSocket 的判断标准只有一条：现有系统已经围绕 WebSocket 建好了连接管理、鉴权与推送链路，迁移到 HTTP 的收益不足以抵消改造成本。

## 六、第 5 章会展开什么

这篇只给定位，以下问题留到[传输模式深度对比](/mcp/transport-deep)：

- stdio 的编码、缓冲、背压、进程退出与僵尸进程处理；
- Streamable HTTP 的 SSE 代理配置、超时、断流重连、会话迁移；
- 2025-11-25 与 2026-07-28 两代协议在 HTTP 上的兼容探测与回退；
- WebSocket 自定义传输的分帧、子协议、鉴权与心跳；
- 单机、容器、网关后面的部署拓扑与容量估算。

## 七、小结

- 官方标准传输只有两种：stdio 与 Streamable HTTP；HTTP+SSE 是 2024-11-05 的旧传输，已进入 Deprecated 名册；WebSocket 未进入标准列表。
- stdio 用 newline-delimited JSON 走子进程的标准流，UTF-8 编码，`stdout` 只能写 MCP 消息，日志走 `stderr`，客户端负责启动与回收进程。
- Streamable HTTP 用单一端点接收 POST，响应可以是 JSON 或 SSE；2025 版用 `Mcp-Session-Id`、`MCP-Protocol-Version` 与 `Last-Event-ID` 管理状态与恢复，2026 版移除会话与恢复机制。
- 自定义传输由规范允许，但必须保留 JSON-RPC 格式与生命周期语义；WebSocket 的实现分散在 SDK 与社区包里，互操作性没有规范保证。
- 选型顺序通常是：本机单用户用 stdio，跨网络多用户用 Streamable HTTP，已有 WebSocket 基础设施时再评估社区方案。
- 细节、参数与部署拓扑见[第 5 章](/mcp/transport-deep)。
