# 10 总结：选型决策表与学习路线图

前面九篇分别拆了角色、报文、生命周期、三原语、传输、Agent 接入、安全、生产化与生态。这一篇把它们收成几张能直接拿去开会用的表：传输怎么选、能力怎么选、部署放哪里、SDK 与协议版本怎么定、上线前查什么。所有结论沿用前文口径，基准版本仍是 2025-11-25，涉及 2026-07-28 的地方单独标注。

## 一、一张图回顾：MCP 的分层与角色

MCP 的架构可以压成两层三块：数据层定义消息与方法语义，传输层负责把消息送到对端；Host 持有模型与用户界面，Client 负责一条连接，Server 暴露能力。

```mermaid
flowchart TB
    subgraph HOST["Host 应用：模型、界面与授权策略"]
        U["用户"]
        M["模型"]
        C1["MCP Client A"]
        C2["MCP Client B"]
        U --> M
        M --> C1
        M --> C2
    end
    subgraph DATA["数据层：JSON-RPC 2.0 与方法语义"]
        MSG["请求 / 响应 / 通知"]
        PRIM["Server 三原语<br/>Tools / Resources / Prompts"]
    end
    subgraph TRANS["传输层：连接、分帧与鉴权"]
        T1["stdio"]
        T2["Streamable HTTP"]
    end
    C1 --> MSG
    C2 --> MSG
    MSG --> T1
    MSG --> T2
    T1 --> S1["Server A：本地子进程"]
    T2 --> S2["Server B：远程服务"]
    S1 --> PRIM
    S2 --> PRIM
```

三个角色的数量关系与职责边界，决定了排错时该找谁。

| 角色 | 数量关系 | 主要职责 | 安全落点 |
| --- | --- | --- | --- |
| Host | 1:N 创建 Client | 持有模型与界面，决定启动哪些 Server，执行用户授权 | 确认框、凭据存储、跨 Client 策略 |
| Client | 与一个 Server 1:1 | 维持连接、能力协商、请求路由、通知订阅 | 每条连接独立的能力与权限 |
| Server | 可被多个 Client 连接 | 暴露三原语，执行工具，返回资源与模板 | 工具实现、输入校验、输出净化 |

Server 的三原语按控制权分工，这一条贯穿整个专栏。

| 原语 | 控制权 | 主要方法 | 适合放什么 |
| --- | --- | --- | --- |
| Tools | model-controlled | `tools/list`、`tools/call` | 查询、计算、写入、调用外部 API |
| Resources | application-driven | `resources/list`、`resources/templates/list`、`resources/read`、`resources/subscribe` | 文件、数据库 schema、文档、配置片段 |
| Prompts | user-controlled | `prompts/list`、`prompts/get` | 固定流程、审查模板、写作指令 |

版本口径要跟着图一起记。2025-11-25 及更早的实现用 `initialize` 握手建立会话；2026-07-28 删除了握手与协议级会话，改为每个请求在 `params._meta` 里携带协议版本与客户端能力，服务端用 `server/discover` 公布支持的版本、能力与身份。读线上文档或新 SDK 时，先确认对方按哪一代实现。

## 二、传输选型决策表：stdio / Streamable HTTP / HTTP+SSE / WebSocket

官方标准传输只有 stdio 与 Streamable HTTP。HTTP+SSE 是 2024-11-05 的历史传输，2025-03-26 起 deprecated，2026-07-28 进入 Deprecated 名册；WebSocket 从未进入标准列表，属于自定义传输。

