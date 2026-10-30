# 5 传输模式深度对比

传输层决定 JSON-RPC 报文怎样变成字节、怎样过网络、断了以后谁来重发。工程里大多数「MCP 连不上」的问题，最后都落在这一层：stdout 混进了日志、代理缓冲了 SSE、会话 ID 没带、断流后客户端不知道请求已经丢了。

这一篇按「概念分层 → 逐个传输拆解 → 部署拓扑 → 选型」展开。规范细节尽量给原文和出处，工程建议单独标注，两者分开读。

## 一、先把三个概念分开：数据层消息、传输分帧、会话状态

讨论传输之前，先把三个经常被揉在一起的概念拆开。它们各自回答不同的问题，出问题时排查路径也不同。

### 1.1 数据层消息

MCP 用 JSON-RPC 2.0 编码消息，规范要求 JSON-RPC 消息 **MUST** 是 UTF-8。消息只有三类：request 带 `id` 与 `method`（以及可选 `params`）；notification 带 `method`（以及可选 `params`）；response 带 `id` 与 `result` 或 `error`。

2026-07-28 版把方向写死了：绑定 **MUST** 把客户端发出的 request 与 notification 送到服务端，把服务端发出的 response 与 notification 送到客户端，「No other message direction exists」。服务端不再主动发 JSON-RPC request。这条约束在 2025-11-25 版还不成立，那一代允许服务端在 SSE 流上发 `sampling/createMessage`、`elicitation/create` 这类请求。

数据层的形状与传输无关。同一条 `tools/call` 报文，走 stdio 时是一行文本，走 Streamable HTTP 时是一个 POST body，走 WebSocket 时是一个帧。方法名、字段名、错误码在三种传输上保持一致。

### 1.2 传输分帧

分帧回答「一段字节流里，消息从哪里开始、到哪里结束」。JSON-RPC 本身不定义分帧，传输绑定负责这件事。

| 传输 | 分帧方式 | 消息边界 |
| --- | --- | --- |
| stdio | UTF-8 文本，按换行分隔 | 一行一条消息，行内不得再有换行 |
| Streamable HTTP | 每条消息一个 HTTP POST；响应为一个 JSON 对象或一条 SSE 流 | HTTP body 边界；SSE 的 `data:` 事件边界 |
| HTTP+SSE | 客户端 POST 发消息；服务端用 SSE `message` 事件回消息 | SSE 事件边界 |
| WebSocket | 帧内承载 JSON，具体约定由实现决定 | 帧边界或实现自定义的分隔符 |

分帧层的错误很典型：stdio 服务端把调试日志打到 `stdout`，客户端读到一行非 JSON 文本；反向代理缓冲了 SSE，客户端等到请求超时才收到整段事件；WebSocket 实现把多条 JSON 拼在一个帧里，另一端按「一帧一条」解析失败。

### 1.3 会话状态

会话状态回答「这次交互属于谁、跨请求要不要记住上下文」。

2025-11-25 版的 Streamable HTTP 定义了协议级会话：初始化时服务端可以分配 `Mcp-Session-Id`，一旦下发，客户端后续请求必须带上。这一代会话与 `initialize` 握手绑定，握手完成才有协议版本、能力集与会话 ID。

2026-07-28 版移除了协议级会话与 `initialize` 握手，改成每个请求在 `_meta` 里自带协议版本与客户端能力。会话状态如果需要，由服务端自己铸造显式句柄，作为普通工具参数传递。

这里要区分「传输会话」与「业务状态」。业务状态可以放在数据库、Redis、任务表里，与传输是否带会话 ID 无关。传输会话只解决「服务端怎样把后续请求关联到同一个连接上下文」。

## 二、stdio 深度拆解

stdio 是两种官方标准传输之一。它的模型最简单：客户端启动服务端子进程，双方通过标准输入输出通信。

### 2.1 进程模型

规范原文：

> The client launches the MCP server as a subprocess.
>
> The server reads JSON-RPC messages from its standard input (`stdin`) and sends messages
> to its standard output (`stdout`).
> —— [Transports, 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports.md)

客户端负责三件事：拼命令行、准备环境变量、管理子进程生命周期。服务端只关心三个流：`stdin` 读消息、`stdout` 写消息、`stderr` 写日志。

### 2.2 分帧与编码

stdio 的分帧规则在规范里写得很短，约束却很硬：JSON-RPC 消息 **MUST** 是 UTF-8；消息以换行分隔，**MUST NOT** 包含嵌入换行；服务端 **MUST NOT** 向 `stdout` 写任何非合法 MCP 消息；客户端 **MUST NOT** 向服务端 `stdin` 写任何非合法 MCP 消息。

一条合法消息就是一行：

```text
{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
```

JSON 字符串里的换行会被序列化成两个字符 `\n`，不会破坏按行分帧。真正会破坏分帧的是「美化输出」：把 JSON 缩进成多行、在消息之间插入空行、在消息前后打印分隔线，都会让另一端解析失败。

### 2.3 stdout 与 stderr 的纪律

规范对三个流的要求各不相同：

| 流 | 方向 | 规范要求 |
| --- | --- | --- |
| `stdin` | 客户端 → 服务端 | 只能写合法 MCP 消息 |
| `stdout` | 服务端 → 客户端 | 只能写合法 MCP 消息 |
| `stderr` | 服务端 → 客户端 | **MAY** 写任意 UTF-8 日志，包括信息、调试、错误 |

客户端对 `stderr` 的处理是自由的：**MAY** 捕获、转发或忽略，并且 **SHOULD NOT** 假设 `stderr` 输出就代表错误条件。

