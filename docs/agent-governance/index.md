---
description: Agent Governance 专栏：从 MCP 与 A2A 的能力边界出发，讲清 Agent 身份权限、工具调用网关、运行时护栏、全链路审计、跨 Agent 信任与记忆治理，并给出 LangGraph 加 MCP 的落地路线。
---

# Agent Governance：从能跑到敢用的智能体治理

> 2026 年，MCP 2026-07-28 把远程 Server 变成普通 HTTP 工作负载，A2A v1.0.0 用签名 Agent Card 把跨组织协作往前推了一步。能力边界打开之后，权限、审计、责任边界的问题一起浮到生产环境。
>
> 本栏目以 MCP 2025-11-25 与 2026-07-28 两代规范、A2A v1.0.0、NIST NCCoE 的 Agent 身份设计原则、OWASP Agentic Top 10 2026 为主要依据，讲一套能落地的治理方法。

<ArticleMindMap page="index" label="栏目思维导图" />

## 一句话定位

> Agent Governance 是围绕自主决策、工具调用与跨 Agent 协作建立的控制体系：让每一次行动都有身份、有权限、有护栏、有证据。

它覆盖的对象比一条聊天消息大得多。一个 Agent 可能自己拆解任务、连接多个 MCP Server、调用写接口、把子任务委派给外部 Agent，并在几十分钟后继续执行。治理要回答的问题随之变成：

- 这个动作是谁发起的，代表谁；
- 它为什么有权做这件事；
- 中途被诱导改目标时，谁能拦住；
- 出了事，能不能还原完整决策链；
- 跨组织协作时，责任落在哪一段。

## 三层控制对象

| 层面 | 控制对象 | 典型问题 | 主要手段 |
| --- | --- | --- | --- |
| LLM 安全 | 模型输入与输出 | 有害内容、提示注入、隐私泄露 | 内容过滤、输入输出护栏、红队评测 |
| 应用风控 | 业务规则与用户权限 | 越权下单、超额转账、违规操作 | 业务规则引擎、用户鉴权、人工审核 |
| Agent 治理 | 决策过程、工具权限、协作边界、全链路追溯 | Agent 自主越权、工具链被利用、跨系统风险传递 | 身份与权限、工具网关、运行时护栏、审计、信任域 |

三者会互相引用，控制点却各自独立。内容过滤做得再好，也拦不住一个拥有数据库写权限的 Agent 执行 `DELETE`。业务风控再细，也覆盖不到 Agent 自己规划出的新调用路径。

## 栏目内容

| 文章 | 主题 | 什么时候读 |
| --- | --- | --- |
| [开篇：为什么现在必须谈 Agent Governance](/agent-governance/why-now) | 能力开放后的风险、生产困境、本文定位 | 第一次系统了解这个方向 |
| [一、从 AI 治理到 Agent 治理](/agent-governance/from-llm-to-agent) | 三大风险特性、三类治理的边界 | 要向上解释为什么要单独立项 |
| [二、六大治理维度](/agent-governance/framework) | 身份、工具、运行时、审计、协作、记忆 | 要搭治理框架 |
| [2.1 身份与权限体系](/agent-governance/identity-permissions) | 工具级、参数级、数据级权限，Agent RBAC 与委托衰减 | 要设计权限模型 |
| [2.2 MCP 工具调用网关](/agent-governance/mcp-gateway) | 调用前、调用中、调用后的治理中间件 | 要接 MCP 生态 |
| [2.3 运行时护栏](/agent-governance/runtime-guardrails) | 输入、规划、动作、输出四类护栏与熔断 | 要控制执行过程 |
| [2.4 全链路审计](/agent-governance/audit-traceability) | 审计字段、OpenTelemetry、防篡改证据链 | 要满足追溯与合规 |
| [2.5 A2A 跨 Agent 治理](/agent-governance/a2a-trust) | 信任域、签名卡片、任务委派与责任边界 | 要做多 Agent 协作 |
| [2.6 数据与记忆治理](/agent-governance/data-memory) | 记忆作用域、写入与检索策略、保留删除、记忆投毒防护 | 要治理数据与记忆边界 |
| [3.1 四层参考架构](/agent-governance/reference-architecture) | 接入、治理、运行、观测四层怎么落 | 要画目标架构 |
| [3.2 开源生态选型](/agent-governance/opensource-stack) | LangGraph、LangChain、Trustcall、ContextForge、Langfuse、mem0 | 要选组件 |
| [3.3 企业级方案对比](/agent-governance/enterprise-platforms) | Microsoft Foundry、AWS AgentCore、Google Agent Platform | 要做平台选型 |
| [3.4 实战：四步加治理层](/agent-governance/hands-on-governance-layer) | 给 LangGraph 加 MCP 的系统补审计、权限、人工介入、统一策略 | 要动手改造 |
| [四、分场景治理实践](/agent-governance/scenarios) | 辅助、客服、操作执行、多 Agent 四类场景 | 要按风险分级 |
| [五、七个反模式](/agent-governance/antipatterns) | 治理过度、缺位、权责模糊等高频坑 | 上线前自查 |
| [六、标准与未来趋势](/agent-governance/standards-trends) | MCP 与 A2A 演进、监管、形式化验证、组织 | 要看长期方向 |
| [结尾：最小落地路线图](/agent-governance/roadmap) | 从审计到统一治理平台的四步走 | 要排实施计划 |

