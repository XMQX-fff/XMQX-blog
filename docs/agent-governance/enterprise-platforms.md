---
description: 企业级 Agent 治理方案对比：Microsoft Foundry 的 Entra Agent ID 与工具治理、AWS Bedrock AgentCore 的 Identity Gateway Policy 与 Guardrails、Google Agent Platform 的 SPIFFE 身份与 Agent Gateway，以及选型与可迁移性建议。
---

# 3.3 企业级方案对比：云厂商的 Agent 治理能力

<ArticleMindMap page="enterprise-platforms" />

## 1. 对比维度

云厂商的 Agent 平台都在补治理能力，但执行点、覆盖范围、成熟度差异很大。对比时看六个维度：

| 维度 | 要问的问题 |
| --- | --- |
| 身份 | Agent 是否有独立身份，能否绑定工作负载与环境 |
| 工具治理 | 工具调用在哪个边界被拦截，策略语言是什么 |
| 运行时护栏 | 输入输出、内容安全、工具参数在哪个环节检查 |
| 审计与观测 | trace 是否标准，日志能否导出到 SIEM |
| 多 Agent | 跨 Agent 调用的身份、授权、注册表是否支持 |
| 可迁移性 | 策略、审计、身份能否脱离平台使用 |

下面按厂商展开。信息以 2026 年 11 月公开文档为准，预览功能与区域差异要自行核对。

## 2. Microsoft Foundry

### 2.1 身份

Foundry 用 Microsoft Entra Agent ID 表示 Agent。当前对象模型下，创建一个 Agent 会生成一个 agent blueprint 和默认实例的 identity。新身份默认没有任何下游资源权限，需要管理员通过目标服务的授权模型显式授予。

访问模型分两类：

- **application-only**：Agent 以自己的身份行事，不需要登录用户；
- **delegated**：Agent 代表登录用户行事，需要委托权限，用户本人也要有访问权。

身份治理能力包括 Conditional Access、Identity Protection、网络访问控制、过期与所有者管理。身份会出现在 Entra 管理中心的租户级清单里，能和 Copilot Studio 等服务的 Agent 一起治理。

### 2.2 工具与运行时治理

Foundry 的治理分两层：

- **Azure Policy**：检查受支持的 prompt agent 与 toolbox 配置是否使用批准的工具、模型部署、Agent 类型、容器镜像、网络出口；
- **项目级 `toolControls`**：运行时限制工具使用，设置 `defaultAction: Deny` 并列出 `allowedTools`。

官方文档明确提醒两者是不同机制：

- 保存配置通过，不代表运行时允许；
- Policy 不合规不一定会阻止保存；
- hosted agent 的代码不被 Azure Policy 检查，要治理它调用的 toolbox；
- `toolControls` 属于运行时控制，CRUD 校验由另一套机制负责；
- 变更传播需要时间。

这些细节很重要。很多团队以为“策略分配了就生效”，实际运行路径仍可能放行。

### 2.3 护栏与观测

Foundry 提供 guardrails 与运行时控制，覆盖输入、输出、Agent 交互中的风险；Agent guardrails 的部分能力处于预览。trace 可以接入 Application Insights，按 Agent 查看工具调用。

### 2.4 适用与注意

适合已经在 Azure 上、使用 Entra 做身份、希望用 Azure Policy 统一治理的组织。注意：

- 预览功能多，落地前确认区域与租户；
- 策略与运行时控制要分别验证；
- hosted agent 的自定义代码需要网络隔离与服务级授权补足；
- 策略写在 Azure Policy 中，跨云迁移成本较高。

## 3. AWS Bedrock AgentCore 与 Guardrails

### 3.1 AgentCore 的组成

Amazon Bedrock AgentCore 提供一组面向生产 Agent 的服务：

| 组件 | 作用 |
| --- | --- |
| Runtime | 托管 Agent 运行环境 |
| Identity | Agent 与工作负载身份、token vault、OAuth 流程 |
| Gateway | 统一入口，把 API、Lambda、服务转换成 MCP 工具，支持 A2A 透传 |
| Policy | 在 Gateway 边界拦截请求，用 Cedar 做确定性授权 |
| Observability | 以 OTel 兼容格式输出 trace、日志、指标 |
| Memory | 托管记忆能力 |

