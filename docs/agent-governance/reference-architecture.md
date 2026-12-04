---
description: Agent 治理参考架构：接入层、治理层、运行层、观测层的职责与数据流，策略决策与执行点分离，工具调用时序，高可用、故障关闭与多租户隔离的设计取舍。
---

# 3.1 技术栈与参考架构：给现有 Agent 系统叠上治理层

<ArticleMindMap page="reference-architecture" />

## 1. 四层架构

```mermaid
flowchart TB
  U[用户或上游系统] --> A[接入层]
  A --> G[治理层]
  G --> R[运行层]
  R --> M[内部 MCP Server]
  R --> X[外部 Agent 或 MCP Server]
  G --> O[观测层]
  R --> O
  M --> O
  X --> O
```

### 1.1 接入层

职责：

- 统一入口与协议终止；
- 用户、服务、Agent 的身份认证；
- 请求校验、限流、租户识别；
- 会话与任务 ID 分配；
- 把身份与上下文注入后续调用。

接入层不负责业务授权判断，它只负责“确认你是谁，并把可信身份传下去”。授权交给治理层，避免入口膨胀成万能网关。

### 1.2 治理层

职责：

- 权限引擎：主体、动作、资源、上下文；
- 工具策略：白名单、参数约束、风险等级、定义完整性；
- 护栏引擎：输入、规划、动作、输出；
- 人工审批：工单、双人复核、超时；
- 审计：决策事件、证据、策略版本；
- 凭据代理：短期令牌、受众绑定、密钥托管。

治理层是策略执行点（PEP）与策略决策点（PDP）的集合。两者可以分离部署：PEP 在请求路径上，PDP 独立服务，便于统一策略与缓存。

### 1.3 运行层

职责：

- Agent 编排：LangGraph、ADK、自研运行时；
- 模型调用与上下文管理；
- MCP Client 与工具连接；
- 子 Agent 调度与 A2A 通信；
- 沙箱、资源隔离、超时；
- 检查点与恢复。

运行层负责“把任务做完”，治理层负责“什么能做、做到什么程度”。把策略硬编码进运行层，会让每个 Agent 重复实现一套治理逻辑。

### 1.4 观测层

职责：

- 日志、指标、trace；
- 审计事件存储；
- 告警与异常检测；
- 成本与配额；
- 评测与回归。

观测层要独立于运行层，尤其是审计存储。运行层的账号不能改删审计数据。

## 2. 策略决策与执行分离

```mermaid
flowchart LR
  C[Agent 或工具] -->|请求| P[策略执行点 PEP]
  P -->|查询| D[策略决策点 PDP]
  D -->|读取| S[策略存储]
  D -->|读取| I[身份与上下文]
  P -->|允许| T[工具或资源]
  P -->|拒绝或审批| C
  P -->|事件| A[审计]
```

分离的好处：

- 策略集中管理，版本统一；
- 执行点轻量，可水平扩展；
- 决策可缓存，降低延迟；
- 审计能记录“当时的策略版本”；
- 不同语言、不同框架的 Agent 共用一套策略。

代价是多一次网络调用。常见优化：

- PDP 本地 Sidecar，定期同步策略；
- 决策缓存，带短 TTL 与失效通知；
- 批量决策，一次请求检查多个动作；
- 关键拒绝在本地兜底，避免 PDP 故障导致全放行。

策略缓存要谨慎。权限撤销后，缓存不能继续放行。高风险决策不缓存，或缓存时间极短并支持主动失效。

## 3. 一次受治理的工具调用

```mermaid
sequenceDiagram
  participant User as 用户
  participant Agent as Agent 运行时
  participant GW as 治理网关
  participant PDP as 策略引擎
  participant Tool as MCP Server
  participant Audit as 审计存储

  User->>Agent: 任务
  Agent->>Agent: 生成计划
  Agent->>GW: tools/call
  GW->>GW: 验证身份与令牌受众
  GW->>PDP: 授权请求
  PDP-->>GW: allow / deny / approval
  alt 需要审批
    GW->>User: 审批请求
    User-->>GW: 批准或拒绝
  end
  GW->>Audit: 决策事件
  GW->>Tool: 转发调用
  Tool-->>GW: 结果
  GW->>GW: 脱敏与结果校验
  GW->>Audit: 结果事件
  GW-->>Agent: 受治理结果
```

关键点：

- 授权发生在工具执行前；
- 审批结果与决策一起入审计；
- 工具结果经过脱敏再回到模型；
- 整条链路共享 `trace_id`；
- 拒绝与审批都能定位到策略版本。

## 4. 部署形态