工程上最常见的翻车点，是第三方库或框架在启动时往 `stdout` 打 banner、版本号、警告。MCP 客户端读到第一行不是 JSON，连接直接失败。排查顺序固定为：先看 `stdout` 第一行是不是 JSON，再看日志 handler 有没有指向 `stdout`，最后看依赖库有没有默认 `print` 行为。

还有一个容易忽略的问题：`stderr` 是管道，客户端长期不读，管道缓冲区写满后服务端会阻塞在写日志上，表现为工具调用随机卡住。工程上要么持续 drain `stderr`，要么把它重定向到文件或容器日志。

### 2.4 启动参数与凭据

stdio 的启动信息全部来自客户端配置：命令、参数、环境变量、工作目录。规范没有规定配置文件的格式，各客户端自己定义，常见字段就是 `command`、`args`、`env`。

凭据的处理方式与 HTTP 传输不同。授权规范明确写道：

> Implementations using an STDIO transport **SHOULD NOT** follow this specification, and
> instead retrieve credentials from the environment.
> —— [Authorization, 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization.md)

工程上把 token、数据库连接串放在 `env` 里，由客户端进程注入。权限边界由操作系统账户决定：服务端以当前用户身份运行，能读什么文件、能访问什么网络，取决于这个账户。

### 2.5 关闭顺序

2026-07-28 版的 stdio 页面把优雅关闭写成了明确步骤：客户端关闭 `stdin`，等待服务端退出；超时未退出，再按操作系统机制强制终止。POSIX 系统上，强制终止通常从 `SIGTERM` 升级到 `SIGKILL`；Windows 没有 POSIX 信号，客户端可以用 `TerminateProcess` 或 Job Objects。

服务端 **SHOULD** 在 `stdin` 关闭或读到 EOF 时尽快退出；这是最主要的优雅关闭信号，也是唯一可移植的信号。服务端也可以主动关闭输出流并退出。

工程建议：服务端要处理 `SIGTERM`，停止接收新请求、结束在途任务、刷新日志后退出；容器里作为 PID 1 时要确保信号能传到应用进程，必要时加 `--init` 或 tini；客户端不要只发 `SIGKILL`；服务端自己拉起的子进程要在退出前一并回收，避免僵尸进程。

### 2.6 意外退出

2026-07-28 版规定：服务端进程意外退出时，客户端 **SHOULD** 重启它。因为协议是无状态的，在途请求直接丢失，客户端可以用新的请求 `id` 重试。活动的 `subscriptions/listen` 流也需要在重启后重新建立。

2025-11-25 版没有这条无状态重启条款；按该版生命周期，进程重启后仍需重新走 `initialize` 握手并建立会话。两代的恢复动作不同，写客户端时按协议版本分支处理。

### 2.7 优缺点与适用场景

| 维度 | stdio |
| --- | --- |
| 优点 | 零网络配置、零证书、启动快、延迟低；权限复用操作系统账户；不需要反向代理与负载均衡 |
| 缺点 | 服务端与客户端必须同机；进程生命周期由客户端管理；`stdout` 纪律要求高；不适合多用户共享与水平扩展 |
| 适用 | IDE 插件、CLI 工具、桌面 AI 应用、本机文件与命令工具、CI 中的一次性工具调用 |
| 不适用 | 远程多租户服务、集中鉴权、需要独立扩缩容的工具网关 |

stdio 的核心优势是边界清晰：一个客户端进程拉起一个服务端进程，通信不出本机。代价是服务端无法独立部署，客户端崩溃或退出，服务端也跟着结束。

## 三、HTTP+SSE（旧传输）

HTTP+SSE 是 2024-11-05 版的传输。它出现在很多早期教程与老客户端里，今天读旧代码仍会碰到。

### 3.1 两端点模型

规范要求服务端提供两个端点：一个 SSE 端点，供客户端建立连接并接收服务端消息；一个普通 HTTP POST 端点，供客户端发送消息。原文是：