| 维度 | stdio | Streamable HTTP | HTTP+SSE（遗留） | WebSocket（非标准） |
| --- | --- | --- | --- | --- |
| 官方状态 | 标准传输，2024-11-05 起保留 | 标准传输，2025-03-26 引入 | 已废弃，2026-07-28 列入 Deprecated 名册 | 未进入标准列表；规范允许 custom transports |
| 部署位置 | 客户端本机，子进程 | 远程独立服务；2025 版支持 POST 与 GET，2026 版仅要求 POST | 远程独立服务，客户端先 GET 流再向 endpoint 事件给出的地址 POST | 远程或本机，独立服务 |
| 鉴权 | 环境变量与操作系统账户；stdio 不走 HTTP 授权框架 | OAuth 2.1 框架（规范定义），也可自定义；OAuth 对 HTTP 传输是可选的 | 沿用 HTTP 授权，旧实现各自处理 | 无规范定义，由实现约定 |
| 会话与状态 | 进程生命周期即边界，无协议级会话 ID | 2025 版有 `Mcp-Session-Id`；2026 版无状态，每请求自带元数据 | 依赖长连接与 `endpoint` 事件 | 由实现约定 |
| 断线恢复 | 重启进程，重发请求 | 2025 版用事件 ID 与 `Last-Event-ID` 续传；2026 版断流即丢请求，换新 `id` 重试 | 依赖 SSE 重连，旧实现各自处理 | 自理，取决于实现 |
| 适用场景 | 本机 IDE、CLI、桌面应用、单用户工具 | 远程服务、多租户、工具网关、集中鉴权 | 仅用于对接旧客户端或旧服务端的兼容层 | 已有 WebSocket 基础设施、强实时推送、两端可控 |
| 不适用场景 | 跨机、多用户、集中鉴权、独立扩缩容 | 需要零网络配置的本机小工具；代理无法支持流式响应时只能退回单 JSON | 新项目主路径 | 需要规范保证互操作、跨厂商客户端 |
| 主要代价 | 与客户端同机同权限，不能独立扩缩容 | 代理缓冲、超时、OAuth、两代协议兼容 | 已弃用，迁移债 | 分帧、子协议、鉴权、心跳、重连全部自理 |

选型顺序可以固定成四步：

1. 服务端由客户端在本机拉起、只服务一个用户，选 stdio。
2. 跨网络、多用户、需要集中鉴权或独立扩缩容，选 Streamable HTTP。
3. 只有对接旧客户端或旧服务端时，才实现 HTTP+SSE 回退，并把它放在兼容层。
4. 已有 WebSocket 网关且两端都由自己控制时，才评估社区 WebSocket 方案，评估清单至少覆盖分帧、子协议、鉴权、心跳、重连与互操作测试。

Streamable HTTP 的两代差异会直接影响部署方式，单独列一张表。

| 维度 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 端点方法 | POST 与 GET | 仅 POST |
| 会话 | `Mcp-Session-Id`，失效返回 404 后重新初始化 | 移除协议级会话 |
| 断流恢复 | 事件 ID 加 `Last-Event-ID` 重放 | 移除重放，客户端换新 `id` 重发 |
| 服务器反向请求 | 允许在 SSE 流上发 | 禁止，改用 MRTR |
| 请求元数据 | 握手协商加请求头 | 每请求 `_meta` 加 `MCP-Protocol-Version`、`Mcp-Method`、`Mcp-Name` 镜像头 |
| 长连接通知 | GET SSE 流与资源订阅 | `subscriptions/listen` |

## 三、能力选型：Tools / Resources / Prompts 的判定流程

先看控制权，再看副作用。控制权决定谁发起，副作用决定风险等级。

```mermaid
flowchart TD
    A["要暴露的能力是什么？"] --> B{"模型需要自己决定<br/>何时执行动作？"}
    B -- "是" --> T["Tools<br/>tools/list、tools/call"]
    B -- "否" --> C{"需要把文件、文档或<br/>数据库结构提供给模型？"}
    C -- "是" --> R["Resources<br/>resources/list、resources/read"]
    C -- "否" --> D{"用户要一键触发<br/>固定流程或模板？"}
    D -- "是" --> P["Prompts<br/>prompts/list、prompts/get"]
    D -- "否" --> E["拆成动作、上下文、触发方式<br/>分别归类"]
    T --> F{"会改变外部状态<br/>或需要实时数据？"}
    F -- "是" --> T1["按高风险工具设计<br/>确认、幂等、审计"]
    F -- "否" --> T2["仍按 Tools 暴露<br/>用 annotations 标注只读"]
```

