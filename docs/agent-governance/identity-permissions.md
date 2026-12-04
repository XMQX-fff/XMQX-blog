---
description: Agent 身份与权限治理：独立 Agent 身份、三级权限颗粒度、面向 Agent 的 RBAC、委托衰减与短时授权，并给出可直接套用的策略模型与检查清单。
---

# 2.1 权限体系：从全有或全无到细粒度最小权限

<ArticleMindMap page="identity-permissions" />

## 1. 为什么 Agent 需要独立身份

把 Agent 接进系统时，最容易走的捷径是复用一个现成的服务账号，或者直接使用发起请求的用户的 token。两种做法都会把责任链弄断。

NIST NCCoE 的 Agent 身份设计原则第一条就是**独立身份**：Agent 应当有可加密验证、能与人类用户和服务账号区分开的身份，最好绑定到具体工作负载、环境与已批准的配置。理由很直接：独立身份才能把自主行为追溯回具体软件组件，避免 Agent 广泛冒充人类或共享账号。

主流平台已经在往这个方向走：

| 平台 | 身份载体 | 关键点 |
| --- | --- | --- |
| Microsoft Foundry | Microsoft Entra Agent ID + blueprint | 创建 Agent 时生成独立身份，默认没有下游权限，需要显式授予 |
| Amazon Bedrock AgentCore | Workload Identity | 统一目录管理 Agent 身份，凭据存入 token vault，按请求验证 |
| Google Cloud | SPIFFE ID | Agent Identity 绑定工作负载，配合 IAM 与 Principal Access Boundary |
| MCP | OAuth 2.1 资源服务器 | 访问令牌必须签发给该 MCP Server，客户端必须带 `resource` 参数 |
| A2A | Agent Card 中的 securitySchemes | 身份在传输层验证，载荷本身不携带用户身份 |

一个 Agent 身份至少应包含：

- 唯一标识：`agent_id`，不要用显示名；
- 版本：模型、提示词、工具集、策略的版本组合；
- 所有者：负责团队与值班人；
- 环境：开发、测试、生产；
- 信任等级：内部、合作方、外部；
- 生命周期：创建、轮换、停用、删除。

## 2. 三级权限颗粒度

“给不给这个工具”只是第一层。真正的最小权限要落到参数和数据。

| 层级 | 控制问题 | 示例 | 执行点 |
| --- | --- | --- | --- |
| 工具级 | 这个 Agent 能不能调用这个工具 | 允许 `query_metrics`，拒绝 `rollback_service` | 工具注册表、MCP 网关、`tools/list` 过滤 |
| 参数级 | 调用时允许传什么参数 | 只允许 `SELECT`，路径必须在 `/workspace` 下，金额不超过 5000 | 网关参数策略、工具实现内校验、JSON Schema |
| 数据级 | 能看到哪些行、字段、租户 | 只能查本租户、手机号脱敏、禁止导出身份证 | 数据库行级安全、字段脱敏、OAuth scope、记忆作用域 |

三层要同时生效。只做工具级，等于把工具内部的全部能力一次性交出去；只做参数级，模型可以换一个等价工具绕过；只做数据级，写操作仍然可能造成破坏。

### 2.1 工具级：白名单与目录过滤

工具级控制的关键是**默认拒绝**。Agent 启动时只加载它需要的工具，不要把所有已注册工具都塞进上下文。

MCP 的 `tools/list` 可以按调用者授权返回不同结果。网关可以在转发前过滤工具列表，也可以直接拒绝未授权工具的 `tools/call`。这两种做法要一起用：列表过滤减少模型误选，调用拒绝提供硬边界。

### 2.2 参数级：把业务规则写进策略

参数级策略通常包含四类约束：

- **类型与格式**：JSON Schema 校验，拒绝缺字段、类型错误、超长输入；
- **取值范围**：金额上限、批量条数上限、时间窗口；
- **资源范围**：文件路径前缀、数据库 schema、API 租户 ID；
- **语义约束**：SQL 只读、URL 域名白名单、命令不含 shell 元字符。

MCP 规范要求 Server 验证所有工具输入。网关可以再做一层独立校验，形成纵深防御。注意不要把校验完全交给模型生成的 JSON Schema：Schema 由 Server 提供，来源不可信时要按不可信处理。

### 2.3 数据级：把边界下沉到数据层

数据级控制尽量下沉：

