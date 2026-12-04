---
description: Agent 治理的标准与趋势：MCP 与 A2A 的协议层治理演进、NIST 与 ISO 与欧盟 AI Act 的合规要求、形式化验证与数字孪生审计的研究前沿，以及治理团队的职责变化。
---

# 六、行业标准与未来趋势：Agent 治理会往哪走

<ArticleMindMap page="standards-trends" />

## 1. 协议层的治理演进

### 1.1 MCP：从工具连接到 Agent 身份

MCP 2026-07-28 的主线是无状态化：

- 移除 `initialize` 握手与协议级会话；
- 移除 `ping`；
- Streamable HTTP 去掉 `Mcp-Session-Id`；
- 新增 `server/discover`；
- 每个请求在 `_meta` 里携带协议版本与能力。

对治理的影响：

- 会话劫持类风险的控制面变小；
- 每个请求都要独立鉴权；
- 网关不再依赖会话 ID 路由；
- 服务端签发显式句柄来维持跨调用状态，句柄本身要按敏感数据保护。

MCP 官方路线图把 **Agent Identity and Enterprise-Ready Security** 列为优先方向，明确指出：现有授权流程假设有一个带浏览器的人在同意，而越来越多的调用方是云端 Agent、代表缺席用户行事的负载、需要更窄权限的子 Agent。路线图列出的工作包括：

- DPoP：把令牌绑定到持有者，降低令牌被盗后的可用性；
- Workload Identity Federation：让 Agent 用自己的工作负载身份获取访问；
- Identity Assertion JWT Authorization Grant（ID-JAG）：企业托管授权；
- RFC 8693 token exchange：在服务之间交换令牌，保留受众与权限约束。

这些工作与 NIST 的短时、受众绑定、零常驻权限原则方向一致。落地时要注意：路线图只表示方向，具体版本与 SEP 状态要逐项核对。

工具注解也在演进。现有 `readOnlyHint`、`destructiveHint`、`idempotentHint`、`openWorldHint` 只是提示，规范要求客户端把来自非可信 Server 的注解视为不可信。官方博客讨论了“注解能驱动确认、分级信任、策略引擎，不能阻止提示注入、不能替代网络控制与沙箱”。未来的方向可能是更结构化的风险词汇，但短期内注解仍不能作为硬保证。

### 1.2 A2A：从能通到能被治理

A2A v1.0.0 的变化集中在互操作与约束：

- 方法名统一为 PascalCase；
- proto 成为唯一权威定义；
- Agent Card 支持 JWS 签名与 JCS 规范化；
- 多租户 `tenant`；
- 扩展的 `required` 机制；
- 任务内授权 `TASK_STATE_AUTH_REQUIRED`；
- 能力声明变成硬约束，例如不支持流式就返回 `UnsupportedOperationError`。

治理相关的能力：

- 身份在传输层验证，支持 API Key、HTTP Auth、OAuth 2.0、OIDC、mTLS；
- 签名 Agent Card 提供来源与完整性验证；
- 任务列表与详情按调用者边界过滤；
- 推送通知有 SSRF、鉴权、幂等要求；
- 扩展机制可以承载治理能力，但需要显式协商。

A2A 没有定义统一的治理元数据标准。社区有提案希望在 Agent Card 中加入信任分、能力清单、合规声明、审计入口；也有 IETF 草案讨论端到端加密与目的绑定治理。这些仍是提案或草案，不能当成已发布规范。

可预期的方向：

- 更标准的身份与委托语义；
- 更明确的审计回执与证据格式；
- 跨组织注册与发现；
- 与 MCP 的身份体系互通。

### 1.3 两个协议的治理分工

| 问题 | MCP | A2A |
| --- | --- | --- |
| 连接对象 | Agent 与工具/数据 | Agent 与 Agent |
| 身份 | OAuth 资源服务器，令牌受众绑定 | Agent Card 安全方案，传输层认证 |
| 授权粒度 | 工具、scope、资源 | 任务、技能、租户 |
| 审计 | 工具调用、请求 ID | 任务状态、消息、产物、推送 |
| 治理扩展 | 工具注解、企业授权扩展 | 扩展机制、签名卡片 |

两者会在同一个系统里共存：内部用 MCP 连工具，跨组织用 A2A 委派任务。治理层要统一身份、策略与审计，不能各建一套。

## 2. 监管与标准

### 2.1 NIST