判定流程背后的三条结论：

- **模型动手，用 Tools。** 模型选择工具名与参数，Client 在确认后发 `tools/call`。查询、计算、写入、调用外部 API 都属于这一类。
- **给模型看资料，用 Resources。** 资源用 URI 定位，由宿主应用决定读哪些、何时读、放进哪段上下文。协议没有给模型一个直接读取资源的入口；需要模型自主取文件时，通常再包一层 Tool，或者由宿主按策略自动纳入。
- **用户一键触发固定流程，用 Prompts。** 用户从斜杠命令、菜单或按钮里选中模板，`prompts/get` 返回一组消息。Prompts 只负责展开模板，副作用仍由后续的 Tools 产生。

组合场景按同一张表判断：

| 需求 | 选择 | 理由 |
| --- | --- | --- |
| 模型要实时查库或执行动作 | Tools | 模型可以自主选择并传参 |
| 把文档、schema、配置提供给模型 | Resources | 只读、可按 URI 定位、宿主控制上下文 |
| 用户一键发起代码审查 | Prompts | 用户显式选择，参数化展开成消息 |
| 审查完还要查数据或提 issue | Prompts 加 Tools | 提示词负责开场，工具负责动作 |
| 模型需要自主发现文档 | Resources 加宿主策略，或包一层 Tool | 协议不提供模型直接读取资源的入口 |
| 同一段长指令反复使用 | Prompts | 固化模板，减少重复输入 |

## 四、部署形态：本地单机、远程多租户、混合

部署形态决定传输、鉴权、状态与扩缩容四件事。下面三张表按同一组维度对照，方便直接拿去做方案评审。

### 4.1 本地单机

| 维度 | 做法 |
| --- | --- |
| 传输 | stdio，Host 拉起 Server 子进程 |
| 进程与连接 | 通常一个 Client 对应一个子进程，随 Host 启动与退出 |
| 鉴权 | 环境变量传凭据，权限边界由操作系统账户决定 |
| 状态 | 进程内状态即可，无协议级会话 |
| 扩缩容 | 跟随 Host，不能独立扩缩容 |
| 日志与追踪 | 日志写 stderr，本地文件或 Host 日志面板 |
| 适用 | 桌面 AI 应用、IDE 插件、CLI 工具、单用户脚本 |
| 主要风险 | 与 Host 同机同权限、供应链与工具投毒、stdio 被误当沙箱 |

本地形态的工程重点是进程生命周期与权限收窄：`stdout` 只写 MCP 消息，日志走 `stderr`；服务端用非 root 账户运行，文件目录按最小权限挂载，凭据按 Server 单独发放。

### 4.2 远程多租户

| 维度 | 做法 |
| --- | --- |
| 传输 | Streamable HTTP，独立服务端，网关后多副本 |
| 进程与连接 | 一个 Server 服务多个 Host 的 Client；2025 版可能带会话，2026 版无状态 |
| 鉴权 | OAuth 2.1：RFC 9728 发现、PKCE S256、RFC 8707 `resource`、audience 校验、增量 scope |
| 状态 | 2025 版用会话粘滞或共享存储；2026 版用服务端签发的显式句柄 |
| 扩缩容 | 按并发请求、活跃 SSE 流与 CPU 扩缩；2026 版可普通轮询 |
| 日志与追踪 | 网关与服务端分层日志，`_meta` 传 `traceparent`、`tracestate`、`baggage` |
| 适用 | SaaS 工具平台、企业共享工具层、跨团队工具网关 |
| 主要风险 | 租户越权、SSRF、限流缺失、代理缓冲、令牌透传 |

