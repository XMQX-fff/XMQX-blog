# 1.3 MCP 与 A2A：区别与配合

MCP 与 A2A 经常同时出现在多智能体架构图里。一句话划界：MCP 管 agent-to-tool，A2A 管 agent-to-agent。A2A 官网把两者定性为互补，真实系统里也常在同一个 Agent 身上同时使用。本文先拆开两者的连接对象与调用模型，再给出三种配合方式和选型清单。

## 一、一句话边界

### 1.1 官方定性

A2A 官网首页的原话是：

> "The Model Context Protocol (MCP) and the A2A Protocol are not competitors —
> they are highly complementary. They solve two different problems and are
> designed to work together."

这句英文里的 `not competitors` 常被引用。中文表述可以落在「互补」上：两者解决不同问题，设计上可以一起用。A2A 官网紧接着解释：MCP 负责 agent-to-tool，A2A 负责 agent-to-agent。

### 1.2 agent-to-tool 与 agent-to-agent

| 问题 | 协议 | 典型动作 |
| --- | --- | --- |
| 这个 Agent 怎么查数据库、读文件、调 API？ | MCP | `tools/list`、`tools/call` |
| 这个 Agent 怎么把任务交给另一个 Agent？ | A2A | `SendMessage`、`GetTask` |
| 这个 Agent 怎么发现另一个 Agent 会什么？ | A2A | 读 Agent Card |
| 这个 Agent 怎么发现某个 Server 有什么工具？ | MCP | 能力协商后列工具 |

两边的动词不同：MCP 侧是「调用」，A2A 侧是「委托」。调用通常在一次请求内结束；委托会生成一个有状态的任务，可能持续多轮、等待输入、等待授权，最后交付产物。MCP 侧三个角色如何分工，见[核心角色](/mcp/roles)。

## 二、为什么需要两套协议

### 2.1 工具与 Agent 的差异

A2A 官方对照页把两者分成两类对象：

| 维度 | 工具与资源（MCP 域） | Agent（A2A 域） |
| --- | --- | --- |
| 特征 | 输入输出结构化、职责明确、通常按单次调用建模 | 自主推理、规划、使用多个工具、长会话有状态 |
| 目的 | 获取信息、执行离散动作 | 协作解决更大、更复杂的目标 |
| 例子 | 计算器、数据库查询 API、天气服务 | 客服 Agent、报销 Agent、供应商 Agent |

工具也可以有内部状态，例如数据库连接池，但协议层通常按一次请求一次结果来建模。Agent 的行为需要多轮对话，可能中断、可能失败、可能拒绝，协议层必须提供任务与状态。

### 2.2 两套协议各自优化什么

| 协议 | 优化目标 | 关键机制 |
| --- | --- | --- |
| MCP | 让 Agent 接工具像插 USB-C | 统一工具描述、调用、传输、鉴权、能力协商 |
| A2A | 让独立 Agent 跨边界协作 | Agent Card、Task 状态机、Message、Artifact、流式与推送 |

MCP 的优化点在「接入」：一次实现，多处复用。A2A 的优化点在「协作」：发现、委托、跟踪、交付。

两者都把能力声明与调用分开：MCP 先 `tools/list` 再 `tools/call`，A2A 先读 Agent Card 再 `SendMessage`。

### 2.3 一套协议包打天下的代价

如果强行用 MCP 表达 Agent 协作，需要自己补 Agent 身份、能力协商、任务委托、多轮对话与跨组织鉴权。MCP 的 tasks 扩展只覆盖长时工具调用，没有定义 Agent 之间的任务语义。

如果强行用 A2A 调无状态工具，要背上 Task 生命周期、消息与产物模型，协议开销大于收益。

A2A 官网对此有明确表述：

> "Not a sub-agent or tool-call protocol. A2A does not specify how an agent
> talks to its own sub-agents or how it invokes tools — use your framework's
> native primitives, or MCP, for those."

两套协议的分工来自对象差异，也来自工程取舍。

## 三、维度对比

### 3.1 总表