| 形态 | 适用场景 | 优点 | 代价 |
| --- | --- | --- | --- |
| 集中式网关 | 多团队、多 Agent、多 Server | 策略统一、审计集中、易运维 | 单点风险，需要高可用 |
| Sidecar | 每个 Agent 或 Pod 一个 | 低延迟、故障隔离 | 策略分发复杂，资源开销 |
| 服务网格过滤器 | 已有 Istio / Envoy | 复用流量治理 | MCP 语义解析要定制 |
| SDK 内嵌 | 单应用、快速试点 | 接入简单 | 策略分散，易被绕过 |
| 平台托管 | 用云厂商 Agent 平台 | 上线快、集成身份与观测 | 绑定云平台，跨云受限 |

多数企业的现实组合是：集中式网关做统一策略与审计，Sidecar 做低延迟兜底，SDK 做开发期提示。三层同时存在时，要明确哪一层是权威执行点，避免策略冲突。

## 5. 故障关闭还是故障开放

治理组件故障时，系统要在可用性与安全性之间做选择。

| 组件 | 建议默认 | 理由 |
| --- | --- | --- |
| 身份验证 | 关闭（拒绝） | 无法确认身份时不能放行 |
| 高危工具授权 | 关闭 | 副作用不可逆 |
| 低风险读操作 | 可降级 | 可用性优先，记录降级 |
| 审计写入 | 关闭高危操作 | 无证据的高危操作不应执行 |
| 内容护栏 | 可降级到规则 | 模型护栏故障不等于全放行 |
| 观测导出 | 开放 | 不影响主链路，缓冲后补发 |

“默认拒绝”要写进架构，不要留给实现者临场决定。很多事故来自治理组件超时后“为了不影响业务”直接放行。

## 6. 多租户隔离

多租户要隔离五样东西：

- 身份：每租户独立身份域或至少独立命名空间；
- 策略：租户策略不能互相覆盖；
- 数据：数据库、对象存储、记忆作用域隔离；
- 凭据：每租户独立密钥与令牌；
- 审计：租户可查自己的记录，平台可查全局。

共享组件要有租户标识透传。任何缓存、限流、队列的 key 都要带 `tenant_id`，否则会串数据。

## 7. 延迟预算

治理会加延迟。给一个可操作的预算示例：

| 环节 | 目标 | 说明 |
| --- | --- | --- |
| 接入认证 | 10–30 ms | 本地校验 JWT 或缓存公钥 |
| 策略决策 | 5–20 ms | 本地 PDP 或缓存 |
| 参数校验 | 1–5 ms | 纯本地 |
| 审批 | 人工时长 | 异步，不阻塞其他任务 |
| 审计写入 | 异步 | 主链路只写本地队列 |
| 结果脱敏 | 5–20 ms | 规则优先，模型兜底 |

总延迟要放在端到端预算里看。模型调用通常占大头，治理多花 30 ms 往往可以接受；如果 Agent 每秒调用几十次工具，就要优化缓存与批量。

## 8. 自建与采购

自建适合：

- 策略高度定制，涉及内部业务规则；
- 需要跨云、跨框架统一治理；
- 有平台团队能长期维护；
- 审计与数据主权要求高。

采购适合：

- 已在某云平台深度使用其 Agent 服务；
- 需要快速上线身份、网关、观测；
- 团队规模不足以维护高可用治理组件；
- 能接受厂商绑定与功能预览状态。

混合路线最常见：身份与模型调用用云平台，工具网关与审计自建，策略用开源引擎，观测走 OTel 标准以便迁移。

## 9. 架构评审问题

- [ ] 身份在哪一层验证，令牌受众是否校验
- [ ] 策略执行点是否在模型之外
- [ ] 是否存在绕过网关的直接工具连接
- [ ] 高危操作是否默认拒绝或默认审批
- [ ] 治理组件故障时是关闭还是开放
- [ ] 审计存储是否独立、追加写入
- [ ] trace 能否跨 MCP 与 A2A 传播
- [ ] 多租户的缓存、限流、队列 key 是否带租户
- [ ] 策略版本是否进入审计
- [ ] 是否有从事故到策略修订的闭环

下一站：[3.2 开源生态选型](/agent-governance/opensource-stack)。

## 参考资料

- NIST Agent 身份设计原则：
  [Design Tenets](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems)
- MCP 授权规范：
  [Authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- A2A 安全考虑：
  [Specification 13](https://a2a-protocol.org/latest/specification/)
- OpenTelemetry GenAI：
  [semantic-conventions-genai](https://github.com/open-telemetry/semantic-conventions-genai)
- Google Cloud Agent Gateway：
  [Agent Gateway overview](https://docs.cloud.google.com/gemini-enterprise-agent-platform/govern/gateways/agent-gateway-overview)
- AWS AgentCore Gateway：
  [Gateway](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway.html)