- 数据库行级安全策略，按 `tenant_id` 过滤；
- 字段级脱敏，敏感字段默认不返回；
- 对象存储前缀隔离，每个租户独立前缀与凭据；
- 记忆系统按 `user_id`、`app_id` 等作用域隔离；
- 分析结果做小样本抑制，防止通过聚合反推个体。

应用层过滤可以作为补充，无法替代数据层边界。Agent 可以通过一个新工具、一个新查询绕过应用层的手写过滤。

## 3. 面向 Agent 的 RBAC

传统 RBAC 的“用户-角色-权限”模型可以复用，角色设计要按 Agent 的职责来。

| 角色 | 典型能力 | 禁止能力 |
| --- | --- | --- |
| 只读分析 Agent | 查询指标、读日志、检索文档 | 写数据库、调用发布接口 |
| 操作执行 Agent | 执行既定变更、重启服务 | 修改权限、删除审计日志 |
| 审批辅助 Agent | 汇总风险、生成审批材料 | 代替人类批准 |
| 编排 Agent | 拆解任务、调用子 Agent | 直接持有子 Agent 的全部凭据 |
| 外部协作 Agent | 接收有限任务、返回结果 | 访问内部知识库、枚举内部资源 |

角色之外，还需要属性与上下文：

- **ABAC**：按数据分类、时间、地点、请求来源做判断；
- **ReBAC**：按关系判断，例如“只能访问自己创建的工单”；
- **风险上下文**：设备可信度、会话异常分数、当前是否处于敏感数据会话。

一个实用的权限判断可以写成四元组：

```text
(主体, 动作, 资源, 上下文) → 允许 / 拒绝 / 需要审批
```

“需要审批”要作为独立结果，不要硬塞进允许或拒绝。否则审批流程会被实现成“先允许，再补记录”。

## 4. 策略模型示例

下面是一份与厂商无关的策略文档，用来说明字段。实际落地可以映射到 Cedar、OPA Rego、云平台策略或自研引擎。

```json
{
  "policy_version": "2026-11-01.3",
  "rules": [
    {
      "id": "ops-read-metrics",
      "subject": { "role": "ops_agent", "trust": "internal" },
      "action": "tool.call",
      "resource": { "tool": "query_metrics" },
      "conditions": {
        "environment": "production",
        "max_rows": 1000
      },
      "effect": "allow"
    },
    {
      "id": "ops-rollback-requires-approval",
      "subject": { "role": "ops_agent" },
      "action": "tool.call",
      "resource": { "tool": "rollback_service" },
      "conditions": {
        "service_tier": ["staging", "production"],
        "approval": "two_person"
      },
      "effect": "require_approval"
    },
    {
      "id": "deny-cross-tenant",
      "subject": { "role": "*" },
      "action": "data.read",
      "resource": { "tenant": "*" },
      "conditions": { "request_tenant_matches_token": false },
      "effect": "deny"
    }
  ]
}
```

执行时的判断顺序建议固定为：

1. 身份是否有效、令牌受众是否匹配；
2. 是否有显式拒绝；
3. 是否有允许；
4. 是否需要审批；
5. 默认拒绝。

固定顺序能避免“某条规则先命中就放行”的歧义。NIST 原则强调确定性访问决策，策略引擎的输出应当可复现。

一个最小的 Python 判断函数：

```python
from dataclasses import dataclass
from enum import Enum

class Effect(Enum):
    ALLOW = "allow"
    DENY = "deny"
    APPROVAL = "require_approval"

@dataclass
class Request:
    agent_id: str
    role: str
    tool: str
    args: dict
    tenant: str
    token_tenant: str
    environment: str

def decide(req: Request, policy: dict) -> Effect:
    if req.tenant != req.token_tenant:
        return Effect.DENY
    for rule in policy["rules"]:
        if rule["effect"] != "deny":
            continue
        if rule["resource"].get("tool") not in (None, req.tool):
            continue
        return Effect.DENY
    for rule in policy["rules"]:
        if rule["effect"] == "deny":
            continue
        if rule["subject"].get("role") not in (None, "*", req.role):
            continue
        if rule["resource"].get("tool") not in (None, req.tool):
            continue
        if rule["effect"] == "require_approval":
            return Effect.APPROVAL
        return Effect.ALLOW
    return Effect.DENY
```

真实实现还要处理参数条件、资源层级、策略继承与冲突消解。这段代码只用来展示“默认拒绝 + 显式拒绝优先”的结构。

## 5. 委托与权限衰减

Agent 代表用户行事时，权限来源分两种：