> The server **MUST** provide two endpoints: an SSE endpoint ... and a regular HTTP POST
> endpoint for clients to send messages to the server.
> —— [Transports, 2024-11-05](https://modelcontextprotocol.io/specification/2024-11-05/basic/transports.md)

客户端先 GET SSE 端点，建立一条服务器到客户端的流。服务端的第一条事件是 `endpoint`，里面给出客户端后续 POST 的 URI。之后所有客户端消息都 POST 到这个 URI，服务端消息则以 SSE `message` 事件返回，事件数据是 JSON。

这个模型有三个固定特征：SSE 连接承载服务端消息、POST 端点承载客户端消息、POST 地址由 `endpoint` 事件动态下发。客户端不能假设 POST 地址是固定路径。

### 3.2 机制上的差异

把 HTTP+SSE 与 Streamable HTTP 放在一起，差异集中在端点数量、地址发现与消息通道：

| 维度 | HTTP+SSE | Streamable HTTP |
| --- | --- | --- |
| 端点数量 | 两个：SSE 端点 + POST 端点 | 一个 MCP 端点，同时支持 POST 与 GET（2025-11-25） |
| POST 地址 | 由 `endpoint` 事件下发 | 固定为 MCP 端点 |
| 客户端消息 | 每条 POST 到动态地址 | 每条 POST 到 MCP 端点 |
| 服务端消息 | 统一走 SSE `message` 事件 | 请求响应走 POST 的 JSON 或 SSE；独立通知走 GET 流 |
| 会话标识 | 规范未定义统一头；常见实现把标识编进 `endpoint` 下发的 URI | `Mcp-Session-Id` 头（2025-11-25） |

HTTP+SSE 把「连接」与「地址发现」耦合在一起。客户端必须先建 SSE 连接、拿到 `endpoint` 事件，才能发第一条消息。Streamable HTTP 把地址固定下来，客户端可以直接 POST，少一次发现往返。

### 3.3 废弃时间线

HTTP+SSE 在 2024-11-05 作为标准传输引入；2025-03-26 引入 Streamable HTTP 时被标记为 deprecated；2026-07-28 按特性生命周期政策重新归类为 Deprecated（SEP-2596）。

规范原文：

> **Deprecated**: The HTTP+SSE transport from protocol version 2024-11-05 has been
> deprecated since protocol version `2025-03-26` and is classified as Deprecated under the
> feature lifecycle policy (SEP-2596). New implementations **SHOULD NOT** adopt it;
> existing implementations **SHOULD** migrate to Streamable HTTP.
> —— [Streamable HTTP, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http.md)

Deprecated 名册给出的迁移路径是 Streamable HTTP，最早移除时间是「SEP-2596 进入 Final 之后的三个月」。名册同时说明，Deprecated 功能仍留在规范里，旧实现还能按它互通，新实现不应再采用。

### 3.4 迁移与回退

规范给出了双向兼容做法。

**服务端兼容旧客户端**：同时托管旧的 SSE 端点、POST 端点与新的 MCP 端点。规范也允许把旧 POST 端点与新的 MCP 端点合并，但会引入不必要的复杂度。

**客户端兼容旧服务端**：先向用户给的 URL 发 POST，`Accept` 头按 Streamable HTTP 的要求写。如果成功，按新传输继续。如果失败且状态码是 `400 Bad Request`、`404 Not Found` 或 `405 Method Not Allowed`，再发 GET，期待收到 `endpoint` 事件；收到后按旧传输继续。

2026-07-28 版多了一步：回退前要检查响应体。现代服务端也会用 `400` 返回 `UnsupportedProtocolVersionError`、`MissingRequiredClientCapabilityError` 或头校验失败，这些是现代错误，不能当成旧服务端处理。只有响应体为空或不是可识别的现代 JSON-RPC 错误时，才发 GET 等 `endpoint` 事件；需要 `initialize` 的旧版 Streamable HTTP 服务端按第五节的回退流程处理。

工程上把这套探测结果缓存起来，避免每次连接都先失败一次。探测超时要单独设置，旧服务端可能根本不回 POST。

## 四、Streamable HTTP（2025-11-25）

2025-11-25 版的 Streamable HTTP 是当前生态里最常见的一代。大量 SDK、教程与桌面客户端仍按这一代实现。

### 4.1 单端点与 POST

规范要求服务端提供一个 MCP 端点，同时支持 POST 与 GET：

> The server **MUST** provide a single HTTP endpoint path (hereafter referred to as the
> **MCP endpoint**) that supports both POST and GET methods.
> —— [Transports, 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports.md)

客户端每发一条 JSON-RPC 消息，就发一次新的 HTTP POST。POST body 是单条 request、notification 或 response。客户端 **MUST** 在 `Accept` 头里同时列出 `application/json` 与 `text/event-stream`。

```http
POST /mcp HTTP/1.1
Host: mcp.example.com
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2025-11-25
Mcp-Session-Id: 1868a90c7e5b4f0a

{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_weather","arguments":{"location":"Seattle"}}}
```

### 4.2 响应形态：202、JSON 与 SSE

服务端按输入类型分别处理：

| 输入 | 服务端响应 |
| --- | --- |
| notification 或 response | 接受则 `202 Accepted`，无 body；不接受则 HTTP 错误码，body 可带无 `id` 的 JSON-RPC error |
| request | `Content-Type: application/json` 返回单个 JSON 对象，或 `Content-Type: text/event-stream` 打开 SSE 流 |

客户端 **MUST** 同时支持 JSON 与 SSE 两种响应。

SSE 响应的规则比较密：

- 服务端 **SHOULD** 立即发一个带事件 ID、`data` 为空的 SSE 事件，让客户端记住 ID，便于之后用 `Last-Event-ID` 重连。
- 服务端发过带 ID 的事件后，**MAY** 随时关闭连接而不终止 SSE 流，客户端应通过重连来「轮询」；提前关闭时 **SHOULD** 先发标准 `retry` 字段，客户端 **MUST** 遵守。
- SSE 流最终 **SHOULD** 包含对应请求的 JSON-RPC response；在 response 之前，服务端 **MAY** 发与原始请求相关的 request 与 notification；response 发出后 **SHOULD** 终止流。
- 会话过期时，服务端 **MAY** 终止 SSE 流。
- 断连 **SHOULD NOT** 被解释成客户端取消请求。要取消，客户端 **SHOULD** 显式发 MCP `CancelledNotification`。

### 4.3 GET 打开独立流

客户端 **MAY** 向 MCP 端点发 GET，打开一条 SSE 流，让服务端在没有 POST 请求的情况下主动发消息。GET 请求的 `Accept` 头 **MUST** 列出 `text/event-stream`。服务端 **MUST** 返回 `Content-Type: text/event-stream`，或者返回 `405 Method Not Allowed` 表示这个端点不提供 SSE 流。

GET 流上的消息有几个限制：

- 服务端 **MAY** 发 JSON-RPC request 与 notification。
- 这些消息 **SHOULD** 与客户端正在进行的请求无关。
- 服务端 **MUST NOT** 在 GET 流上发 JSON-RPC response，除非是在恢复之前某个客户端请求的流。
- 服务端 **MAY** 随时关闭 SSE 流；客户端也 **MAY** 随时关闭。

GET 流是 2025 版实现服务器主动通知的主要通道。资源更新、工具列表变化这类通知，通常走这条流。

### 4.4 会话生命周期

会话从初始化阶段开始。服务端如果选择有状态会话，会在包含 `InitializeResult` 的 HTTP 响应里带上 `Mcp-Session-Id` 头。

| 阶段 | 规则 |
| --- | --- |
| 分配 | 服务端在初始化响应里下发；ID **SHOULD** 全局唯一且密码学安全（UUID、JWT 或密码学哈希）；**MUST** 只含可见 ASCII 字符（0x21–0x7E） |
| 后续请求 | 客户端 **MUST** 在所有后续 HTTP 请求里带 `Mcp-Session-Id`；要求会话的服务端对缺失该头的非初始化请求 **SHOULD** 返回 `400 Bad Request` |
| 终止 | 服务端 **MAY** 随时终止会话，之后对带该 ID 的请求 **MUST** 返回 `404 Not Found` |
| 404 处理 | 客户端收到带会话 ID 的请求返回 `404` 时，**MUST** 不带会话 ID 重新发 `InitializeRequest`，建立新会话 |
| 主动结束 | 客户端不再需要会话时 **SHOULD** 发 HTTP DELETE，带 `Mcp-Session-Id`；服务端 **MAY** 返回 `405 Method Not Allowed` 表示不允许客户端终止 |

会话 ID 的安全处理也有要求。规范把它指向安全最佳实践里的「Session Hijacking mitigations」一节：ID 要绑定到认证主体，不能只靠一个可猜测的字符串。

工程上会话有两种存法：进程内内存与会话存储。进程内内存要求负载均衡粘会话；共享存储（Redis、数据库）可以让任意实例处理请求，但每次请求多一次存储往返。两种做法都要设置 TTL，并在服务端重启后让旧 ID 返回 404。

### 4.5 协议版本头

使用 HTTP 时，客户端 **MUST** 在所有后续请求里带 `MCP-Protocol-Version: <protocol-version>`，让服务端按版本处理。这个值 **SHOULD** 是初始化时协商出来的版本。

兼容规则：

- 服务端没收到这个头，也没有其他方式识别版本时，**SHOULD** 按 `2025-03-26` 处理。
- 服务端收到非法或不支持的版本时，**MUST** 返回 `400 Bad Request`。

这条规则对网关很重要。网关如果按版本头做路由或限流，要先确认版本头可信；头与 body 不一致时，2026-07-28 版要求服务端拒绝请求。

### 4.6 Origin 校验与本地绑定

Streamable HTTP 的安全要求写在规范里：

1. 服务端 **MUST** 校验所有入站连接的 `Origin` 头，防止 DNS rebinding。`Origin` 存在且非法时，**MUST** 返回 `403 Forbidden`；响应体 **MAY** 是一个无 `id` 的 JSON-RPC error。
2. 本地运行时，服务端 **SHOULD** 只绑定 `127.0.0.1`，不要绑定 `0.0.0.0`。
3. 服务端 **SHOULD** 为所有连接实现适当的认证。

DNS rebinding 的攻击路径是：用户浏览器访问恶意网站，网站把域名解析到 `127.0.0.1`，再向本机 MCP 服务发请求。Origin 校验与本地绑定一起，把这条路径堵住。

### 4.7 可恢复性

SSE 事件可以带 `id` 字段。规范要求：

- 事件 ID **MUST** 在该会话的所有流之间全局唯一；没有会话管理时，在该客户端的所有流之间唯一。
- 事件 ID **SHOULD** 编码足够的信息，让服务端能把 `Last-Event-ID` 关联回正确的流。
- 客户端断线后想恢复，**SHOULD** 向 MCP 端点发 GET，并带 `Last-Event-ID` 头。
- 服务端 **MAY** 重放该 ID 之后、原本会发到断掉那条流上的消息，并从断点继续。
- 服务端 **MUST NOT** 重放原本会发到其他流上的消息。
- 恢复总是走 HTTP GET，无论原流是 POST 还是 GET 打开的。

事件 ID 按流分配，相当于流内的游标。工程上可以把「流 ID + 序号」编码进事件 ID，服务端收到 `Last-Event-ID` 后解出流 ID，从存储里取后续事件。重放窗口要有上限，否则存储会无限增长。

### 4.8 多流约束

客户端 **MAY** 同时保持多条 SSE 流。服务端 **MUST** 把每条 JSON-RPC 消息只发到其中一条流上，**MUST NOT** 把同一条消息广播到多条流。

这条约束常被误解。多条流的存在是为了让不同的请求各自有响应通道，服务端不能图省事把通知复制到所有流。消息丢失的风险由可恢复性机制缓解。

### 4.9 有状态部署的含义

2025 版把「连接级状态」放进了协议：会话 ID、SSE 流、事件游标、GET 通知流。部署上要考虑负载均衡是否粘会话、会话是否放共享存储、代理超时是否大于最长 SSE 流、代理是否缓冲响应、服务端重启后旧会话是否统一返回 404、多副本之间的事件重放数据是否共享。这些是工程决策，规范只规定协议行为，不规定部署方式。

## 五、2026-07-28 的 Streamable HTTP

2026-07-28 版对 Streamable HTTP 做了破坏性调整。这一节按变化点拆开讲，最后给迁移建议。

::: warning 破坏性变化
2026-07-28 版移除了协议级会话与 `Mcp-Session-Id`，移除了 GET 流与 SSE 重放，服务器反向请求改为 MRTR，`initialize` 握手也被移除。按 2025-11-25 写的客户端或服务端不能直接对接新版本，需要按版本探测与回退处理。
:::

### 5.1 无状态化

变更日志的第一条就是移除协议级会话：

> Remove protocol-level sessions and the `Mcp-Session-Id` header from the Streamable HTTP
> transport. List endpoints (`tools/list`, `resources/list`, `prompts/list`) no longer vary
> per-connection. Servers that need cross-call state use explicit, server-minted handles
> passed as ordinary tool arguments (SEP-2567).
> —— [Key Changes, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/changelog.md)

第二条是移除 `initialize` / `notifications/initialized` 握手，改成每个请求在 `_meta` 里带协议版本与客户端能力：

- `io.modelcontextprotocol/protocolVersion`
- `io.modelcontextprotocol/clientCapabilities`
- 客户端 **SHOULD** 在每个请求里带 `io.modelcontextprotocol/clientInfo`
- 服务端 **SHOULD** 在每个结果的 `_meta` 里带 `io.modelcontextprotocol/serverInfo`

版本不匹配时返回 `UnsupportedProtocolVersionError`。服务端 **MUST** 实现 `server/discover`，用来公布支持的协议版本、能力与身份；客户端 **MAY** 在首个请求前调用它做版本选择，也可以在 stdio 上把它当成兼容性探测。

### 5.2 请求头镜像

2026 版仍然用 HTTP 头把关键字段镜像出来，方便网关与可观测性工具在不解析 body 的情况下路由和检查。

| 头 | 来源字段 | 适用请求 |
| --- | --- | --- |
| `MCP-Protocol-Version` | body `_meta` 里的协议版本 | 所有 POST |
| `Mcp-Method` | `method` | 所有请求 |
| `Mcp-Name` | `params.name` 或 `params.uri` | `tools/call`、`resources/read`、`prompts/get` |

这三个头是合规要求。`MCP-Protocol-Version` 的值 **MUST** 与 body `_meta` 里的 `io.modelcontextprotocol/protocolVersion` 一致。不一致时，服务端 **MUST** 返回 `400 Bad Request` 与 `HeaderMismatch` 错误（JSON-RPC 错误码 `-32020`）。

```http
POST /mcp HTTP/1.1
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
Mcp-Method: tools/call
Mcp-Name: get_weather

{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "get_weather",
    "arguments": { "location": "Seattle, WA" },
    "_meta": { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} }
  }
}
```

如果 `Mcp-Name` 的值不能安全地放进 ASCII 头，客户端 **MUST** 用 Base64 哨兵格式：`=?base64?{Base64EncodedValue}?=`。前后缀大小写敏感，必须小写。服务器与中间件在比较头与 body 前要先解码。

服务端还可以用 `x-mcp-header` 把工具参数镜像成 `Mcp-Param-{Name}` 头。这个特性可选，客户端 **MUST** 支持；服务端校验失败时同样返回 `400` 与 `HeaderMismatch`。

### 5.3 移除 GET 流与重放

2026 版把 GET 流、`Last-Event-ID` 与 SSE 事件 ID 都移除了。变更日志写得很直接：

> Remove SSE stream resumability and message redelivery (the `Last-Event-ID` header and SSE
> event IDs) from the Streamable HTTP transport. A broken response stream loses the
> in-flight request; clients **MUST** re-issue it as a new request with a new request ID.
> —— [Key Changes, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/changelog.md)

服务端如果只支持 2026 版，收到旧流量时规范建议这样处理：

| 旧行为 | 新服务端处理 |
| --- | --- |
| HTTP GET 或 DELETE 到 MCP 端点 | 返回 `405 Method Not Allowed` |
| 请求带 `Mcp-Session-Id` | 忽略，不铸造也不回显会话 ID |
| 请求带 `Last-Event-ID` | 忽略，流不可恢复 |

断流后的恢复责任完全转到客户端：重新发一个全新的请求，用新的请求 ID。工具如果有副作用，重试前要确认幂等性。

### 5.4 subscriptions/listen

2026 版用 `subscriptions/listen` 取代了两样东西：GET 端点，以及 `resources/subscribe` / `resources/unsubscribe`。

客户端发一个 `subscriptions/listen` 请求，服务端返回的 SSE 流保持打开，只推送客户端明确订阅的通知类型：`toolsListChanged`、`promptsListChanged`、`resourcesListChanged`、`resourceSubscriptions`。

服务端先回一条确认通知，之后的变更通知带 `io.modelcontextprotocol/subscriptionId` 标签。请求级的 `notifications/progress` 与 `notifications/message` 不走这条流，仍然走它们所属请求的响应流。

长连接需要保活。规范鼓励服务端周期性发 SSE 注释行（以冒号开头，例如 `:\r\n`），防止中间设备或客户端空闲超时把连接关掉。客户端必须忽略注释行，不能当成畸形输入。

### 5.5 服务器反向交互改为 MRTR

2025 版允许服务端在 SSE 流上直接发 JSON-RPC request，例如 `sampling/createMessage`。2026 版禁止这样做，改成多轮请求模式（Multi Round-Trip Requests，MRTR）：服务端需要额外输入时返回 `InputRequiredResult`，`resultType` 为 `"input_required"`，`inputRequests` 里列出需要的请求；客户端收集输入后，带上 `inputResponses` 重试原始请求；服务端返回最终结果。

所有结果都带 `resultType`：普通结果是 `"complete"`，中间结果是 `"input_required"`。客户端收到旧版服务端不带该字段的结果时，**MUST** 按 `"complete"` 处理。

对传输层来说，这条变化的含义是：SSE 流只承载「与当前请求相关的通知 + 最终响应」，不再承载独立的服务器请求。双向能力的实现方式从「反向请求」变成「客户端重试」。

### 5.6 两代对照

| 维度 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 端点方法 | POST + GET | 仅 POST |
| 协议级会话 | `Mcp-Session-Id` | 移除 |
| 初始化 | `initialize` 握手 | 移除；每请求 `_meta` + `server/discover` |
| 版本声明 | 握手协商 + `MCP-Protocol-Version` | 每请求 `MCP-Protocol-Version` + body `_meta` |
| 方法/名称头 | 无 | `Mcp-Method`、`Mcp-Name` |
| 服务端反向请求 | 允许在 SSE 流上发 | 禁止，改 MRTR |
| 长连接通知 | GET SSE 流、资源订阅 | `subscriptions/listen` |
| 断流恢复 | 事件 ID + `Last-Event-ID` | 移除；新请求 ID 重发 |
| 取消 | `CancelledNotification` | 关闭 SSE 响应流 |
| 部署状态 | 需要会话粘滞或共享存储 | 可无状态、任意实例处理 |

### 5.7 迁移建议

客户端先按现代版本发请求；收到 `400` 时检查响应体，识别现代错误后按提示修正或换版本，不要盲目回退到 `initialize`。断流后重新发请求，使用新的请求 ID；有副作用的工具先确认幂等；把 `subscriptions/listen` 纳入重连流程，断线后重新订阅；每次请求都带 `_meta` 与镜像头。

服务端去掉进程内会话依赖，跨调用状态改成显式句柄；对旧客户端的 GET 与 DELETE 返回 405，`Mcp-Session-Id` 与 `Last-Event-ID` 忽略；校验头与 body 的一致性，失败返回 `HeaderMismatch`；SSE 响应加 `X-Accel-Buffering: no`，长连接按需发注释行保活。

网关不要依赖会话 ID 做路由，2026 版没有这个头；如果要按 `Mcp-Method`、`Mcp-Name` 做策略，先确认版本头表明服务端会做头体校验，避免信任未校验的头。

## 六、WebSocket

WebSocket 经常出现在 MCP 传输的讨论里。先把官方状态与实现现状分开。

### 6.1 官方定位

截至 2026-07-28，官方标准传输仍然只有 stdio 与 Streamable HTTP。WebSocket 不在这个列表里。

规范允许自定义传输：

> Clients and servers **MAY** implement additional custom transport mechanisms to suit
> their specific needs. The protocol is transport-agnostic and can be implemented over any
> communication channel that supports bidirectional message exchange.
>
> Implementers who choose to support custom transports **MUST** preserve the JSON-RPC
> message format, the message patterns, and the per-request metadata model.
> —— [Transports, 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports.md)

2025-11-25 版的措辞是 **MUST** 保留 JSON-RPC 消息格式与生命周期要求。两代都要求自定义传输文档化连接建立与消息交换方式。WebSocket 可以换通道，协议语义不能换：方法名、通知类型、错误码、请求元数据仍然按 MCP 的规则来。

### 6.2 现有实现

官方 Python SDK 的 1.x 历史版本曾提供 `src/mcp/client/websocket.py`，其中的 `websocket_client` 使用 `mcp` 子协议建立连接，把收到的文本消息解析成 JSON-RPC，把写出的消息序列化成 JSON 文本；该传输已在 [2026-06-08 的 #2785](https://github.com/modelcontextprotocol/python-sdk/pull/2785) 中移除。npm 生态里有 `mcp-websocket`，定位是给 TypeScript 官方 SDK 增加 WebSocket 传输，属于社区包。

这两类实现都只能算「源码级 / 社区实现」。用它们不代表 WebSocket 获得了标准传输的地位，也不保证不同实现之间能互通。

### 6.3 自己实现要考虑什么

| 议题 | 需要决定的点 |
| --- | --- |
| 分帧 | 一条 JSON-RPC 消息一个文本帧，还是允许一个帧里拼多条；后者要自定义分隔符 |
| 子协议 | 是否协商 `mcp`；协商失败时如何报错 |
| 鉴权 | 握手阶段用 `Authorization` 头、Cookie，还是首帧发 token；token 过期后如何重连 |
| Origin | 是否校验 `Origin`；浏览器场景下这与 CORS 是两件事 |
| 心跳 | 用 WebSocket ping/pong，还是应用层 `ping`；MCP 的 `ping` 方法在 2026-07-28 已移除 |
| 重连与背压 | 断线后是否重发在途请求；发送缓冲满时阻塞、丢消息还是断开 |
| 代理与取消 | 中间设备是否支持 WebSocket 升级；取消映射到 `notifications/cancelled` 还是关闭连接 |

分帧是最容易出互操作问题的一项。WebSocket 本身保留消息边界，一条消息一个帧最省事；一旦允许一个帧里放多条 JSON，或者把一条 JSON 拆到多个帧，就需要自己定义长度前缀或分隔符，另一端也必须按同样的约定解析。

### 6.4 适用场景与代价

WebSocket 有吸引力的场景通常有两个前提：现有系统已经围绕 WebSocket 建好了连接管理、鉴权、心跳与推送链路；业务需要低延迟的双向推送，HTTP 的请求-响应与 SSE 模型不够顺手。典型例子是浏览器端应用、实时协作工具、已有 WebSocket 网关的内部平台。

需要提醒的是，2026-07-28 版已经禁止服务端主动发 JSON-RPC request，双向能力主要体现在通知上。WebSocket 的全双工优势，在 MCP 语义下没有早期想象得那么大。

| 维度 | WebSocket 自定义传输 |
| --- | --- |
| 规范保证 | 无；只有自定义传输的通用约束 |
| 互操作 | 取决于两端是否采用同一套分帧、子协议与鉴权约定 |
| 鉴权 | 自理；可以复用现有网关，也可以自己实现 |
| 代理与 TLS | 自理；要确认升级请求与空闲超时 |
| 心跳与重连 | 自理；MCP 的 `ping` 方法在 2026-07-28 已移除 |
| 调试 | 需要专门的帧级工具，排错成本高于 HTTP |

结论：新项目优先 Streamable HTTP。只有在已有 WebSocket 基础设施、且两端都由自己控制时，才考虑 WebSocket；选它之前先把分帧、鉴权、心跳、重连四件事写成文档。

## 七、部署拓扑

这一节把传输放回部署环境。规范要求与工程建议分开写，前者标出处，后者是实践建议。

### 7.1 stdio 的进程与容器边界

stdio 服务端是客户端拉起的子进程，天然与客户端同机、同用户、同文件系统。容器化时，客户端必须能在同一个容器或同一个命名空间里启动服务端进程；跨容器调用 stdio 需要额外的进程管理。

```bash
docker run -i --rm \
  -e MCP_TOKEN="$MCP_TOKEN" \
  -v "$PWD/data:/data:ro" \
  mcp-filesystem-server
```

`-i` 保持 stdin 打开，`stdout` 留给 MCP 消息，`stderr` 交给容器日志。不要把 stdio 服务端做成长期运行的独立容器再通过 `docker exec` 逐条调用，进程生命周期与连接语义会对不上。容器里作为 PID 1 运行时，确保信号能传到应用进程；必要时加 `--init`。Kubernetes 里 stdio 服务端通常作为客户端 Pod 的 sidecar 或子进程存在，不暴露 Service，扩缩容跟随客户端。

### 7.2 HTTP 拓扑

```mermaid
flowchart LR
    C["MCP Client"] -->|"HTTPS"| I["Ingress / TLS 终止"]
    I --> G["API Gateway<br/>鉴权、限流、路由"]
    G --> S1["MCP Server Pod 1"]
    G --> S2["MCP Server Pod 2"]
    S1 --> B["后端服务 / 数据库"]
    S2 --> B
    C -.->|"OAuth 2.1 授权"| A["Authorization Server"]
    A -.->|"元数据、令牌"| G
```

MCP 服务端是独立进程，可以多副本部署。Ingress 负责 TLS，Gateway 负责鉴权与限流，MCP Server 负责协议与工具逻辑。

### 7.3 反向代理与流式缓冲

SSE 对代理很敏感。代理默认会缓冲响应，等攒够一批再发给客户端，流式语义就没了。2026-07-28 版建议服务端在 SSE 响应里加 `X-Accel-Buffering: no`，告诉 nginx 这类反向代理关闭响应缓冲。nginx 侧还可以显式配置：

```nginx
location /mcp {
    proxy_pass http://mcp_backend;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 3600s;
    gzip off;
}
```

`proxy_buffering off` 是关闭缓冲的关键，只加响应头不一定覆盖所有代理层。`proxy_read_timeout` 要大于最长流的持续时间；工具执行几分钟、订阅流长期打开，都需要相应放大。对 `text/event-stream` 关闭 gzip，压缩会引入额外缓冲。多级代理要逐层检查，任何一层缓冲都会让前端看到「一次性收到全部事件」。连接数按「并发请求 + 并发订阅流」估算，长连接会占住 worker 连接。

### 7.4 CORS 与 Origin

规范要求服务端 **MUST** 校验 `Origin`，非法时返回 `403`。这条要求防的是 DNS rebinding，与浏览器跨域是两件事。

浏览器客户端从 `https://app.example.com` 访问 `https://mcp.example.com/mcp` 时，还需要正确的 CORS 响应：`Access-Control-Allow-Origin` 精确匹配来源，`Access-Control-Allow-Headers` 包含 `Content-Type`、`Authorization`、`MCP-Protocol-Version`、`Mcp-Method`、`Mcp-Name` 以及实际用到的 `Mcp-Param-<Name>` 头，并加 `Vary: Origin`。

工程建议：允许的来源用精确匹配，不要用 `*` 配 `credentials`；`Allow-Methods` 按实际支持的方法写；Origin 校验通过只说明请求来自允许的页面，身份认证仍然要做；反向代理如果改写 `Origin`，校验逻辑要放在改写之前，或者保证改写规则不会绕过白名单。

### 7.5 OAuth 2.1

授权规范对 HTTP 传输给出了完整框架：

- 授权是 **OPTIONAL** 的；支持时，HTTP 传输的实现 **SHOULD** 遵循该规范；stdio **SHOULD NOT** 走这套流程，凭据从环境读取。
- HTTP 服务端扮演 OAuth 2.1 资源服务器，客户端扮演 OAuth 2.1 客户端。
- 服务端 **MUST** 实现 OAuth 2.0 Protected Resource Metadata（RFC 9728），客户端 **MUST** 用它发现授权服务器。
- 客户端 **MUST** 实现 Resource Indicators（RFC 8707），在授权请求与令牌请求里带 `resource` 参数。
- 访问令牌放在 `Authorization: Bearer <token>` 头里，每个 HTTP 请求都要带；令牌 **MUST NOT** 放在 URI 查询串里。
- 服务端 **MUST** 校验令牌是发给自己的，拒绝其他 audience 的令牌，也 **MUST NOT** 透传令牌。

工程上通常在网关做第一层校验：验签、检查过期时间、检查 audience、检查 scope。MCP 服务端再做一次业务级授权，确认这个主体能调用这个工具。

### 7.6 Kubernetes Service 与 Ingress

2025-11-25 版如果服务端使用会话，就需要会话粘滞，或者把会话放共享存储。Ingress 可以按 cookie 做亲和，Service 可以设 `sessionAffinity: ClientIP`，两种都有局限；多副本之间的事件重放数据也要共享，否则断线恢复可能落到没有游标的实例上。

2026-07-28 版协议无状态，Service 可以普通轮询；跨调用状态用显式句柄，句柄放共享存储，任意实例都能处理。扩缩容按 CPU、并发请求数、活跃 SSE 连接数综合判断。

通用配置：Ingress 超时要覆盖最长请求与订阅流；`terminationGracePeriodSeconds` 要留出在途请求完成的时间，配合 preStop 摘流量；用 PodDisruptionBudget 限制同时中断的副本数；健康检查区分 liveness 与 readiness，进程活着但无法连后端时不应该继续接流量。

### 7.7 超时、重试与取消

| 场景 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 流断线 | 可用 `Last-Event-ID` 恢复 | 请求已丢，换新 ID 重发 |
| 客户端取消 | 发 `CancelledNotification` | 关闭 SSE 响应流 |
| stdio 取消 | 发 `notifications/cancelled` | 发 `notifications/cancelled` |
| 服务端主动请求 | 可在 SSE 流上发 | 改 MRTR，客户端重试原请求 |

工程建议：连接超时、读超时、空闲超时分开配置，SSE 的空闲超时要大于服务端保活间隔；重试只对幂等工具自动进行，有副作用的工具先查状态或要求调用方确认；2026 版断流重发要换新的请求 ID；取消要传到工具实现，HTTP 层断开后服务端应尽快停止计算；可观测性上，规范记录了在 `_meta` 里传 OpenTelemetry 的 `traceparent`、`tracestate`、`baggage` 的约定。

## 八、选型矩阵

把前面的内容收成一张表。三类传输的对比按任务要求覆盖部署位置、双向能力、会话、鉴权、断线恢复、适合场景与官方状态。

| 维度 | stdio | Streamable HTTP | WebSocket（社区） |
| --- | --- | --- | --- |
| 官方状态 | 标准传输 | 标准传输 | 未进入标准列表；自定义传输 |
| 部署位置 | 客户端本机，子进程 | 远程服务端，独立进程 | 远程或本机，独立服务 |
| 双向能力 | 全双工；2026 版反向请求改 MRTR | 请求-响应 + SSE 通知；2025 版支持反向请求，2026 版改 MRTR | 全双工；协议语义仍按 MCP |
| 会话 | 进程生命周期即边界；无协议级会话 ID | 2025 版 `Mcp-Session-Id`；2026 版移除 | 无规范定义，由实现约定 |
| 鉴权 | 环境变量、操作系统权限 | OAuth 2.1 框架（规范定义），也可自定义 | 无规范定义，由实现约定 |
| 断线恢复 | 重启进程，重发请求 | 2025 版事件 ID + `Last-Event-ID`；2026 版换新 ID 重发 | 自理；取决于实现 |
| 适合场景 | 本机 IDE、CLI、桌面应用、单用户工具 | 远程服务、多租户、工具网关、集中鉴权 | 已有 WebSocket 基础设施、强实时推送 |
| 主要代价 | 不能跨机、不能独立扩缩容 | 代理与流式配置复杂；两代协议有兼容成本 | 无规范保证；分帧、鉴权、心跳、重连都要自理 |

HTTP 两代的细对比放在第五节，这里只补充选型判断：

- 本机、单用户、由客户端拉起进程，选 stdio。
- 跨网络、多用户、需要集中鉴权，选 Streamable HTTP。
- 新项目优先 2026-07-28 版，按无状态设计；生态兼容压力大时先按 2025-11-25 版实现，同时准备版本探测。
- 只在对接旧客户端或旧服务端时实现 HTTP+SSE，并把它放在兼容层，不要作为主路径。
- 已有 WebSocket 网关且两端可控时，才评估社区 WebSocket 方案；评估清单至少包含分帧、子协议、鉴权、心跳、重连、互操作测试。

## 九、小结

- 传输层要分成三个概念看：JSON-RPC 消息定义说什么，传输分帧定义怎么切，会话状态定义跨请求记什么。三者混在一起，排错就会找错层。
- stdio 用 UTF-8、newline-delimited JSON 走子进程标准流；`stdout` 只能写合法 MCP 消息，日志走 `stderr`；关闭顺序是关 `stdin`、等待退出、必要时 `SIGTERM` 升级到 `SIGKILL`。
- HTTP+SSE 是 2024-11-05 的两端点模型，靠 `endpoint` 事件下发 POST 地址；2025-03-26 起 deprecated，2026-07-28 进入 Deprecated 名册，迁移路径是 Streamable HTTP。
- 2025-11-25 的 Streamable HTTP 用单一端点，POST 发消息，`Accept` 必须同时写 JSON 与 SSE，响应可以是 `202`、JSON 或 SSE；GET 开独立流；`Mcp-Session-Id`、`MCP-Protocol-Version`、Origin 校验、`Last-Event-ID` 恢复与多流约束都要按规范处理。
- 2026-07-28 移除了协议级会话、`Mcp-Session-Id`、GET 流、SSE 重放与 `initialize`，改成每请求 `_meta` 与 `MCP-Protocol-Version`、`Mcp-Method`、`Mcp-Name` 头；长连接通知改走 `subscriptions/listen`，服务器反向请求改走 MRTR。
- WebSocket 不在官方标准传输列表；规范允许自定义传输，但必须保留 JSON-RPC 格式、消息模式与每请求元数据。Python SDK 的历史源码与社区包提供了实现，互操作没有规范保证。
- 部署上，stdio 关注进程与容器边界，Streamable HTTP 关注反向代理、TLS、CORS 与 Origin、OAuth 2.1、流式缓冲与 K8s 连接管理；2025 版需要会话粘滞或共享存储，2026 版可以无状态部署。
- 选型顺序：本机单用户用 stdio；跨网络多用户用 Streamable HTTP；新项目优先 2026-07-28 并准备旧版兼容；HTTP+SSE 只做兼容；WebSocket 只在已有基础设施且两端可控时评估。
