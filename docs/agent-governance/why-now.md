---
description: Agent Governance 开篇：MCP 与 A2A 打开能力边界后，为什么 Demo 里完美的 Agent 一到生产就不敢放开权限，以及技术负责人、Agent 开发者、安全合规团队各自该关注什么。
---

# 开篇：为什么现在必须谈 Agent Governance

<ArticleMindMap page="why-now" />

## 一、能力边界被协议打开了

过去两年，Agent 的能力扩张有两条清晰的路径。

一条是纵向的。MCP 把模型与外部系统之间的连接标准化：Server 可以暴露 Tools、Resources、Prompts，Host 侧的模型能够发现工具并自主调用。规范对 Tools 的定性很直接：**model-controlled**，模型可以基于上下文理解自动发现并调用工具。工具背后可能是数据库、文件系统、云 API，也可能是一段 shell。

另一条是横向的。A2A 把 Agent 与 Agent 之间的协作标准化：一个 Agent 可以发布 Agent Card，声明技能、接口与认证方式；另一个 Agent 可以发现它、把任务委派过去、通过流式事件或推送通知跟踪进展。v1.0.0 还引入了基于 JWS 的 Agent Card 签名，让跨组织发现具备可验证的身份基础。

两条路径叠加，系统的形态就变了：

```text
用户 → Host Agent → MCP Server → 内部 API / 数据库 / 文件系统
                ↘ A2A → 外部 Agent → 它自己的工具与数据
```

一次用户请求，可能触发几十次工具调用、跨多个信任域、持续几十分钟。治理要面对的对象，从一条模型回复变成了一串自主行动。

## 二、一个常见的生产困境

设想一个已经跑通 Demo 的运维助手：

- 它能读监控、查日志、定位异常；
- 它能调用发布系统，执行回滚；
- 它能连数据库，做只读查询；
- 它还能把复杂的排查任务委派给一个外部诊断 Agent。

Demo 演示时，一切都很顺。到了生产，团队开始逐项收紧：

- 回滚接口不敢给，改成“生成工单，人工执行”；
- 数据库连接从生产库换成只读副本，仍然担心慢查询拖垮实例；
- 外部诊断 Agent 要接入，安全团队问：它拿什么身份？能看多少日志？出了问题谁负责？
- 审计团队问：昨天那次误回滚，模型当时看到了什么、为什么选了这个工具、谁批准了参数？

最后常见的结局是：Agent 被削成一个只会“查和说”的助手。自主决策的价值没有发挥出来，团队却已经为治理问题开了十几场会。

这个困境的根源，在于治理能力没有和 Agent 能力同步建设。Demo 阶段验证的是“能不能做”，生产阶段要回答的是“能不能放心让它做”。后者需要身份、权限、护栏、审计、协作边界一整套基础设施。

## 三、为什么是现在

三个变化让这件事从“以后再说”变成“现在就得排期”。

### 3.1 协议开始补治理原语

MCP 2026-07-28 做了无状态化改造：移除 `initialize` 握手、协议级会话、`ping`，把跨请求状态改成显式句柄，远程 Server 变成普通 HTTP 工作负载。会话劫持这一类风险的控制面随之变化，授权仍然要在每个请求上验证。

MCP 官方路线图把 **Agent Identity and Enterprise-Ready Security** 列为优先方向，明确提到现有授权流程假设“有一个带着浏览器的人在同意”，而越来越多的调用方是云上的 Agent、代表缺席用户行事的负载、以及权限应当比父级更窄的子 Agent。路线图列出的方向包括 DPoP、Workload Identity Federation、ID-JAG、RFC 8693 token exchange。

A2A v1.0.0 则把 Agent Card 签名、扩展治理、多租户 `tenant`、任务内授权状态写进规范。协议层能提供的“身份”和“授权请求”原语比早期版本完整得多。

### 3.2 企业平台把治理做成了产品能力