- **应用身份（application-only）**：Agent 以自己的身份访问，不需要在线用户。权限取决于授予 Agent 身份的角色。
- **委托身份（delegated / on-behalf-of）**：Agent 代表登录用户访问。Agent 需要拿到委托权限，用户本人也要有相应权限。

Microsoft Foundry 的文档把这两类访问模型分开描述，并指出下游服务决定如何授权。这个区分很重要：应用身份适合后台任务，委托身份适合需要用户上下文的操作。两者混用会造成“Agent 用自己的高权限替用户做了用户无权做的事”。

委托链要满足三个条件：

1. **可验证**：每一跳都有签名或令牌证明，能追溯到最初发起人；
2. **可衰减**：子 Agent 的 scope 是父级 scope 的子集，不能自行扩张；
3. **可撤销**：任一跳被撤销，后续调用立即失效。

NIST 原则第二条把“衰减”写得很明确：随着权限向下游或子 Agent 委派，scope 必须收窄，下游实体不能声称拥有比父级更大的权限。

MCP 的授权规范提供了一组具体约束：

- 客户端必须在授权请求与令牌请求中带 `resource` 参数（RFC 8707），把令牌绑定到目标 MCP Server；
- MCP Server 必须验证令牌是签发给自己的，不能接受其他服务的令牌；
- MCP Server 不得把客户端令牌原样透传给下游 API，下游要使用单独签发的令牌；
- access token 必须放在 `Authorization` 头，不能放在 URL 查询串；
- scope 要最小化，支持逐步升级，不要一次申请全量权限。

A2A 的任务内授权则是另一种形态：Agent 把任务置为 `TASK_STATE_AUTH_REQUIRED`，客户端去获取凭据。规范明确这个状态本身不授权任何具体操作，凭据的 scope、有效期、撤销语义由实现或签发方定义；授权结果也不能自动沿用到后续消息。

## 6. 凭据管理

| 做法 | 风险 | 替代方案 |
| --- | --- | --- |
| 长期 API Key 写进环境变量 | 泄露后长期可用，难定位使用方 | 短时令牌、工作负载身份、密钥托管 |
| 用户 token 直接透传给工具 | 审计断链、权限放大、受众错配 | token exchange，按下游受众重新签发 |
| 所有 Agent 共用一个服务账号 | 无法区分行为主体 | 每 Agent 独立身份 |
| 通配 scope | 爆炸半径大，同意疲劳 | 最小 scope，按需升级 |
| 凭据写进提示词 | 进入日志与上下文，易泄露 | 运行时从密钥库注入 |

MCP 安全最佳实践把 token passthrough 列为明确禁止的反模式，原因包括绕过下游安全控制、审计无法区分客户端、破坏信任边界。落地时要把这条写进网关的硬性检查。

## 7. 检查清单

- [ ] 每个 Agent 有独立身份，绑定环境与版本
- [ ] 身份有所有者、值班人、生命周期
- [ ] 工具有白名单，默认拒绝
- [ ] 参数有 Schema 与业务约束，关键约束在网关与工具内各校验一次
- [ ] 数据边界下沉到数据库、存储或记忆层
- [ ] 权限判断输出允许、拒绝、需要审批三种结果
- [ ] 显式拒绝优先，默认拒绝
- [ ] 委托链可验证、可衰减、可撤销
- [ ] 令牌受众绑定，禁止透传
- [ ] 凭据短时、可轮换、不进入提示词与日志
- [ ] 权限策略有版本号，变更可审计

下一站：[2.2 MCP 工具调用网关](/agent-governance/mcp-gateway)，把权限判断放到工具调用的必经之路上。

## 参考资料

- NIST Agent 身份设计原则：
  [Design Tenets](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems)
- MCP 授权规范：
  [Authorization 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- MCP 安全最佳实践：
  [Security Best Practices](https://modelcontextprotocol.io/docs/2025-11-25/tutorials/security/security_best_practices)
- A2A 任务内授权：
  [Specification 7.6](https://a2a-protocol.org/latest/specification/)
- Microsoft Foundry Agent 身份：
  [Agent identity concepts](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/agent-identity)
- Amazon Bedrock AgentCore Identity：
  [Key features and benefits](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/key-features-and-benefits.html)
- Google Cloud Agent Identity：
  [Multi-agent AI system](https://docs.cloud.google.com/architecture/multiagent-ai-system)
- mem0 作用域：
  [Entity-Scoped Memory](https://docs.mem0.ai/platform/features/entity-scoped-memory)