远程形态的重点在边界：网关做 TLS、鉴权、限流与路由，MCP Server 再做业务级授权；每个请求都要校验令牌 audience 与 scope；多租户数据按主体与租户双重隔离。

### 4.3 混合：本地工具加远程数据

| 维度 | 做法 |
| --- | --- |
| 传输 | 本地工具走 stdio，远程数据走 Streamable HTTP，Host 内两个 Client |
| 进程与连接 | 本地子进程随 Host 生命周期，远程连接独立维护 |
| 鉴权 | 两套凭据分开：本地用环境变量，远程用 OAuth 令牌 |
| 状态 | 本地进程内状态加远程显式句柄，分别管理 TTL |
| 扩缩容 | 本地跟随 Host，远程按服务容量独立扩缩 |
| 日志与追踪 | 统一 trace id，把本地工具与远程请求串到一条链路 |
| 适用 | Agent 读本地文件再查业务库、桌面端加企业数据服务 |
| 主要风险 | 跨 Server 数据污染、双重超时与重复重试、凭据混用 |

混合形态是 Agent 落地最常见的形状。要点有三条：本地 Server 的结果对远程 Server 属于不可信输入；超时预算要按两段链路分别分配，外层大于内层；本地与远程的凭据不共享，审计日志按 Server 分开记录。

## 五、SDK 与语言选型：10 种语言、两代 API 与版本锁定

官方 SDK 按功能完整度、维护承诺与文档质量分为三个 Tier。Tier 1 是默认起点，Tier 2 要接受更长的维护窗口，Tier 3 重点看最近发布与 issue 响应。

| SDK | Tier | 官方仓库 |
| --- | --- | --- |
| TypeScript | Tier 1 | `modelcontextprotocol/typescript-sdk` |
| Python | Tier 1 | `modelcontextprotocol/python-sdk` |
| C# | Tier 1 | `modelcontextprotocol/csharp-sdk` |
| Go | Tier 1 | `modelcontextprotocol/go-sdk` |
| Rust | Tier 1 | `modelcontextprotocol/rust-sdk` |
| Ruby | Tier 1 | `modelcontextprotocol/ruby-sdk` |
| Java | Tier 2 | `modelcontextprotocol/java-sdk` |
| Swift | Tier 3 | `modelcontextprotocol/swift-sdk` |
| PHP | Tier 3 | `modelcontextprotocol/php-sdk` |
| Kotlin | Tier 3 | `modelcontextprotocol/kotlin-sdk` |

Tier 的硬指标包括一致性测试通过率、新特性跟进时间、issue 分诊与关键 bug 修复时限、稳定版与文档要求。Tier 1 要求一致性测试 100% 通过、新协议特性在版本发布前完成；Tier 2 是 80% 与 6 个月内；Tier 3 没有最低要求。Tasks、MCP Apps 这类扩展不纳入 Tier 必测范围，依赖扩展时还要单独查支持矩阵。

SDK 的两代 API 与协议两代对应，迁移时不能只改版本号。

| 项目 | 2025-11-25 代 | 2026-07-28 代 |
| --- | --- | --- |
| Python 包 | `mcp[cli]` 1.x | `mcp[cli]` 2.x |
| Python 服务端类 | `FastMCP`（`mcp.server.fastmcp`） | `MCPServer`（`mcp.server`） |
| TypeScript 包 | `@modelcontextprotocol/sdk` | `@modelcontextprotocol/server`、`@modelcontextprotocol/client` |
| TypeScript stdio 入口 | `new StdioServerTransport()` 加 `server.connect()` | `serveStdio(createServer)` |
| 生命周期 | `initialize` 握手 | `server/discover`，无 `initialize` |

锁定版本的策略按项目阶段分：

