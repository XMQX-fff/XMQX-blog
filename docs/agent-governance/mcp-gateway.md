---
description: MCP 工具调用网关的治理设计：调用前的身份与参数校验、调用中的限流隔离与熔断、调用后的脱敏复核与审计，以及 OAuth 受众绑定、工具注解信任边界和会话安全。
---

# 2.2 MCP 工具调用网关：给工具层加一道治理中间件

<ArticleMindMap page="mcp-gateway" />

## 1. 为什么需要网关

MCP 把工具调用拆成 Host、Client、Server 三方，协议负责消息格式与授权框架，策略执行落在实现方。规范明确说，MCP 本身无法在协议层强制执行安全原则，实现方应当构建同意与授权流程、访问控制与数据保护。

没有网关时，策略散落在每个 Host、每个 Agent、每个 Server 里：

- 这个 Agent 能看见哪些工具，取决于它加载了哪些 Server；
- 参数校验做没做，取决于 Server 作者；
- 限流、超时、审计，取决于每个 Server 的自觉；
- 工具定义变更，没人知道。

网关把这些横切关注点收到一个必经点上。它可以是独立反向代理，也可以是 Sidecar、服务网格里的过滤器，或者 Agent 框架里的中间件。形态不同，职责相同：**在工具调用前后执行确定性策略，并留下证据**。

```text
Agent / Host
    │  MCP 请求
    ▼
┌─────────────────────────┐
│ MCP 治理网关             │
│ 身份 → 授权 → 参数 → 限流 │
│ → 转发 → 脱敏 → 审计      │
└─────────────────────────┘
    │
    ├── 内部 MCP Server（数据库、发布系统）
    └── 外部 MCP Server（SaaS、合作方）
```

## 2. 调用前：把不该发的请求挡住

### 2.1 身份与授权

网关先验证调用方身份，再判断它能否调用目标工具。

MCP 的 HTTP 授权基于一组成熟标准：OAuth 2.1 草案、RFC 8414 授权服务器元数据、RFC 9728 受保护资源元数据、RFC 8707 资源指示器。关键要求包括：

- 客户端每个请求都带 `Authorization: Bearer`，不能放在 URL 查询串；
- 客户端在授权请求与令牌请求里带 `resource` 参数，把令牌绑定到目标 MCP Server；
- Server 必须验证令牌受众是自己，不能接受其他服务的令牌；
- Server 不得把客户端令牌透传给下游 API；
- scope 最小化，支持逐步升级；
- 令牌过期或无效返回 401。

网关可以把这些要求做成统一入口，避免每个 Server 重复实现。对外部 Server，网关还要判断对方是否在注册表中、信任等级如何、是否允许当前数据分类出域。

### 2.2 工具白名单与定义完整性

工具白名单要基于注册表，不能基于模型看到的列表。模型看到的列表可以被过滤，调用请求也可以伪造工具名，最终判断要在网关做。

工具定义要防篡改。OWASP MCP Security Cheat Sheet 建议对完整工具定义做哈希，包括 `inputSchema`、`outputSchema`、`annotations`，不能只哈希描述。定义变更时触发复核，避免 Server 在不改名的前提下把只读工具改成写工具。

MCP 的工具注解（`readOnlyHint`、`destructiveHint`、`idempotentHint`、`openWorldHint`）可以作为风险信号，却只是提示。规范要求客户端把来自非可信 Server 的注解视为不可信。官方博客列出的默认值也偏保守：没有注解的工具按非只读、可能破坏、非幂等、开放世界处理。

网关的正确用法是：

- 注解来自可信内部 Server：可以作为审批策略的一个输入；
- 注解来自外部 Server：只用于展示与分级，不能据此自动放行；
- 真正的保证放在网络控制、沙箱、参数约束与人工审批上。

### 2.3 参数校验与风险标记

参数校验分三层：

1. **结构校验**：JSON Schema，字段类型、必填、枚举、长度；
2. **业务约束**：金额上限、批量上限、路径前缀、SQL 只读、URL 域名；
3. **风险标记**：高危工具、敏感数据、跨租户、外部网络、不可逆操作。

风险标记决定后续动作：直接拒绝、要求审批、降级到只读、增加审计粒度。标记规则要版本化，不能靠模型自己声明。

MCP 规范要求 Server 验证所有工具输入。网关再做一层校验，属于纵深防御。两层都做，任何一层被绕过都还有另一层。

## 3. 调用中：限流、隔离、超时、熔断

### 3.1 限流与配额

按主体与工具两个维度限流：

- 每 Agent 每秒调用数；
- 每用户每分钟调用数；
- 每工具并发数；
- 每租户每日配额；
- 高危工具单独配额。

限流要在网关上做，不能只依赖 Server。Server 可能被绕过，或者由第三方托管。

### 3.2 资源隔离