### 3.2 Policy 的边界

AgentCore Policy 的关键设计是：策略在 Gateway 边界执行，位于 Agent 代码之外。每个经过 Gateway 的请求都会按策略评估，支持：

- 基于主体、工具、资源、输入参数的规则；
- 会话级时间条件，例如先审批再转账、调用次数上限、累计金额上限；
- 从 Guardrails 等信息提供方读取信号；
- 自然语言生成候选策略，再用自动化推理检查是否过宽、过窄或不可满足；
- CloudWatch 指标与日志记录决策。

这个设计能防止 Agent 通过提示注入绕过自身代码里的检查，因为执行点在 Agent 之外。边界也很清楚：策略只覆盖经过 Gateway 的流量。Agent 直接访问互联网或其他未受管端点，不在 Policy 的覆盖范围内。

### 3.3 Guardrails 的定位

Bedrock Guardrails 提供内容过滤、主题策略、敏感信息检测、上下文 grounding 检查、Automated Reasoning checks 等。Automated Reasoning checks 用形式化逻辑验证模型输出是否与策略一致，能给出为什么正确或错误的解释。

官方文档列出的限制要看清：

- 不提供提示注入防护，需要与内容过滤配合；
- 不支持编码或混淆文本；
- 不做离题检测；
- 不支持流式；
- 目前仅支持英文；
- 只验证策略变量覆盖的部分；
- 以 detect 模式返回发现，由应用决定阻断、改写或追问。

它适合做输出一致性与合规校验，不能当成通用 Agent 行为防火墙。

### 3.4 适用与注意

适合已经在 AWS 上、需要托管运行时与 MCP 网关、愿意用 Cedar 表达策略的团队。注意：

- Policy 只覆盖 Gateway 流量；
- 身份、凭据、Gateway、Policy 的组合需要规划；
- Guardrails 的语言与流式限制会影响场景；
- 观测走 OTel 与 CloudWatch，导出到第三方需要配置。

## 4. Google Cloud Agent Platform

### 4.1 身份与注册表

Google Cloud 的 Agent Platform（Vertex AI 的演进）用 Agent Identity 给每个 Agent 分配 SPIFFE 身份，配合 IAM 与 Principal Access Boundary 限制权限。Agent Registry 是组织内已批准的 Agent、工具、MCP Server、端点的目录。

### 4.2 Agent Gateway

Agent Gateway 是治理执行层，分两个方向：

- **Client-to-Agent（入口）**：认证调用方，检查入站提示，接入 Model Armor；
- **Agent-to-Anywhere（出口）**：管控 Agent 到工具、MCP Server、SaaS、下游 Agent 的出站请求，默认拒绝未登记目标，按 IAM 策略授权，检查出站内容。

Gateway 支持 MCP、A2A、REST、gRPC。对 MCP，会解析 JSON-RPC，提取工具名与方法属性，做细粒度工具访问策略。

策略类型包括：

- IAM 统一访问策略：身份到已登记目标的连接规则，默认拒绝；
- Model Armor：提示注入、敏感数据、有害内容检查；
- 语义治理策略：用自然语言描述 Agent 使用工具的规则，运行时阻止不安全组合；
- Token 管理策略：监控与限制 token 消耗（部分能力仍在推进）；
- 自定义授权引擎：把决策委托给第三方系统。

### 4.3 适用与注意

适合已经在 Google Cloud 上、使用 GKE / Cloud Run、需要跨 Agent 与 MCP 统一出口治理的团队。注意：

- 部分能力处于预览或即将推出；
- 语义治理策略的覆盖面与可解释性要验证；
- 策略与 IAM 绑定较深，跨云迁移成本高；
- 需要先把 Agent 注册到 Registry，默认拒绝才会按预期工作。

## 5. 横向对比