- 新项目先定协议代际，再选 SDK。生态兼容压力大时按 2025-11-25 与 1.x 起步，同时预留版本探测。
- Python 端把依赖限制在 `mcp[cli]>=1.2,<2`，TypeScript 端用 `@modelcontextprotocol/sdk@^1` 加 `zod@3`，锁文件一起提交。
- 团队与 CI 使用同一套锁文件；教程代码与 SDK 主版本必须对齐，否则导入路径和启动方式会对不上。
- 升到 2026 代时，先读对应版本文档，再改包名、导入路径、服务端入口与传输启动方式；`FastMCP` 这套路径不会出现在 2026 文档里。
- Java 栈接受 Tier 2 的维护承诺；Swift、PHP、Kotlin 用于移动端或既有技术栈时，先确认最近 release 与 issue 响应。
- 依赖 Tasks、Apps、Skills 时，先查扩展支持矩阵，不要按核心协议的 Tier 推断扩展可用性。

## 六、协议版本决策：继续 2025-11-25，还是迁往 2026-07-28

结论先给：存量系统按 2025-11-25 稳定运行，新项目优先按 2026-07-28 设计；两端生态不齐时做双栈与版本探测，按流量逐步切换。

### 6.1 继续用 2025-11-25 的条件

| 条件 | 说明 |
| --- | --- |
| 客户端只支持 `initialize` | Claude Desktop 与大量现成客户端仍按握手这一代工作 |
| 依赖服务器反向请求 | 需要 Server 在 SSE 流上发 `sampling/createMessage`、`roots/list`、`elicitation/create` |
| 依赖资源订阅与续传 | 使用 `resources/subscribe`、`Last-Event-ID` 恢复断流 |
| 依赖 `ping` 做心跳 | 运行环境用协议级心跳判断连接存活 |
| SDK 锁在 1.x | 升级 2.x 需要改导入路径与入口，短期没有迁移预算 |
| 现成 Server 生态 | 依赖的参考服务器或第三方 Server 尚未支持 2026 代 |

这些条件会随时间减少。继续用 2025-11-25 时，至少把版本探测、双栈入口与迁移计划写进设计文档，避免把技术债留成隐性依赖。

### 6.2 迁往 2026-07-28 的收益与成本

收益：

- **无状态**：每个请求自带协议版本与客户端能力，服务端不依赖同一连接上的先前请求，任意实例都能处理任意请求。
- **易扩容**：不再需要会话粘滞或共享会话存储，负载均衡可以普通轮询，扩容按普通 HTTP 服务估算。
- **发现更直接**：`server/discover` 一次返回支持的版本、能力、身份与 `ttlMs`、`cacheScope`，客户端可缓存，stdio 上还能用它做新旧协议探测。
- **错误更明确**：`-32020` HeaderMismatch、`-32021` MissingRequiredClientCapability、`-32022` UnsupportedProtocolVersion 把请求级校验失败分开。
- **连接管理更简单**：移除 `ping`、GET 流与协议级会话，网关与客户端少一套保活与重放逻辑。

成本：

- **去会话**：所有跨请求状态要改成服务端签发的显式句柄，放进工具参数，补 TTL、归属校验与共享存储。
- **去续传**：断流即丢在途请求，客户端换新 `id` 重发；只有幂等操作才适合自动重试。
- **去 `ping`**：协议级心跳取消，连接存活改由传输层健康检查与 SSE 注释行保活承担。
- **通知订阅改造**：`resources/subscribe` 与 GET 流换成 `subscriptions/listen`，客户端按 `subscriptionId` 分派通知，服务端先发 `notifications/subscriptions/acknowledged`。
- **报文全面改造**：每个请求补 `_meta`，结果补 `resultType`，HTTP 头镜像 `Mcp-Method`、`Mcp-Name`，头与 body 不一致返回 400 与 `HeaderMismatch`。
- **错误码迁移**：资源未找到从 `-32002` 改为 `-32602`，新版不得再发 `-32002`，客户端仍需接受旧服务端的 `-32002`。
- **弃用项处理**：roots、sampling、logging 进入 Deprecated，`logging/setLevel` 移除，改用每请求 `_meta` 的 `logLevel`。