- 本地 Server 用容器或沙箱运行，限制文件系统、网络与环境变量；
- 远程 Server 按信任域划分网络出口；
- 不同租户的工具连接使用独立凭据；
- 长任务与短任务分池，避免一个大查询拖垮全部调用。

MCP 安全最佳实践对本地 Server 的风险写得很具体：本地 Server 继承客户端权限，能读用户能读的文件，能向任意地址发起出站连接。恶意启动命令、被接管的包、被污染的依赖，最终都落成“以用户权限执行任意命令”。沙箱与出口限制属于硬控制，不能省。

### 3.3 超时与熔断

超时按工具类型设置：

| 工具类型 | 建议超时 | 失败动作 |
| --- | --- | --- |
| 查询类 | 5–15 秒 | 返回可重试错误 |
| 写入类 | 30–60 秒 | 不自动重试，先确认幂等 |
| 长任务 | 分钟级，走 Task | 返回任务句柄，异步跟踪 |
| 外部网络 | 10–30 秒 | 熔断并告警 |

熔断触发条件：

- 连续失败超过阈值；
- 超时率超过阈值；
- 单 Agent 调用量突增；
- 同一参数重复调用；
- 出口流量异常；
- 返回内容触发敏感数据规则。

熔断后的动作要明确：拒绝新请求、冻结当前线程、撤销短期凭据、通知值班人。只返回错误码不够，Agent 可能换个工具继续尝试。

## 4. 调用后：脱敏、复核、审计

### 4.1 结果脱敏

工具返回内容可能包含：

- 个人信息、密钥、内部地址；
- 针对模型的指令（间接提示注入）；
- 超长内容，挤占上下文；
- 与请求无关的敏感数据。

网关可以在返回前做：

- 字段级脱敏；
- 敏感模式识别；
- 内容截断与摘要；
- 不可信内容的标记与隔离；
- 结构化输出 Schema 校验。

MCP 规范要求 Server 清洗工具输出；客户端应当校验工具结果再传给模型。网关可以承担统一的输出策略，尤其是跨多个 Server 的场景。

### 4.2 风险复核

对高危工具，调用后要做异步复核：

- 变更是否符合预期；
- 参数是否被篡改；
- 结果是否包含异常数据；
- 是否需要回滚；
- 是否触发二次审批。

复核结果写回审计事件，形成闭环。

### 4.3 审计

网关是天然的审计点。每次调用至少记录：

- 请求 ID、trace ID、父 span；
- Agent 身份、用户身份、委托链；
- 工具名、Server、工具定义哈希；
- 参数摘要或哈希（敏感值不入日志）；
- 策略版本与决策；
- 审批人、审批时间；
- 结果摘要、耗时、错误码；
- 数据分类与出口方向。

审计事件要能关联到模型调用与计划步骤，否则只能看到“调用了什么”，看不到“为什么”。

## 5. 会话与传输的治理含义

MCP 两代协议在会话上的差异，直接影响网关设计。

| 维度 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 握手 | `initialize` | 每请求 `_meta` + `server/discover` |
| 会话 | `Mcp-Session-Id` | 无协议级会话 |
| 鉴权 | 每请求验证，会话不能当身份 | 每请求验证 |
| 断流恢复 | `Last-Event-ID` 重放 | 移除，用新请求 ID 重发 |
| 路由 | 可能按会话 | 按 `Mcp-Method`、`Mcp-Name` 等头 |

2025 版安全最佳实践对会话劫持给出几条硬要求：实现授权的 Server 必须验证所有入站请求；Server 不得把会话用于身份认证；会话 ID 必须安全随机；会话最好绑定用户标识，例如 `<user_id>:<session_id>`。网关如果按会话路由，必须同时校验用户绑定，不能只认会话 ID。

2026 版移除协议级会话后，会话劫持类风险的控制面变小，但每请求鉴权、受众校验、限流与审计仍然要做。网关不要继续依赖 `Mcp-Session-Id` 做路由。

## 6. 一个最小网关包装

下面用 Python 演示调用前、调用中、调用后的骨架。真实实现要接身份提供方、策略引擎、审计总线与密钥库。