- **AI RMF 1.0**（2023-01）：自愿性风险管理框架，四大功能 Govern、Map、Measure、Manage。
- **NIST AI 600-1**（2024-07）：生成式 AI 剖面，列出生成式 AI 的独特风险与建议动作。
- **NIST NCCoE Agent 身份项目**（2026）：十条设计原则，覆盖独立身份、委托衰减、零常驻权限、短时授权、人在回路、mandate、策略与推理分离、确定性决策、持续监控、不可篡改证据。

这些文件不直接规定技术实现，适合做治理框架与评审清单的底稿。特别是十条原则，可以直接映射到身份、权限、运行时、审计四个维度。

### 2.2 ISO/IEC 42001

ISO/IEC 42001:2023 是 AI 管理体系标准，要求组织建立、实施、保持、持续改进 AI 管理体系（AIMS）。它关注组织层面的政策、职责、风险、生命周期、供应链、持续改进，不提供具体的技术控制目录。

与 Agent 治理的关系：

- 它要求你有治理结构、职责、风险流程、文档与审计；
- 它不告诉你 MCP 网关该怎么做；
- 它适合与 NIST AI RMF 交叉使用，一个偏管理体系，一个偏风险与技术实践。

### 2.3 欧盟 AI Act

截至 2026 年 11 月，欧盟官方页面的时间线：

| 时间 | 内容 |
| --- | --- |
| 2024-08-01 | AI Act 生效 |
| 2025-02-02 | 禁止性实践、AI 素养义务适用 |
| 2025-08-02 | 治理规则、GPAI 模型义务适用 |
| 2026-08-02 | AI Act 全面适用 |
| 2026-08 | 透明度规则适用 |
| 2026-12 | 新增的第 9 项禁止性实践适用 |
| 2027-12-02 | 部分高风险系统（Annex III）义务适用 |
| 2028-08-02 | 嵌入受监管产品的高风险系统（Annex I）义务适用 |

AI Omnibus 于 2025-11-19 通过，2026-05-07 达成政治协议，2026-07-27 生效，调整了高风险系统的时间线并新增了禁止性实践。

对 Agent 治理的直接影响：

- 高风险场景需要风险管理系统、数据治理、日志、技术文档、人类监督、鲁棒性与网络安全；
- 日志与可追溯性成为法定义务的一部分；
- 人类监督需要真实有效，不能是橡皮图章；
- 通用模型提供方与部署方的责任要分清。

具体适用与否取决于用途、角色、风险等级，不能用“我们是 Agent”一句话判断。合规评估要找法律与合规团队一起做。

### 2.4 OWASP

OWASP Top 10 for Agentic Applications 2026 列出十类风险：

| 编号 | 风险 |
| --- | --- |
| ASI01 | Agent Goal Hijack |
| ASI02 | Tool Misuse and Exploitation |
| ASI03 | Identity and Privilege Abuse |
| ASI04 | Agentic Supply Chain Vulnerabilities |
| ASI05 | Unexpected Code Execution |
| ASI06 | Memory and Context Poisoning |
| ASI07 | Insecure Inter-Agent Communication |
| ASI08 | Cascading Failures |
| ASI09 | Human-Agent Trust Exploitation |
| ASI10 | Rogue Agents |

它适合做威胁建模的起点，与 NIST 的设计原则配合使用：OWASP 告诉你防什么，NIST 告诉你系统该怎么设计。

## 3. 技术前沿

### 3.1 自治治理

“让 Agent 自己判断风险、动态调整权限”是一个有吸引力的方向。落地时要加一道边界：**动态调整必须在确定性策略允许的范围内**。

可行形态：

- 风险评分驱动审批级别，高风险自动转人工；
- 会话内根据数据敏感度动态收窄工具；
- 异常行为触发降级到只读；
- 策略引擎给出建议，最终由确定性规则批准。

不可行形态：

- 让模型自己决定是否绕过策略；
- 让模型自己提升权限；
- 让模型自己判断“这次可以不要审计”。

NIST 原则第八条把“确定性访问决策”单列：概率信息可以作为输入，不能作为主要决策机制。自治治理要服从这条。

### 3.2 形式化验证

形式化验证把策略写成数学规约，在工具调用前证明或检查行为不越界。

产品侧：AWS Bedrock Guardrails 的 Automated Reasoning checks 用形式化逻辑验证模型输出与策略的一致性，能解释为什么正确或错误。它的限制也明确：不防提示注入、不支持编码文本、不做离题检测、不支持流式、目前仅英文、只覆盖策略变量范围。

研究侧：