| 维度 | MCP | A2A |
| --- | --- | --- |
| 连接对象 | Agent 与工具、数据、提示词 | Agent 与 Agent |
| 方向 | 纵向：把单个 Agent 做深 | 横向：把 Agent 连成网 |
| 发现机制 | 2025-11-25：`initialize` 能力协商，然后 `tools/list`、`resources/list`、`prompts/list`；2026-07-28：`server/discover` | Agent Card，通常放在 `/.well-known/agent-card.json` |
| 调用模型 | `tools/call` 执行工具 | `SendMessage` 委托任务，`GetTask` 跟踪 |
| 长任务 | 请求/响应加 tasks 扩展（2025-11-25 实验性） | 内建 Task 状态机，支持流式与推送 |
| 传输 | stdio、Streamable HTTP | JSON-RPC 2.0 over HTTP、gRPC、HTTP+JSON |
| 鉴权 | HTTP 传输按 OAuth 2.1（可选）；stdio 常从环境变量取凭据 | Agent Card 的 `securitySchemes` 声明方案 |
| 状态 | 2025-11-25 有状态会话；2026-07-28 无状态 | Task 有生命周期与状态 |
| 跨组织 | 常见于应用内或应用与远端工具服务之间 | 面向跨团队、跨组织、跨框架 |
| 典型产物 | 工具结果，含 `content` 与 `structuredContent` | Task、Message、Artifact |

表中 MCP 的「跨组织」一行描述常见部署形态，协议本身没有这条限制。远程 MCP Server 也可以跨组织使用。

A2A 的鉴权方案由 Agent Card 声明，支持 API Key、HTTP Auth、OAuth 2.0、OpenID Connect 与双向 TLS；具体授权流程由部署方实现。

### 3.2 发现机制：能力协商与 Agent Card

MCP 的发现分两步：连接时 `initialize` 交换协议版本与能力；连接后 Client 用 `tools/list`、`resources/list`、`prompts/list` 拉取具体能力。2026-07-28 版把第一步改成 `server/discover`，且每个请求在 `_meta` 里带版本与能力。

A2A 的发现以 Agent Card 为入口。Client 读取卡片，拿到名称、描述、skills、supportedInterfaces、capabilities、securitySchemes，再决定用哪个绑定、带什么凭据、发什么消息。

一份简化的 Agent Card 长这样：

```json
{
  "name": "supplier-price-agent",
  "description": "查询供应商零件报价与库存",
  "supportedInterfaces": [
    {
      "url": "https://supplier.example.com/a2a",
      "protocolBinding": "JSONRPC",
      "protocolVersion": "1.0"
    }
  ],
  "version": "1.0.0",
  "capabilities": {
    "streaming": true,
    "pushNotifications": false
  },
  "defaultInputModes": ["text/plain", "application/json"],
  "defaultOutputModes": ["application/json"],
  "skills": [
    {
      "id": "quote",
      "name": "零件报价查询",
      "description": "按零件号与数量查询报价和库存",
      "tags": ["supplier", "quote", "inventory"]
    }
  ]
}
```

这张卡片回答四个问题：我是谁、我会什么、怎么连我、需要什么凭据。示例里给出了前三个，凭据对应 `securitySchemes`，这里省略。

| 发现问题 | MCP | A2A |
| --- | --- | --- |
| 对方支持哪些协议版本？ | `initialize` 的 `protocolVersion`，或 `server/discover` 的 `supportedVersions` | Agent Card 的 `supportedInterfaces[].protocolVersion` |
| 对方有哪些能力？ | `capabilities` 加 `tools/list`、`resources/list`、`prompts/list` | Agent Card 的 `skills` 与 `capabilities` |
| 怎么调用？ | JSON-RPC 方法名加参数 schema | `supportedInterfaces` 里的绑定与 URL |
| 需要什么凭据？ | HTTP 传输的 OAuth 2.1 流程（可选） | `securitySchemes` 与 `securityRequirements` |

MCP 的工具列表可以动态变化，通过 `notifications/tools/list_changed` 通知。A2A 的 Agent Card 是静态元数据，任务状态放在 Task 里。

A2A v1.0 的 Agent Card 可以带签名，用于校验来源；签名验证属于部署侧的信任决策。

### 3.3 调用模型与长任务

MCP 的基本模型是一次请求一次响应：Client 发 `tools/call`，Server 返回 `content` 与 `isError`。耗时任务在 2025-11-25 有实验性的 tasks 能力；2026-07-28 把 tasks 移到官方扩展 `io.modelcontextprotocol/tasks`，用 `tasks/get` 轮询、`tasks/update` 回传输入。