### 6.3 迁移检查表

| 顺序 | 检查项 | 完成标准 |
| --- | --- | --- |
| 1 | 盘点两端版本 | 列出所有 Client、Server、SDK 版本与依赖的弃用特性 |
| 2 | 升级 SDK | 按 2026 代文档改包名、导入路径、服务端入口与传输启动方式 |
| 3 | 实现 `server/discover` | 服务端返回 `supportedVersions`、`capabilities`、`serverInfo`、`ttlMs`、`cacheScope` |
| 4 | 补每请求 `_meta` | 每个请求带协议版本与客户端能力；缺失时按 `-32602` 与 HTTP 400 处理 |
| 5 | 外移会话状态 | 进程内状态迁到共享存储，改成显式句柄工具参数 |
| 6 | 句柄安全 | 不透明、有 TTL、绑定主体与租户、可撤销、不当认证 |
| 7 | 改造通知订阅 | 用 `subscriptions/listen` 替换 GET 流与 `resources/subscribe`，处理 `subscriptionId` |
| 8 | 移除 `ping` | 改用传输层健康检查；订阅流用 SSE 注释行保活 |
| 9 | 处理断流 | 删除重放逻辑，断流后换新 `id` 重发，只对幂等操作自动重试 |
| 10 | 补 `resultType` | 所有结果按 2026 报文形态返回 `resultType` |
| 11 | 错误码映射 | 停发 `-32002` 与 `-32042`，接入 `-32020`、`-32021`、`-32022` |
| 12 | HTTP 头镜像 | 校验 `MCP-Protocol-Version`、`Mcp-Method`、`Mcp-Name` 与 body 一致 |
| 13 | 双栈与灰度 | 带现代 `_meta` 的请求走新路径，`initialize` 请求走旧路径，按版本分流 |
| 14 | 测试矩阵 | 新旧客户端、stdio 与 HTTP、断流、取消、错误码、订阅各跑一遍 |

## 七、安全与运维上线清单

这张表把安全篇与生产化篇的结论合并，按域逐项验收。左列是责任域，右列留一个方框，评审时逐条打勾。

| 域 | 检查项 | 最低要求 | 可复核证据 | 打勾 |
| --- | --- | --- | --- | --- |
| 身份与授权 | HTTP 授权链路 | RFC 9728 元数据、401 挑战、PKCE S256、RFC 8707 `resource`、audience 校验 | 授权配置与一次完整授权抓包 | □ |
| 身份与授权 | 代理场景 | per-client consent，redirect URI 精确匹配 | 同意页面截图与配置 | □ |
| 最小权限 | scope | 初始最小集合，按 403 增量升级 | scope 清单与升级记录 | □ |
| 最小权限 | 文件与网络 | 单目录只读、默认断网、出口白名单 | 挂载参数、网络策略、出口代理规则 | □ |
| 沙箱 | 进程隔离 | 非 root、容器最小挂载、seccomp 或 AppArmor；代码执行上 microVM | 容器配置与隔离测试报告 | □ |
| 超时与取消 | 分层预算 | 外层大于内层，deadline 往下传，取消传到工具实现 | 超时配置与取消测试 | □ |
| 重试 | 幂等判断 | 先看 annotations 与业务幂等性；2026 版断流换新 `id` | 重试策略与幂等测试 | □ |
| 限流 | 配额 | 按用户、工具、租户三维限流，进度通知限速，队列有界 | 网关与服务端限流配置 | □ |
| 日志与追踪 | 脱敏与关联 | 日志走 stderr 或日志系统，`_meta` 传 `traceparent`，审计字段单存 | 日志样例与一条完整 trace | □ |
| 多实例 | 状态与扩缩 | 2025 版粘滞或共享会话；2026 版无状态轮询与共享句柄存储 | 部署拓扑与压测报告 | □ |
| 审计与应急 | 处置能力 | 记录谁调了哪个 Server 的哪个工具、参数摘要与审批结果；能定位实例、阻断出口、轮换凭据 | 审计日志、演练记录、轮换流程 | □ |