```python
import asyncio
import hashlib
import json
import time
from dataclasses import dataclass, field

@dataclass
class Decision:
    allow: bool
    reason: str
    needs_approval: bool = False

@dataclass
class Bucket:
    capacity: int
    tokens: float
    refill_per_sec: float
    updated: float = field(default_factory=time.monotonic)

    def take(self) -> bool:
        now = time.monotonic()
        self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.refill_per_sec)
        self.updated = now
        if self.tokens < 1:
            return False
        self.tokens -= 1
        return True

class McpGovernanceGateway:
    def __init__(self, registry, policy, audit, redactor):
        self.registry = registry
        self.policy = policy
        self.audit = audit
        self.redactor = redactor
        self.buckets = {}

    def authorize(self, principal, tool, args, context) -> Decision:
        meta = self.registry.get(tool)
        if meta is None:
            return Decision(False, "tool_not_registered")
        definition = {k: v for k, v in meta.items() if k != "digest"}
        if hashlib.sha256(json.dumps(definition, sort_keys=True).encode()).hexdigest() != meta["digest"]:
            return Decision(False, "tool_definition_changed")
        if not self.policy.allows(principal, tool, args, context):
            return Decision(False, "policy_denied")
        if meta["risk"] == "high" and not context.get("approval_id"):
            return Decision(False, "approval_missing", needs_approval=True)
        return Decision(True, "allowed")

    async def call(self, principal, tool, args, context, forward):
        request_id = context["request_id"]
        decision = self.authorize(principal, tool, args, context)
        self.audit.write({
            "event": "tool_decision",
            "request_id": request_id,
            "trace_id": context.get("trace_id"),
            "principal": principal,
            "tool": tool,
            "args_hash": hashlib.sha256(json.dumps(args, sort_keys=True).encode()).hexdigest(),
            "policy_version": self.policy.version,
            "decision": decision.reason,
        })
        if not decision.allow:
            return {"error": decision.reason, "needs_approval": decision.needs_approval}

        key = f"{principal['agent_id']}:{tool}"
        bucket = self.buckets.setdefault(key, Bucket(30, 30, 0.5))
        if not bucket.take():
            return {"error": "rate_limited"}

        try:
            result = await asyncio.wait_for(forward(tool, args), timeout=context.get("timeout", 15))
        except asyncio.TimeoutError:
            self.audit.write({"event": "tool_timeout", "request_id": request_id, "tool": tool})
            return {"error": "timeout"}

        safe = self.redactor.clean(result)
        self.audit.write({
            "event": "tool_result",
            "request_id": request_id,
            "tool": tool,
            "result_hash": hashlib.sha256(json.dumps(safe, sort_keys=True).encode()).hexdigest(),
            "status": "ok",
        })
        return safe
```

这段代码省略了身份验证、策略引擎内部、审批流与审计存储。它展示了三个关键点：默认拒绝、工具定义完整性校验、决策与结果都写审计。

## 7. 选型参考

| 方案 | 形态 | 可借鉴的能力 | 注意点 |
| --- | --- | --- | --- |
| IBM ContextForge | 开源 AI Gateway / Registry / Proxy | MCP、A2A、REST 统一入口，RBAC、插件、OTel、限流 | 功能多，部署与运维成本要评估 |
| Docker MCP Gateway / Enterprise Gateway | 商业网关 | 工具白名单、按调用策略、凭据托管、审计到 SIEM | 策略覆盖范围以产品文档为准 |
| 云厂商 Agent Gateway | 托管服务 | 身份、注册表、IAM、内容检查、出口控制 | 与云平台绑定，跨云能力有限 |
| 自研反向代理 | 自建 | 完全可控，易贴合内部策略 | 需要自己承担高可用、协议演进与安全维护 |

选型时先确定三件事：策略写在哪里、执行点在哪里、审计去哪里。三件事没答案，工具再全也落不了地。

## 8. 检查清单

- [ ] 所有工具调用经过统一入口
- [ ] 工具有注册表、负责人、风险等级、定义哈希
- [ ] 默认拒绝未注册工具
- [ ] OAuth 受众校验、`resource` 参数、禁止 token 透传
- [ ] 参数结构校验与业务约束都在网关执行
- [ ] 工具注解按来源区分可信度
- [ ] 限流按主体与工具双维度
- [ ] 超时、熔断、急停动作明确
- [ ] 结果脱敏与注入内容隔离
- [ ] 审计事件能关联 trace、策略版本与审批
- [ ] 网关自身高可用，策略失败时默认拒绝

下一站：[2.3 运行时护栏](/agent-governance/runtime-guardrails)。

## 参考资料

- MCP 授权规范：
  [Authorization 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)
- MCP 安全最佳实践：
  [Security Best Practices](https://modelcontextprotocol.io/docs/2025-11-25/tutorials/security/security_best_practices)
- MCP Tools 安全要求：
  [specification/2025-11-25/server/tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)
- MCP 工具注解：
  [Tool Annotations as Risk Vocabulary](https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/)
- MCP 2026-07-28 传输变化：
  [Key Changes](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- OWASP MCP Security Cheat Sheet：
  [cheatsheetseries.owasp.org](https://cheatsheetseries.owasp.org/cheatsheets/MCP_Security_Cheat_Sheet.html)
- IBM ContextForge：
  [GitHub](https://github.com/IBM/mcp-context-forge/) ·
  [Security features](https://github.com/IBM/mcp-context-forge/blob/main/docs/docs/architecture/security-features.md)
- Docker MCP Gateway：
  [MCP Enterprise Gateway](https://www.docker.com/products/mcp-enterprise-gateway/)