## 推荐学习路线

```text
第 1 步  开篇 + 从 AI 治理到 Agent 治理
         └─ 建立问题意识：风险来自自主行动，生成内容只是其中一面

第 2 步  框架与六大维度
         ├─ 六大治理维度（总览）→ 先有框架，再选组件
         ├─ 2.1 身份与权限      → 谁能做什么
         ├─ 2.2 MCP 工具网关    → 工具调用怎么被管住
         ├─ 2.3 运行时护栏      → 执行中怎么叫停
         ├─ 2.4 全链路审计      → 事后怎么还原
         ├─ 2.5 A2A 跨 Agent 治理 → 协作边界怎么定
         └─ 2.6 数据与记忆治理  → 记住什么、留多久、怎么删

第 3 步  架构与选型
         ├─ 3.1 四层参考架构
         ├─ 3.2 开源选型
         ├─ 3.3 企业方案对比
         └─ 3.4 四步实战

第 4 步  场景与复盘
         ├─ 四、分场景实践
         ├─ 五、七个反模式
         └─ 六、标准与趋势 / 最小路线图
```

## 读者自检

进入 2.1 之前，下面五问应当都能答上来：

1. 一个 Agent 调用 `tools/call` 时，身份在协议的哪一层被验证？MCP 的 OAuth 流程里，`resource` 参数解决什么问题？
2. 工具注解 `readOnlyHint` 为什么不能直接当作安全保证？客户端应当怎样对待来自非可信 Server 的注解？
3. A2A 的 `TASK_STATE_AUTH_REQUIRED` 表示什么？一次授权结果能不能自动沿用到后续消息？
4. 一条可复盘的审计记录，至少要能回答哪五个问题？
5. 长期记忆的作用域应当从哪里解析？删除一条记忆时要覆盖哪些派生数据？

答不上来的，先回到[六大治理维度](/agent-governance/framework)与对应的核心能力篇。

## 版本与时效

本栏目写作时间基准为 **2026 年 11 月**，涉及协议与平台时按下面的版本处理：

| 对象 | 本栏目采用 | 说明 |
| --- | --- | --- |
| MCP | 2025-11-25 主线，2026-07-28 对照 | 2026 版无状态化，移除 initialize 与会话 |
| A2A | v1.0.0 | 2026-03-12 发布，签名 Agent Card、PascalCase 方法名 |
| 云平台 | 截至 2026-11 的公开文档 | 预览功能会变化，落地前核对所在区域与租户 |
| 标准 | NIST AI RMF 1.0、NIST AI 600-1、ISO/IEC 42001:2023 | 监管时间线以欧盟官方页面为准 |

::: warning 关于产品能力
云厂商的治理能力更新很快，同一功能在不同 Agent 类型、不同区域、不同计费档位下的覆盖范围可能不同。本栏目描述的是截至写作时的公开能力，落地前请以官方文档和实际租户验证为准。
:::

## 资料入口

- MCP 规范：[2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25) ·
  [2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28)
- MCP 安全最佳实践：
  [Security Best Practices](https://modelcontextprotocol.io/docs/2025-11-25/tutorials/security/security_best_practices)
- MCP 路线图：[Agent Identity and Enterprise-Ready Security](https://modelcontextprotocol.io/development/roadmap)
- A2A 规范：[a2a-protocol.org/latest/specification](https://a2a-protocol.org/latest/specification/)
- A2A v1.0 变更：[What's New in v1.0](https://a2a-protocol.org/latest/whats-new-v1/)
- NIST Agent 身份设计原则：
  [Design Tenets for Agent Identity Management Systems](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems)
- OWASP Agentic Top 10 2026：
  [OWASP Top 10 for Agentic Applications](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/)
- NIST AI RMF：[AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework)
- ISO/IEC 42001：[AI management systems](https://www.iso.org/standard/42001)