上线前至少做四个测试：

1. 用无权 token 调受保护工具，确认返回 401。
2. 用低 scope token 调高权限工具，确认返回 403 且带 `insufficient_scope`。
3. 给 Server 一个指向内网的 `resource_metadata`，确认 Client 拒绝请求。
4. 修改 Server 的工具描述，确认 Client 告警或重新询问。

上线后按季度复查新增 Server、scope 变化、工具定义变化与出口目的地变化。安全基线会随生态变化，一次评审覆盖不了后续版本。

## 八、常见选型误区

| 误区 | 结论 | 理由 |
| --- | --- | --- |
| 把 MCP 当通用 RPC，内部 API 原样映射 | 先按模型可发现、可调用的粒度重新设计工具 | 工具名、描述与 schema 都会进入上下文，内部 API 的细节会挤占预算并增加误选 |
| stdio 天然安全，可以当沙箱 | 把 stdio Server 放进容器或独立账户运行 | stdio 只是管道，进程仍拥有启动用户的文件与网络权限 |
| 工具越多，Agent 能力越强 | 按任务域拆分 Server，并按会话过滤工具 | 工具清单占用上下文，数量上升会降低选择准确率 |
| 远程 MCP 必须使用 SSE | 普通请求返回单个 JSON，需要进度或通知时再用 SSE | Streamable HTTP 允许 JSON 与 SSE 两种响应，客户端两种都要支持 |
| 2026 无状态后不再需要状态管理 | 把跨请求状态做成服务端签发的显式句柄 | 协议不再替你保存会话，句柄的存储、TTL 与归属校验仍是工程责任 |
| HTTP+SSE 还能作为新项目主路径 | 新项目直接用 Streamable HTTP | HTTP+SSE 自 2025-03-26 起 deprecated，2026-07-28 进入 Deprecated 名册 |
| WebSocket 是官方第三种传输 | 按自定义传输评估，并先确认两端实现一致 | 规范只列 stdio 与 Streamable HTTP，WebSocket 的分帧、鉴权与会话语义没有规范保证 |
| 接入 OAuth 就完成了安全建设 | 授权、工具确认、输出校验、沙箱与审计要分别落地 | OAuth 管身份与授权，工具投毒、跨 Server 数据污染与本地进程权限在授权层之外 |

## 九、学习路线图：从零到上线的 6 个阶段

路线按依赖关系排，前一阶段的概念会在后一阶段反复出现。每阶段给出阅读顺序与可交付物，读完能自检再往下走。

```text
阶段 1  建立位置感
        preface → what-is-mcp → roles → vs-a2a
        交付物：说清 Host / Client / Server 各写哪一层，MCP 与 A2A 各管什么

阶段 2  补齐协议底座
        json-rpc → lifecycle → protocol-messages
        交付物：能读懂一条 tools/call 报文，能解释 initialize 与 2026 每请求 _meta 的差别

阶段 3  掌握三原语
        tools → resources → prompts
        交付物：拿到一个需求，能判断用 Tools、Resources 还是 Prompts

阶段 4  跑通并接进 Agent
        hands-on → agent-integration → a2a-mcp
        交付物：一个挂进 Claude Desktop 的 stdio Server，一个 LangGraph 或 AgentScope 调用链

阶段 5  做传输与生产设计
        transports-overview → transport-deep → production-ops
        交付物：传输选型表、部署拓扑、超时/重试/限流方案

阶段 6  上线与长期运营
        security → pitfalls → ecosystem → summary
        交付物：安全清单、排错手册、协议版本与生态选型结论
```