- Microsoft Foundry 用 Microsoft Entra Agent ID 与 blueprint 表示 Agent 身份，用 Azure Policy 和项目级 `toolControls` 管工具配置与运行时工具访问，并提供网络隔离、护栏与 tracing。
- Amazon Bedrock AgentCore 提供 Identity、Gateway、Policy、Runtime、Observability；Policy 用 Cedar 在 Gateway 边界拦截并评估 Agent 的工具请求。
- Google Cloud 的 Agent Platform 用 SPIFFE 身份的 Agent Identity、Agent Registry、Agent Gateway、IAM 策略与 Model Armor 组成治理面，默认拒绝未登记目标。

这些能力有覆盖范围与预览状态差异，却说明一个事实：治理不再是每家自研的补丁，已经开始成为平台的标准构件。

### 3.3 风险清单已经具体到可执行

OWASP 在 2025 年 12 月发布 **Top 10 for Agentic Applications 2026**，把 Agent 目标劫持、工具误用、身份与权限滥用、Agent 供应链、意外代码执行、记忆与上下文污染、Agent 间通信不安全、级联失败、人机信任利用、失控 Agent 列为十类风险。每类都给了场景与缓解措施。

NIST NCCoE 在 2026 年 10 月给出 Agent 身份管理的十条设计原则，包括独立身份、委托衰减、零常驻权限、短时动态授权、人在回路触发、签名 mandate、策略与推理分离、确定性访问决策、持续监控、不可篡改证据。

这份清单可以直接拿来做架构评审的检查表。

## 四、本文定位

这是一份写给三类读者的落地型指南：

| 读者 | 关心的问题 | 建议阅读顺序 |
| --- | --- | --- |
| 技术负责人 | 要不要立项、先补什么、怎么排优先级 | 开篇 → 框架 → 参考架构 → 路线图 |
| Agent 开发者 | 权限怎么设计、工具怎么接、护栏放哪 | 身份权限 → MCP 网关 → 运行时护栏 → 实战 |
| 安全合规团队 | 风险在哪、证据够不够、跨组织怎么信任 | 从 AI 治理到 Agent 治理 → 审计 → A2A → 标准 |

栏目里的技术细节尽量落到规范条款、官方文档与可运行的代码上。产品能力会变化，协议条款和设计原则更稳定，两者的边界会分开写。

## 五、先把三个词说清楚

- **Agent**：由模型驱动控制流，能够规划步骤、选择工具、根据结果调整行为的软件系统。固定流程的脚本不在此列。
- **治理（Governance）**：为 Agent 的行为建立规则、执行规则、留下证据、持续复核的一整套机制。它包含安全，也包含权限、审计、责任与生命周期管理。
- **护栏（Guardrail）**：运行时的检查与干预点，可以拦截输入、校验计划、限制动作、过滤输出。护栏是治理的一部分，无法单独承担治理职责。

下一站：[一、从 AI 治理到 Agent 治理](/agent-governance/from-llm-to-agent)，先把治理对象的边界划清。

## 参考资料

- MCP Tools 规范（model-controlled 与安全注意事项）：
  [specification/2025-11-25/server/tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
- MCP 2026-07-28 变更：
  [Key Changes](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- MCP 路线图：
  [Roadmap](https://modelcontextprotocol.io/development/roadmap)
- A2A v1.0.0：
  [Specification](https://a2a-protocol.org/latest/specification/) ·
  [Release](https://github.com/a2aproject/A2A/releases/tag/v1.0.0)
- Microsoft Foundry 治理：
  [Microsoft Foundry governance](https://learn.microsoft.com/en-us/azure/foundry/control-plane/overview)
- Amazon Bedrock AgentCore Policy：
  [Policy in AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy.html)
- Google Cloud 多 Agent 安全：
  [Multi-agent AI system security considerations](https://docs.cloud.google.com/architecture/multiagent-ai-system)
- OWASP Agentic Top 10 2026：
  [项目页面](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/)
- NIST Agent 身份设计原则：
  [Design Tenets](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems)