A2A 的基本模型是任务委托：Client 发 `SendMessage`，Server 返回 Task，简单交互也可以直接返回 Message；返回 Task 时走状态机，Client 可以用 `GetTask` 轮询、`SendStreamingMessage` 或 `SubscribeToTask` 流式跟踪，也可以注册推送通知。

| 长任务机制 | MCP | A2A |
| --- | --- | --- |
| 任务对象 | tasks 扩展中的 task | 内建 Task |
| 进度 | `notifications/progress` | Task status、流式事件、推送 |
| 中断与补充输入 | elicitation，或 2026-07-28 的 `tasks/update` | `TASK_STATE_INPUT_REQUIRED`、`TASK_STATE_AUTH_REQUIRED` |
| 取消 | `notifications/cancelled` | `CancelTask` |
| 结果 | 工具结果或 task 结果 | Artifact |

版本差异需要注意：MCP 的 tasks 在 2025-11-25 是实验性能力，不能把它当成所有 Server 都支持；A2A 的 Task 是协议核心模型。

A2A 的任务状态包括 `TASK_STATE_SUBMITTED`、`TASK_STATE_WORKING`、`TASK_STATE_INPUT_REQUIRED`、`TASK_STATE_AUTH_REQUIRED`、`TASK_STATE_COMPLETED`、`TASK_STATE_FAILED`、`TASK_STATE_CANCELED`、`TASK_STATE_REJECTED`。其中 `INPUT_REQUIRED` 与 `AUTH_REQUIRED` 两个中断态可以恢复，其余四个是终态。

把状态画出来更直观：

```mermaid
stateDiagram-v2
    [*] --> TASK_STATE_SUBMITTED
    TASK_STATE_SUBMITTED --> TASK_STATE_WORKING
    TASK_STATE_SUBMITTED --> TASK_STATE_REJECTED: 判定无法执行
    TASK_STATE_SUBMITTED --> TASK_STATE_CANCELED
    TASK_STATE_WORKING --> TASK_STATE_INPUT_REQUIRED: 需要补充信息
    TASK_STATE_WORKING --> TASK_STATE_AUTH_REQUIRED: 需要授权
    TASK_STATE_WORKING --> TASK_STATE_COMPLETED
    TASK_STATE_WORKING --> TASK_STATE_FAILED
    TASK_STATE_WORKING --> TASK_STATE_CANCELED
    TASK_STATE_INPUT_REQUIRED --> TASK_STATE_WORKING: 客户端补充
    TASK_STATE_INPUT_REQUIRED --> TASK_STATE_CANCELED
    TASK_STATE_AUTH_REQUIRED --> TASK_STATE_WORKING: 凭据就位
    TASK_STATE_AUTH_REQUIRED --> TASK_STATE_CANCELED
    TASK_STATE_COMPLETED --> [*]
    TASK_STATE_FAILED --> [*]
    TASK_STATE_CANCELED --> [*]
    TASK_STATE_REJECTED --> [*]
```

这张图与 A2A 栏目[核心模型详解](/a2a/data-model)的状态机一致；`INPUT_REQUIRED` 与 `AUTH_REQUIRED` 可恢复，其余四个是终态。

### 3.4 传输与鉴权

| 维度 | MCP | A2A |
| --- | --- | --- |
| 传输 | stdio、Streamable HTTP；HTTP+SSE 已弃用；WebSocket 未进官方规范 | JSON-RPC 2.0 over HTTP、gRPC、HTTP+JSON/REST |
| 流式 | Streamable HTTP 可选 SSE | SSE 流式事件 |
| 鉴权 | HTTP 传输按 OAuth 2.1（可选）；stdio 从环境变量取凭据 | Agent Card 的 `securitySchemes`；支持 API Key、HTTP Auth、OAuth 2.0、OIDC、mTLS |
| 会话 | 2025-11-25 有 `Mcp-Session-Id`；2026-07-28 无状态 | Task 状态由服务端维护 |
| 跨语言 | 官方多语言 SDK | 官方多语言 SDK |

两者都不强制单一传输。MCP 的传输选择影响鉴权与会话；A2A 的绑定选择影响方法名与错误码映射，语义保持一致。

A2A 的三种绑定在 v1.0 里功能等价。MCP 的 stdio 与 Streamable HTTP 在能力语义上等价，鉴权方式不同。

## 四、三种配合模式