- LeanGuard 用 Lean 4 写策略，在工具调用前检查，失败关闭，并证明求值器与语义一致；
- Soteria 先生成计划，再用 Dafny 验证计划满足工具契约、进度与策略，再执行；
- VEPA 用形式化规则表达护栏，允许从部署反馈中提出策略补丁，再由确定性验证器接受。

这些工作展示了“可证明的边界”的潜力，生产落地仍要面对规约编写成本、环境建模、性能与覆盖率问题。短期更现实的用法是把形式化方法用在最高风险的少数规则上，例如资金、权限、数据出口。

### 3.3 数字孪生审计

数字孪生审计的思路是：在接近真实的环境里重放或模拟 Agent 行为，观察后果，再决定是否上线。

已有实践包括：

- 用历史 trace 构建回归集，回放工具调用与审批；
- 在网络、工业、运维的数字孪生里执行 Agent 提议，验证约束；
- 用策略测试环境验证“这条规则会不会误拦”；
- 用影子模式观察新策略在生产流量上的效果。

研究界对“数字孪生作为 Agent 行动验证器”仍持谨慎态度：孪生的保真度、同步延迟、覆盖范围都会影响结论。孪生是证据来源，不能当成真理。上线前的模拟要配合生产灰度与回滚。

### 3.4 供应链与运行时

Agent 供应链风险（ASI04）会持续上升：

- MCP Server 的包与依赖；
- Agent Card 与注册表；
- 工具定义的变更；
- 模型与提示词版本；
- 子 Agent 与外部服务。

治理方向：

- 工具定义哈希与签名；
- 注册表准入与来源验证；
- SBOM 与依赖扫描；
- 运行时行为基线；
- 版本锁定与灰度。

## 4. 组织演进

Agent 治理不会只落在安全团队。比较合理的职责划分：

| 角色 | 职责 |
| --- | --- |
| AI 治理委员会 | 政策、风险偏好、跨部门协调、例外审批 |
| 平台团队 | 身份、网关、策略引擎、审计、观测的基础设施 |
| Agent 开发团队 | 工具注册、权限申请、评测、事故响应 |
| 安全团队 | 威胁建模、红队、漏洞管理、安全事件 |
| 合规与法务 | 监管映射、合同、数据用途、跨境 |
| 业务负责人 | 风险接受、场景分级、SLA |
| 内部审计 | 独立检查、证据抽查、整改跟踪 |

治理团队的定位要从“审批关卡”转向“平台与标准提供者”：

- 提供可复用的身份、网关、审计组件；
- 提供策略模板与测试工具；
- 提供风险分级与评审清单；
- 提供指标与报告；
- 保留例外审批与事故复盘职责。

如果治理团队只会说“不”，业务会绕开它。能提供工具与标准，才有实际影响力。

## 5. 未来 12 个月的观察点

- MCP 的 Agent 身份与委托工作能否形成稳定规范；
- A2A 的治理扩展是否会出现事实标准；
- 云厂商的策略语言是否会趋同；
- 审计证据格式是否会出现跨厂商约定；
- 形式化验证能否从研究走向高频场景；
- 监管对“人类监督”的解释是否更具体；
- 开源网关能否补齐策略、审计与高可用。

这些变化会影响选型，不影响几条基本盘：独立身份、最小权限、确定性执行点、全链路证据、人在回路。把这几件事做扎实，协议与产品换代时迁移成本最低。

下一站：[结尾：最小落地路线图](/agent-governance/roadmap)。

## 参考资料

- MCP 2026-07-28：
  [Key Changes](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- MCP 路线图：
  [Roadmap](https://modelcontextprotocol.io/development/roadmap)
- MCP 工具注解：
  [Tool Annotations as Risk Vocabulary](https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/)
- A2A v1.0.0：
  [Specification](https://a2a-protocol.org/latest/specification/) ·
  [What's New](https://a2a-protocol.org/latest/whats-new-v1/)
- NIST AI RMF：
  [AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework)
- NIST AI 600-1：
  [Generative AI Profile](https://www.nist.gov/publications/artificial-intelligence-risk-management-framework-generative-artificial-intelligence)
- NIST Agent 身份原则：
  [Design Tenets](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems)
- ISO/IEC 42001：
  [AI management systems](https://www.iso.org/standard/42001)
- 欧盟 AI Act：
  [Regulatory framework](https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai)
- OWASP Agentic Top 10 2026：
  [项目页面](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/)
- AWS Automated Reasoning checks：
  [文档](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-automated-reasoning-checks.html)
- LeanGuard：
  [论文](https://arxiv.org/abs/2611.02332)
- Soteria：
  [论文](https://arxiv.org/abs/2611.17880v1)
