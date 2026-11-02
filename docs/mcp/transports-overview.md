# 1.5 传输层：stdio 与 Streamable HTTP 怎么选

传输层负责把 JSON-RPC 报文送到对端：谁启动谁、消息怎么分帧、连接怎么建立、断了怎么办。官方标准传输只有两种，stdio 与 Streamable HTTP。这一篇帮你选定方向，编码、缓冲、代理、重连等实现细节留给[第 5 章](/mcp/transport-deep)。

## 一、官方标准传输只有两种

> The protocol currently defines two standard transport mechanisms for client-server
> communication:
>
> 1. stdio, communication over standard in and standard out
> 2. Streamable HTTP
> —— [Transports, 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports.md)

2026-07-28 版维持同样两种。规范允许实现自定义传输，但实现方要自己承担分帧、鉴权与互操作。

| 传输 | 官方状态 | 版本节点 |
| --- | --- | --- |
| **stdio** | 标准传输 | 2024-11-05 起一直保留 |
| **Streamable HTTP** | 标准传输 | 2025-03-26 引入，替代 HTTP+SSE |
| **HTTP+SSE** | 旧传输，已废弃 | 2024-11-05 引入；2025-03-26 起 deprecated |
| **WebSocket** | 未进入标准列表 | 允许作为自定义传输 |

“deprecated”表示规范仍描述它、旧实现还能互通，新实现不应再采用。

## 二、stdio

stdio 的方向与 HTTP 相反：客户端启动服务端子进程，通过标准流通信。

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

服务端从 `stdin` 读消息，往 `stdout` 写消息，日志写 `stderr`。客户端可以捕获、转发或忽略 `stderr`，不要把它等同于错误输出。

帧格式是 **newline-delimited JSON**：一行一条消息，消息内部不得有换行。JSON 字符串里的换行会转义成 `\n`，正常序列化不会破坏分帧。

| 约束 | 要求 |
| --- | --- |
| 编码 | UTF-8 |
| 分帧 | 换行分隔，消息内不得嵌入换行 |
| 服务端 `stdout` | 只能写合法的 MCP 消息 |
| 客户端 `stdin` | 只能写合法的 MCP 消息 |
| 服务端 `stderr` | 可写任意 UTF-8 日志 |

最常见的故障是把调试信息打到 `stdout`，混进 MCP 报文后客户端解析失败。日志统一走 `stderr`。

关闭时客户端先关子进程 `stdin`，超时未退出再按操作系统机制终止进程。stdio 不走 HTTP 授权框架，凭据从环境变量读取，权限边界由操作系统账户决定。

**适用场景：** 本机、单用户、由客户端拉起的工具，例如 IDE 插件、CLI、桌面 AI 应用。优点是零网络配置、零证书、启动快；代价是服务端与客户端共享同一台机器和同一套文件权限。远程、多用户、集中鉴权的需求交给 Streamable HTTP。

## 三、Streamable HTTP

Streamable HTTP 把服务端做成独立进程，暴露一个 MCP endpoint。客户端每发一条 JSON-RPC 消息，就发一次 HTTP POST。

POST 的 `Accept` 头要同时列出 `application/json` 与 `text/event-stream`。服务端二选一：

- `Content-Type: application/json`：一个 JSON 对象就是完整响应；
- `Content-Type: text/event-stream`：SSE 流承载进度通知与最终响应。

客户端必须同时支持这两种返回。需要流式进度、长任务或服务端通知时用 SSE；普通请求-响应用 JSON 更简单。

两代协议在连接状态上差别很大：

| 维度 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 端点方法 | POST + GET | 仅 POST |
| 会话 | `Mcp-Session-Id` | 移除 |
| 断流恢复 | `Last-Event-ID` 重放 | 移除，用新 `id` 重发 |
| 请求元数据 | 握手协商 + 请求头 | 每请求 `_meta` + 镜像头 |
| 服务端反向请求 | 允许在 SSE 流上发 | 禁止，改 MRTR |

细节见[版本演进](/mcp/versions)。对选型的影响只有一条：2025 版需要会话粘滞或共享存储，2026 版可以按无状态水平扩展。

**适用场景：** 跨网络、多用户、需要集中鉴权的远程 MCP 服务、工具网关、企业共享工具层。它复用 HTTP 基础设施，能接 OAuth、API 网关、WAF 与可观测性系统。SSE 对反向代理有要求，2026 版建议在响应里加 `X-Accel-Buffering: no`。

## 四、HTTP+SSE 与 WebSocket 的位置

**HTTP+SSE** 是 2024-11-05 的旧传输，用两个端点：客户端先 GET 一条 SSE 流，服务端通过 `endpoint` 事件告知消息地址，客户端再向该地址 POST。2025-03-26 起被 Streamable HTTP 取代。新项目直接选 Streamable HTTP，只有对接旧系统时才需要回退逻辑。

**WebSocket** 经常出现在讨论里，但不在标准传输列表。它属于自定义传输，帧格式、子协议、鉴权、心跳全由实现约定。Python SDK 1.x 曾提供 `websocket_client`，已在 2026-06 移除。用 WebSocket 前先确认两端采用同一套约定，否则分帧或子协议不一致就会失败。

| 维度 | stdio | Streamable HTTP | WebSocket（社区） |
| --- | --- | --- | --- |
| 部署位置 | 客户端本机子进程 | 远程独立服务 | 远程或本机 |
| 帧格式 | 按行分隔的 UTF-8 JSON | POST 体 / SSE 事件流 | 帧内 JSON，实现约定 |
| 鉴权 | 环境变量、进程权限 | OAuth 2.1 或自定义 | 无规范，实现约定 |
| 典型场景 | 本机 IDE、CLI、桌面应用 | 远程服务、多用户、网关 | 已有 WS 基础设施、强实时推送 |
| 官方状态 | 标准传输 | 标准传输 | 自定义传输 |

## 五、怎么选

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

四个判断问题：

| 问题 | 倾向 stdio | 倾向 Streamable HTTP |
| --- | --- | --- |
| 信任边界在哪 | 同机、同用户 | 跨网络、多租户 |
| 凭据怎么发 | 环境变量、进程权限 | OAuth、网关、请求头 |
| 谁负责进程 | 客户端拉起与回收 | 服务端独立部署、弹性伸缩 |
| 是否需要远程推送 | 本机管道足够 | SSE 流、通知、订阅 |

WebSocket 的判断标准只有一条：现有系统已经围绕它建好连接管理、鉴权与推送链路，改造成本高于收益。

## 六、小结

- 官方标准传输只有 stdio 与 Streamable HTTP；HTTP+SSE 已废弃，WebSocket 属于自定义传输。
- stdio 用按行分隔的 JSON 走子进程标准流，`stdout` 只放 MCP 消息，日志走 `stderr`。
- Streamable HTTP 用单一端点接收 POST，响应可以是 JSON 或 SSE。
- 本机单用户选 stdio，跨网络多用户选 Streamable HTTP，已有 WebSocket 基础设施时再评估社区方案。
- 编码、缓冲、代理、重连与部署拓扑见[第 5 章](/mcp/transport-deep)。