### 4.1 模式一：对内 MCP、对外 A2A

```mermaid
flowchart LR
    U["用户或上游 Agent"] -->|"A2A"| A["报销 Agent<br/>A2A Server"]
    A -->|"MCP"| T1["OCR Server"]
    A -->|"MCP"| T2["政策检索 Server"]
    A -->|"A2A"| B["财务审批 Agent<br/>A2A Server"]
    B -->|"MCP"| T3["ERP 查询 Server"]
```

这是最常见的组合：Agent 对外以 A2A Server 身份接受任务，对内通过 MCP Client 调工具；需要别的 Agent 协作时，再以 A2A Client 身份发任务。

A2A 官方给的修车厂例子是同一结构：Shop Manager 与客户用 A2A 对话，Mechanic 用 MCP 调诊断扫描仪、维修手册、举升机，需要零件时再用 A2A 找供应商 Agent。

这个模式的关键是边界：MCP 连接留在 Agent 内部，A2A 连接跨出 Agent 边界。A2A 栏目在[系统架构拆解](/a2a/architecture)里给了更完整的 Gateway 与编排层画法。

### 4.2 模式二：把 A2A Agent 的部分技能暴露为 MCP 资源

A2A 官方文档有一节「Representing A2A Agents as MCP Resources」。它描述的做法是：一个 A2A Server 把部分技能暴露成 MCP 兼容的资源，适合定义良好、可以按工具式无状态方式调用的技能；另一个 Agent 可以通过 MCP 风格的描述发现这些技能，描述可以从 Agent Card 派生。

官方同时提醒：A2A 的强项在灵活、有状态、协作式交互；这种暴露适合技能子集，不适合把整个 Agent 压扁成一次工具调用。

| 做法 | 说明 |
| --- | --- |
| 只读资源 | 把 Agent Card 的 skills 映射成 MCP resources，供其他 Agent 发现 |
| 工具描述 | 把技能映射成 MCP 工具描述，供其他 Agent 调用 |
| 保留 A2A 执行 | 发现走 MCP，真正的任务执行仍走 A2A 的 Task |

官方标题用的是 MCP Resources，正文又提到 MCP 风格的工具描述。官方没有规定具体字段映射，落地时按需要选择粒度：只做发现，还是把执行也桥接过去。

### 4.3 模式三：把远程 A2A Agent 包装成 MCP 工具

这是一种工程模式，A2A 规范没有定义，MCP 规范也不规定适配器内部怎么做。适用场景：主 Agent 只会通过 MCP 调工具，但需要复用某个 A2A Agent 的能力。

```mermaid
flowchart LR
    A["主 Agent"] -->|"tools/call"| W["MCP Server<br/>A2A 适配器"]
    W -->|"SendMessage"| R["远程 A2A Agent"]
    R -->|"Task 与 Artifact"| W
    W -->|"工具结果"| A
```

适配器要做的映射：

| MCP 侧 | A2A 侧 |
| --- | --- |
| 工具名 | Agent Card 的 skill id |
| `inputSchema` | skill 的输入描述 |
| `tools/call` | `SendMessage` |
| 工具结果 | Task 的 Artifact |
| `isError` | Task 的 `FAILED` 或 `REJECTED` |

还要处理长任务：MCP 的 `tools/call` 通常有超时，A2A 任务可能跑几分钟到几小时。适配器要么同步等待并设置足够长的超时，要么把 A2A task id 作为句柄返回，让主 Agent 轮询。后者需要主 Agent 配合，普通工具调用模型不认识这种句柄。

这条模式的代价是能力损失：Agent 的多轮对话、任务中断、人在回路被压成一次工具调用；跨组织鉴权与租户隔离也要在适配器里补齐。它适合边界清晰、任务较短、结果可序列化的技能。

### 4.4 三种模式怎么选

| 场景 | 推荐 | 理由 |
| --- | --- | --- |
| 外部伙伴 Agent 协作，需要多轮与任务跟踪 | 直接用 A2A | 保留 Agent Card、Task 状态机与人在回路 |
| 同一 Agent 对内调工具、对外接受任务 | 模式一 | 两套协议各管一段，边界清晰 |
| 已有 A2A Agent 的简单技能要被工具型 Agent 发现 | 模式二 | 复用 Agent Card，按 MCP 资源或描述暴露 |
| 主 Agent 只支持 MCP，必须接 A2A Agent | 模式三 | 适配器桥接，接受能力损失 |
| 内部多 Agent 编排，全部同构 | 编排框架为主，跨边界时用 A2A | 框架管流程，A2A 管跨进程与跨团队通信 |