| 维度 | Microsoft Foundry | AWS AgentCore | Google Agent Platform |
| --- | --- | --- | --- |
| Agent 身份 | Entra Agent ID + blueprint | Workload Identity + token vault | SPIFFE + IAM + PAB |
| 工具治理执行点 | Azure Policy + 项目 toolControls | AgentCore Gateway + Policy | Agent Gateway 入口/出口 |
| 策略语言 | Azure Policy、项目配置 | Cedar | IAM、语义策略、扩展 |
| 内容护栏 | Foundry guardrails | Bedrock Guardrails + Automated Reasoning | Model Armor |
| 观测 | Application Insights / tracing | OTel + CloudWatch | Agent Observability / OTel |
| 多 Agent | 通过 A2A / 自定义编排 | Gateway 支持 A2A 透传 | Agent Registry + Gateway |
| 成熟度 | 多项预览，覆盖随 Agent 类型变化 | 组件较完整，Policy 较新 | 平台整合中，部分能力预览 |
| 迁移成本 | 高，绑定 Azure 策略与身份 | 中高，Cedar 与 Gateway 绑定 | 高，绑定 Google IAM 与 Registry |

## 6. 怎么选

先回答四个问题：

1. **主云在哪**：身份、网络、日志已经深度绑定某云时，优先用该云的身份与网关，减少集成成本。
2. **策略写在哪**：需要跨云统一策略，选 OPA 或自研 PDP；愿意用厂商策略，选 Cedar 或云策略。
3. **工具流量是否都经过网关**：有直连、边车、内网调用时，网关策略的覆盖会漏。先画清流量图。
4. **审计要交给谁**：需要长期取证与 SIEM 时，确认日志能导出、能防篡改、能保留所需期限。

一个常见的组合：

```text
身份        云平台 Agent Identity
工具入口    云平台 Agent Gateway 或自建 MCP 网关
策略        云平台策略 + 自建 OPA 兜底
观测        OTel Collector 扇出到云观测与自建后端
审计        独立对象存储 + SIEM
```

## 7. 可迁移性建议

- 策略用可读的源文件管理，版本进 Git，云平台策略由源文件生成；
- 审计事件用统一 schema，保留原始事件与云平台字段的映射；
- trace 遵循 OTel GenAI 语义约定，避免只依赖厂商私有字段；
- 身份用标准协议（OIDC、OAuth、SPIFFE、mTLS），不要只在厂商 SDK 里可用；
- 工具注册表保留独立清单，云平台注册表作为投影；
- 跨云场景把策略决策点独立出来，云网关作为执行点。

## 8. 检查清单

- [ ] 身份是否独立、可绑定工作负载与环境
- [ ] 工具流量是否全部经过治理执行点
- [ ] 策略是否覆盖参数与数据，而不只工具名
- [ ] 策略变更是否可审计、可回滚
- [ ] 护栏的检测模式与阻断模式是否清楚
- [ ] 审计能否导出、保留、防篡改
- [ ] 多 Agent 调用是否经过注册表与网关
- [ ] 预览功能是否有降级方案
- [ ] 退出厂商时策略、身份、日志能否迁移

下一站：[3.4 实战：四步加治理层](/agent-governance/hands-on-governance-layer)。

## 参考资料

- Microsoft Foundry 治理：
  [Microsoft Foundry governance](https://learn.microsoft.com/en-us/azure/foundry/control-plane/overview)
- Microsoft Foundry Agent 身份：
  [Agent identity concepts](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/agent-identity)
- Microsoft Foundry 工具治理：
  [Govern tools in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/control-plane/govern-tools)
- Amazon Bedrock AgentCore：
  [Overview](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/what-is-bedrock-agentcore.html)
- AgentCore Gateway：
  [Gateway](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway.html)
- AgentCore Policy：
  [Policy](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/policy.html)
- Bedrock Guardrails Automated Reasoning：
  [Automated Reasoning checks](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-automated-reasoning-checks.html)
- Google Agent Gateway：
  [Agent Gateway overview](https://docs.cloud.google.com/gemini-enterprise-agent-platform/govern/gateways/agent-gateway-overview)
- Google 多 Agent 安全：
  [Multi-agent AI system](https://docs.cloud.google.com/architecture/multiagent-ai-system)