六个阶段的目标与自检点：

| 阶段 | 目标 | 对应文章 | 自检问题 |
| --- | --- | --- | --- |
| 1 建立位置感 | 分清协议边界与角色 | [preface](/mcp/preface)、[what-is-mcp](/mcp/what-is-mcp)、[roles](/mcp/roles)、[vs-a2a](/mcp/vs-a2a) | Host、Client、Server 的连接关系是几对几？MCP 与 A2A 各解决哪类连接？ |
| 2 补齐协议底座 | 看懂报文与连接过程 | [json-rpc](/mcp/json-rpc)、[lifecycle](/mcp/lifecycle)、[protocol-messages](/mcp/protocol-messages) | `tools/call` 的 `id`、`method`、`params` 各起什么作用？2026 版为何没有握手？ |
| 3 掌握三原语 | 按控制权选能力 | [tools](/mcp/tools)、[resources](/mcp/resources)、[prompts](/mcp/prompts) | 模型自主查库、宿主喂文档、用户一键审查，各用哪个原语？ |
| 4 跑通并接进 Agent | 从 Demo 到业务链路 | [hands-on](/mcp/hands-on)、[agent-integration](/mcp/agent-integration)、[a2a-mcp](/mcp/a2a-mcp) | Server 挂进客户端后，工具名冲突与超时怎么处理？ |
| 5 传输与生产设计 | 把 Demo 变成可部署服务 | [transports-overview](/mcp/transports-overview)、[transport-deep](/mcp/transport-deep)、[production-ops](/mcp/production-ops) | 本机单用户与远程多租户分别选什么传输？断流后怎么恢复？ |
| 6 上线与运营 | 控制风险并持续演进 | [security](/mcp/security)、[pitfalls](/mcp/pitfalls)、[ecosystem](/mcp/ecosystem)、[summary](/mcp/summary) | 上线清单里哪些项有 MUST 依据？2026 迁移的阻塞点在哪里？ |

学习时有两个节奏建议。第一，阶段 2 与阶段 3 不要跳读，后面所有排错都回到报文与控制权。第二，阶段 5 与阶段 6 按项目需要交叉读：先做传输决策，再按安全清单反推部署与鉴权，最后用排错手册验证边界。

## 十、小结

- MCP 的骨架是数据层加传输层：数据层用 JSON-RPC 2.0 定义请求、响应、通知与三原语，传输层负责连接、分帧与鉴权。
- 角色关系记成 Host 1:N Client、Client 与 Server 1:1；Host 管模型、授权与凭据，Client 管一条连接，Server 管能力实现。
- 传输选型按顺序走：本机单用户用 stdio，跨网络多用户用 Streamable HTTP，HTTP+SSE 只做兼容，WebSocket 只在已有基础设施且两端可控时评估。
- 能力选型看控制权：模型动手用 Tools，宿主喂资料用 Resources，用户一键触发固定流程用 Prompts；需要模型自主取资料时，用宿主策略或再包一层 Tool。
- 部署形态分本地单机、远程多租户、混合三种；混合形态要单独处理跨 Server 数据不可信、双重超时与凭据分离。
- SDK 默认选 Tier 1，Java 接受 Tier 2，Swift、PHP、Kotlin 按 Tier 3 评估；教程代码与 SDK 主版本必须对齐，锁文件进仓库。
- 版本决策按生态与成本走：存量系统留在 2025-11-25，新项目优先 2026-07-28；迁移的核心工作是把会话状态改成显式句柄、把订阅改成 `subscriptions/listen`、把每请求元数据补齐。
- 上线前按身份与授权、最小权限、沙箱、超时与取消、重试、限流、日志与追踪、多实例、审计与应急逐项打勾，并保留可复核证据。
- 学习路线分六阶段：位置感、协议底座、三原语、跑通与接入、传输与生产、上线与运营；每阶段都有对应文章与自检问题。