如果两边都在同一个进程里，直接函数调用通常更简单。协议的价值集中在跨边界。

## 五、治理时间线

| 时间 | 事件 |
| --- | --- |
| 2024-11 | Anthropic 开源 MCP；首个规范版本 2024-11-05，公告日期 2024-11-25 |
| 2025-04 | Google 发布 A2A 规范初版 |
| 2025 | A2A 交由 Linux Foundation 托管 |
| 2025-12-09 | Linux Foundation 宣布成立 AAIF，MCP 捐入 |
| 2026-03 | A2A v1.0 稳定版发布 |
| 2026-08-27 | A2A 加入 AAIF |

治理上，两者从不同公司的开源项目走到同一个基金会框架。从 AAIF 的项目定位看，MCP 负责 agent-to-tool connectivity，A2A 负责 agent-to-agent interoperability，AGENTS.md 给编码 Agent 提供项目指令，goose 提供 Agent 运行时，agentgateway 负责流量治理。

对选型的含义：两套协议的长期维护不再依赖单一厂商的产品节奏；跨协议组合的治理风险下降。

## 六、何时用哪个：决策清单

### 6.1 先问三个问题

1. 对方是一个工具，还是一个会自主决策的 Agent？
2. 调用是否需要跨团队、跨组织、跨框架？
3. 任务是否需要多轮、长时、可中断、可恢复？

| 问题 | 答案 | 倾向 |
| --- | --- | --- |
| 对方是工具、API 或数据源 | 是 | MCP |
| 对方是 Agent | 是 | A2A |
| 需要跨组织 | 是 | A2A |
| 任务长、可中断 | 是 | A2A 的 Task 状态机 |
| 只需一次函数调用 | 是 | function calling 或直接 API |

### 6.2 决策表

| 你的场景 | 选择 | 说明 |
| --- | --- | --- |
| 给单个 Agent 接数据库、文件、SaaS | MCP | Server 写一次，多个 Host 复用 |
| 接另一个团队或公司的 Agent | A2A | Agent Card 发现，Task 跟踪 |
| 同一产品内多个 Agent 协作 | 编排框架为主，跨边界用 A2A | 同进程直接用框架原语 |
| 已有 A2A Agent 的简单技能给工具型 Agent 用 | 模式二或模式三 | 简单技能映射，复杂任务保留 A2A |
| 只需要模型调用一个本地函数 | Function calling | 不需要协议层 |
| 需要跨厂商 Agent 发现与互操作 | A2A | Agent Card 与标准绑定 |

### 6.3 反模式

| 反模式 | 问题 | 替代 |
| --- | --- | --- |
| 用 MCP 模拟 Agent 任务状态机 | 缺任务、多轮、中断语义，补丁越写越多 | 用 A2A 或编排框架 |
| 用 A2A 调无状态工具 | Task 生命周期与消息模型开销大 | 用 MCP |
| 把长任务 Agent 硬包成同步 MCP 工具 | 超时、重试、结果丢失 | 返回任务句柄，或保留 A2A |
| 两套协议都上但没有边界 | 重复实现、鉴权混乱 | 明确「对内 MCP、对外 A2A」 |

最后一条最常见：协议本身不解决架构问题，边界要先画清楚。

## 七、小结

- MCP 管 agent-to-tool，A2A 管 agent-to-agent；A2A 官网称两者 highly complementary；
- MCP 优化接入：统一工具描述、调用、传输与鉴权；A2A 优化协作：Agent Card、Task、Message、Artifact；
- 维度差异集中在连接对象、发现机制、调用模型、长任务、传输与鉴权；
- 三种配合模式：对内 MCP 对外 A2A、把 A2A 技能暴露为 MCP 资源、把远程 A2A Agent 包装成 MCP 工具；
- 治理上，MCP 于 2025-12-09 随 AAIF 成立捐入，A2A 于 2026-08-27 加入 AAIF；
- 选型先问对方是工具还是 Agent、是否跨边界、任务是否长时多轮；跨边界用 A2A，接工具用 MCP，同进程优先框架原语。
