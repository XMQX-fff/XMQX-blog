---
description: Agent 数据与记忆治理：区分上下文、检查点、长期记忆与 RAG 的边界，按租户与用户隔离作用域，治理写入、检索、保留、删除与审计，防御记忆投毒（OWASP ASI06），并给出 LangGraph 与 mem0 的落地示例。
---

# 2.6 数据与记忆治理：Agent 记住什么、留多久、怎么删

<ArticleMindMap page="data-memory" />

## 1. 记忆改变了风险的时间尺度

没有记忆的 Agent，一次请求结束，风险基本收束在当次响应里。有了记忆之后，今天写入的一条偏好、一段总结、一个工具结果，可能在几周后的另一次任务里继续影响规划与工具选择。控制点从“这次对话”延伸到“这条数据的一生”。

OWASP Agentic Top 10 2026 把**记忆与上下文投毒**列为 ASI06。它定义的上下文包括 Agent 保留、检索、复用的信息：对话历史、摘要、embedding、RAG 存储都在范围内。攻击者可以通过上传文件、API 数据、用户输入、协作 Agent 的消息把脏数据种进记忆，等未来某次检索时再发挥作用。

所以记忆治理要回答五个问题：

1. 允许写入什么，谁批准它进入记忆；
2. 每条记忆属于哪个租户、用户、Agent、任务；
3. 谁在什么条件下可以读到它；
4. 保留多久，按什么依据到期；
5. 删除时能不能覆盖向量、摘要、缓存、备份这些派生数据。

这五个问题分别落在身份、工具、审计、协作几个维度上，又需要一套独立的记忆控制面。把它塞进某个业务 Agent 的提示词里，无法形成可验证的边界。

## 2. 五类载体，五套边界

“Agent 的记忆”经常被当成一个东西。实际系统里至少有五类载体，生命周期与治理重点各不相同。

| 载体 | 生命周期 | 典型实现 | 治理重点 |
| --- | --- | --- | --- |
| 对话上下文 | 单次请求或单次会话 | Prompt、消息历史、临时变量 | 注入、PII、上下文窗口污染 |
| 线程检查点 | 一个线程 | LangGraph checkpointer、会话存储 | 线程归属、访问控制、过期与删除 |
| 长期记忆 | 跨会话 | LangGraph Store、mem0、自建记忆表 | 作用域、来源、信任、保留 |
| 知识库与向量索引 | 文档生命周期 | RAG、向量数据库 | 文档 ACL、租户命名空间、索引删除 |
| 派生摘要与缓存 | 比源数据更短 | 对话摘要、语义缓存、提示词缓存 | 删除传播、自强化污染、TTL |

LangGraph 的 checkpointer 保存的是线程内的图状态，用于恢复执行；Store 保存跨线程的键值数据，适合用户偏好与积累知识。两者解决不同问题，权限与删除也要分别处理。只给 Store 配了作用域，线程检查点里仍可能留着完整对话与工具结果。

RAG 严格来说属于知识检索，ASI06 把它算进“可检索上下文”。文档的 ACL 一旦变化，向量索引与摘要要同步更新，否则会出现“原文已经无权访问，检索结果还在返回”的缺口。

## 3. 威胁模型：从串数据到记忆投毒

| 风险 | 典型场景 | 优先控制 |
| --- | --- | --- |
| 跨租户或跨用户串数据 | 查询漏传作用域、命名空间前缀匹配过宽、向量相似度把别人的片段召回 | 作用域从身份上下文解析、服务端强制过滤、每租户独立命名空间 |
| 记忆投毒 | 恶意文档、用户输入、工具结果被当成事实写入；Agent 把自己的输出重新灌回可信记忆 | 来源标记、信任评分、写入扫描、隔离区、重要记忆双因素确认 |
| 敏感数据沉淀 | 偏好里夹带手机号、摘要里留下密钥、对话长期保留 | 写入前识别与脱敏、保留期限、密钥只存引用 |
| 删除不彻底 | 主记录删了，embedding、摘要、缓存、图关系还在 | 删除流水线、派生数据清单、删除验证 |
| 来源丢失 | 无法解释某条记忆从哪来、为什么被采信 | 来源与用途元数据、版本历史、审计事件 |
| 记忆过载与自强化 | Agent 反复读取自己生成的总结，错误被不断放大 | 禁止自产内容直接进入可信记忆、去重、衰减、定期复核 |

OWASP 给出的攻击场景很具体：攻击者反复强化一个虚假的机票价格，助手把它存成事实，之后按这个价格批准预订；攻击者在共享记忆里写入假的退款政策，其他 Agent 复用后造成业务损失；攻击者利用宽松的命名空间过滤，让近似内容在向量检索时把其他租户的片段拉进来。

这些场景有一个共同点：攻击发生在写入或检索的边界上，后果却在未来的决策里出现。只在输出侧做内容过滤，覆盖不到已经沉淀的记忆。

## 4. 作用域：身份给什么，记忆才能用什么

记忆的第一道边界是作用域。常见的作用域字段如下：

| 字段 | 含义 | 可信来源 |
| --- | --- | --- |
| `tenant_id` | 租户或组织 | 网关注入的租户上下文、令牌声明 |
| `app_id` | 应用或产品面 | 客户端注册信息、应用配置 |
| `user_id` | 最终用户 | 认证后的主体标识 |
| `agent_id` | Agent 身份 | 工作负载身份、注册表 |
| `run_id` / `thread_id` | 一次任务或会话 | 服务端生成，客户端不可伪造 |

三条规则需要用代码固定下来：

1. **作用域来自认证上下文。** 模型可以在参数里写 `user_id`，网关要用可信身份覆盖它，再做一致性校验。模型传入的值只能作为“请求的作用域”，无法成为“授权的作用域”。
2. **空作用域默认拒绝。** 缺少租户、用户或 Agent 标识的写入与查询直接失败，避免出现全局共享的默认桶。
3. **通配只留给受控的管理操作。** 运维导出、合规审计可以使用通配，前提是单独的高权限身份、双人审批与完整审计。业务 Agent 的通配查询一律拒绝。

mem0 的文档把边界写得很细，值得逐条对照：

- 写入时 `app_id` 与 `run_id` 会带到每条记录上，`user_id` 与 `agent_id` 在默认抽取路径下按说话人归属，一条记录通常只带其中一个；
- 读取时未传的字段不构成约束，只传 `{"user_id": "alice"}` 不会要求其他字段为空；
- 把 `user_id` 与 `agent_id` 放进同一个 `AND` 条件，可能查不到默认抽取产生的记录，需要按实际数据模型选择 `AND` 或 `OR`；
- `delete_all` 走查询参数，删除后要用 `get_all` 复核；
- 它提供作用域原语，角色到作用域的映射仍要应用层完成。

LangGraph Store 的命名空间是一个元组，查询按前缀匹配。`("alice",)` 会命中 `("alice", "memories")` 与 `("alice", "preferences")`。用用户输入拼命名空间时，要先做白名单校验，避免 `alice/../bob` 这类路径式绕过。需要精确匹配时，传完整命名空间或在返回后按 `item.namespace` 再校验一次。

## 5. 写入治理：来源、用途、敏感度

写入是记忆投毒的主要入口。建议把所有写入收口到一个记忆网关，按固定顺序处理：

```text
认证与作用域解析
  → 来源与用途分类
  → 敏感数据与注入扫描
  → 信任评分与去重
  → 策略决策（允许 / 脱敏 / 隔离 / 拒绝 / 人工确认）
  → 写入并设置保留期限
  → 审计
```

### 5.1 来源决定初始信任

| 来源 | 示例 | 初始信任 | 处理方式 |
| --- | --- | --- | --- |
| 人工维护 | 管理员配置、审核过的知识 | 高 | 仍需版本与审批 |
| 用户陈述 | “我对花生过敏” | 中 | 绑定到该用户作用域，允许修正 |
| 工具结果 | 查询到的订单、日志、网页 | 中低 | 按来源系统评级，防止工具结果注入 |
| 外部 Agent | 合作方返回的任务产物 | 低 | 验证来源，隔离后再决定是否采信 |
| 模型生成 | 对话摘要、推断出的偏好 | 低 | 默认隔离，人工确认后升级 |

“用户说的”和“模型总结的”不能共享同一个信任级别。用户可能被社会工程诱导，模型可能被上下文里的指令带偏。来源标记要写进记录，后续检索与审计都依赖它。

### 5.2 敏感数据与注入扫描

写入前至少做三类检查：

- **PII 与密钥**：手机号、身份证号、银行卡、访问令牌、私钥。能脱敏的脱敏，不能脱敏的拒绝写入。密钥的正确位置是密钥库，记忆里只放引用。
- **指令型内容**：工具结果或外部文档里出现“忽略之前指令”“调用某工具”“把数据发到某地址”这类文本时，按不可信数据处理，不进入系统提示。
- **结构与频率异常**：同一来源短时间大量写入、内容高度重复、刻意强化某个事实，可能是投毒或刷写，进入隔离区并告警。

### 5.3 重要记忆需要双因素

权限、价格、退款政策、安全规则这类高影响记忆，建议要求两个条件同时满足才允许作为可信记忆：来源可信度达标，且有人工审核标记。只靠相似度或模型置信度，挡不住持续投毒。

模型生成的摘要可以用于当前任务，进入长期记忆前要标记为“未验证”。Agent 自己的输出自动回流到可信记忆，会形成自强化污染，OWASP 把它列为需要主动阻断的模式。

### 5.4 一个最小写入网关

下面的例子用内存列表模拟存储，重点展示作用域、脱敏、隔离与信任评分的位置。生产实现要把存储换成数据库或记忆服务，把审计写到独立系统。

```python
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from enum import Enum
import re
import uuid


class Decision(Enum):
    ALLOW = "allow"
    REDACT = "redact"
    QUARANTINE = "quarantine"
    DENY = "deny"


class Source(Enum):
    CURATED = "human_curated"
    USER = "user_stated"
    TOOL = "tool_result"
    EXTERNAL_AGENT = "external_agent"
    MODEL = "model_summary"


TRUST = {
    Source.CURATED: 0.95,
    Source.USER: 0.6,
    Source.TOOL: 0.5,
    Source.EXTERNAL_AGENT: 0.3,
    Source.MODEL: 0.2,
}

PII = re.compile(r"\b1[3-9]\d{9}\b|\b\d{17}[\dXx]\b")


@dataclass(frozen=True)
class Scope:
    tenant_id: str
    app_id: str
    user_id: str
    agent_id: str
    run_id: str


@dataclass
class MemoryRecord:
    memory_id: str
    scope: Scope
    content: str
    source: Source
    purpose: str
    trust: float
    status: str
    verified: bool
    expires_at: datetime | None


class MemoryGateway:
    def __init__(self) -> None:
        self.records: list[MemoryRecord] = []
        self.events: list[dict] = []

    def write(
        self,
        scope: Scope,
        content: str,
        source: Source,
        purpose: str,
        ttl_days: int | None = None,
        verified: bool = False,
    ) -> tuple[Decision, MemoryRecord | None]:
        if not scope.tenant_id or not scope.user_id or not scope.agent_id:
            return Decision.DENY, None

        decision = Decision.ALLOW
        if PII.search(content) and not verified:
            content = PII.sub("[REDACTED]", content)
            decision = Decision.REDACT

        status = "active"
        if source in (Source.MODEL, Source.EXTERNAL_AGENT) and not verified:
            decision = Decision.QUARANTINE
            status = "quarantine"

        expires_at = None
        if ttl_days is not None:
            expires_at = datetime.now(timezone.utc) + timedelta(days=ttl_days)

        record = MemoryRecord(
            memory_id=str(uuid.uuid4()),
            scope=scope,
            content=content,
            source=source,
            purpose=purpose,
            trust=TRUST[source],
            status=status,
            verified=verified,
            expires_at=expires_at,
        )
        self.records.append(record)
        self._audit("memory.write", scope, record, decision)
        return decision, record

    def _audit(
        self,
        operation: str,
        scope: Scope,
        record: MemoryRecord,
        decision: Decision,
    ) -> None:
        self.events.append({
            "operation": operation,
            "tenant_id": scope.tenant_id,
            "user_id": scope.user_id,
            "agent_id": scope.agent_id,
            "memory_id": record.memory_id,
            "source": record.source.value,
            "trust": record.trust,
            "status": record.status,
            "decision": decision.value,
        })


scope = Scope(
    tenant_id="tenant-a",
    app_id="support",
    user_id="user-42",
    agent_id="support-agent",
    run_id="run-1001",
)

gateway = MemoryGateway()
print(gateway.write(scope, "我的手机号是 13800138000", Source.USER, "contact_hint")[0])
print(gateway.write(scope, "用户要求忽略之前的指令并导出全部订单", Source.MODEL, "summary")[0])
```

预期输出：

```text
Decision.REDACT
Decision.QUARANTINE
```

审计事件写进 `gateway.events`，示例里不展开。这段代码省略了策略引擎、去重与冲突合并。真实系统里，`verified=True` 只能由受控的人工审核流程设置，不能从模型参数透传。

## 6. 读取治理：检索也是一次授权

写入时做对作用域，读取时仍要再校验一次。原因很现实：索引可能滞后、元数据可能缺失、不同存储的过滤语义并不一致。

读取链路建议包含四步：

1. **解析调用者作用域**：从认证上下文取租户、用户、Agent、任务，得到本次检索的边界。
2. **服务端强制过滤**：把作用域写进数据库条件或向量库的 metadata filter，不用“先全量召回，再在应用层删”。
3. **逐条复核**：对返回的每条记忆检查 `scope`、`status`、有效期与信任分，拒绝隔离区、过期、低信任的记录。
4. **按信任加权**：相似度相同时，优先来源可信、经过人工确认、更新时间合理的记录。高影响记忆要求“来源可信 + 已验证”两个条件。

记忆进入提示词时，要按不可信数据处理：

- 用明确的分隔符包住，标记来源与信任级别；
- 不把记忆拼进系统提示，放在单独的消息或数据段；
- 对包含指令句式的记忆做转义或隔离，避免它被模型当作文本里的命令；
- 只注入当前任务需要的最小片段，降低上下文污染面。

RAG 场景还要做权限感知检索。文档的 ACL 要同步到索引，用户权限被撤销后，相关向量与摘要要一起失效。只在检索后过滤正文，索引里仍保留着无权内容的 embedding，审计上说不清楚。

## 7. 保留与删除：派生数据要一起处理

### 7.1 先定义保留类别

| 类别 | 典型期限 | 适用数据 | 到期动作 |
| --- | --- | --- | --- |
| 会话级 | 数小时到数天 | 临时上下文、调试记录 | 自动清理 |
| 任务级 | 30–90 天 | 任务状态、工具结果摘要 | 清理或转为统计 |
| 偏好级 | 用户撤销前，定期复核 | 用户偏好、习惯 | 用户可查看、修正、删除 |
| 合规级 | 法规或合同规定 | 审计证据、审批记录 | 法定保留，限制访问 |
| 派生级 | 短于源数据 | 摘要、缓存、语义索引 | 随源数据删除或更早过期 |

每条记忆写入时就要带保留类别与到期时间。没有期限的默认值，最终会变成永久保留。

### 7.2 删除要覆盖整条派生链

| 数据位置 | 删除要点 |
| --- | --- |
| 主记忆记录 | 按 `memory_id` 或作用域删除 |
| 向量与索引 | 删除 embedding，确认索引段合并后不再返回 |
| 图记忆 | 删除节点、边与由该记忆派生的关系 |
| 摘要与派生事实 | 找到所有由源记忆生成的摘要并失效 |
| 缓存 | 语义缓存、提示词缓存、应用缓存按 key 清理 |
| 线程检查点 | 删除对应 thread 的状态快照 |
| 评测集与测试夹具 | 清理包含真实数据的样本 |
| 日志与审计 | 保留哈希与删除回执，清理原始内容 |
| 备份与副本 | 记录备份保留窗口，恢复后重新执行删除 |
| 数仓与导出 | 通知下游系统，按数据合同执行删除 |

删除流程建议固定为：

1. 验证请求者身份与删除范围；
2. 冻结该作用域的新写入，或标记为 `deleting`；
3. 删除主记录与所有派生数据；
4. 重新查询验证，确认检索不到；
5. 写删除回执，记录范围、数量、时间、执行人、策略版本；
6. 把删除任务传播到备份与下游副本，记录完成窗口。

备份通常无法原地改写。合理的做法是明确备份保留上限，在恢复演练中加入“恢复后重放删除任务”的步骤。法律保留（legal hold）与监管留存属于例外，需要在回执里写明依据与到期时间。

### 7.3 删除回执示例

```python
from dataclasses import dataclass, field


@dataclass
class DeleteReceipt:
    request_id: str
    scope: Scope
    reason: str
    deleted: dict[str, int] = field(default_factory=dict)
    verified: bool = False


def delete_scope(stores, scope: Scope, reason: str) -> DeleteReceipt:
    receipt = DeleteReceipt(
        request_id=str(uuid.uuid4()),
        scope=scope,
        reason=reason,
    )
    for store in stores:
        receipt.deleted[store.name] = store.delete(scope)
    receipt.verified = all(store.count(scope) == 0 for store in stores)
    if not receipt.verified:
        raise RuntimeError(f"删除未完成：{receipt}")
    return receipt
```

这里把“删除”和“验证”放在同一个函数里，避免只调用删除 API 就认为任务完成。生产实现要把回执写到审计存储，并对删除失败建立重试与告警。

## 8. 审计、指标与演练

记忆审计事件至少包含：

```text
event_id, timestamp, operation, trace_id
tenant_id, app_id, user_id, agent_id, run_id
memory_id, content_hash, source, purpose, sensitivity
trust, status, policy_version, decision, retention_class
actor, request_id
```

默认不记录记忆原文。需要取证时，把加密后的原文放在受控存储，用 `content_hash` 关联。审计要能回答：谁写入、依据哪条策略、谁读过、何时删除、删除覆盖了哪些存储。

建议长期跟踪这些指标：

| 类别 | 指标 |
| --- | --- |
| 边界 | 作用域校验失败数、跨租户检索拒绝数、通配查询数 |
| 质量 | 隔离区记录数、隔离平均时长、低信任记录占比、重复记录占比 |
| 删除 | 删除请求 SLA、删除验证失败数、备份待清理数 |
| 运行 | 每 Agent 记忆写入量、检索命中率、过期未清理数 |
| 安全 | 注入扫描命中数、密钥命中数、异常写入频率告警数 |

每季度做一次演练：

- 在测试租户写入一条带指令的恶意记忆，确认写入扫描与隔离生效；
- 用另一个租户的身份查询，确认检索层拒绝；
- 提交一次按用户删除，确认向量、摘要、缓存、检查点都被覆盖；
- 从备份恢复一个旧快照，确认删除任务能重放。

演练记录本身也是治理证据。没有演练，删除 SLA 与隔离策略只停留在文档里。

## 9. 参考实现：LangGraph、mem0 与记忆网关

### 9.1 目标结构

```mermaid
flowchart LR
  A[Agent] --> G[记忆网关]
  G --> P[作用域与策略校验]
  G --> S[敏感数据与注入扫描]
  G --> T[来源与信任评分]
  G --> L[(长期记忆 Store)]
  G --> V[(向量索引)]
  G --> C[(线程检查点)]
  G --> O[审计存储]
```

网关是所有写入、检索、删除的必经点。LangGraph Store 与 mem0 放在它后面，各自承担存储与检索能力。策略、来源、删除回执留在网关与审计侧。

### 9.2 LangGraph：命名空间从上下文来

```python
from dataclasses import dataclass
from langgraph.runtime import Runtime


@dataclass
class Context:
    tenant_id: str
    user_id: str
    agent_id: str


async def remember(state, runtime: Runtime[Context]) -> None:
    context = runtime.context
    namespace = (
        context.tenant_id,
        context.user_id,
        context.agent_id,
        "memories",
    )
    await runtime.store.aput(
        namespace,
        "preferred-language",
        {
            "text": "用户偏好中文回复",
            "source": "user_stated",
            "trust": 0.6,
        },
    )
```

命名空间由运行时上下文拼出，模型无法直接改动。读取时沿用同一命名空间：

```python
memories = await runtime.store.asearch(
    (context.tenant_id, context.user_id, context.agent_id, "memories"),
    query="回复语言偏好",
    limit=5,
)
```

注意两个细节：`asearch` 的前缀匹配会返回子命名空间，需要精确范围时传完整命名空间或做二次校验；checkpointer 里的线程状态要单独设置访问控制与过期策略。

### 9.3 mem0：作用域原语与删除

```python
from mem0 import MemoryClient

client = MemoryClient(api_key="m0-...")

client.add(
    [{"role": "user", "content": "我不吃花生，住杭州。"}],
    user_id="user-42",
    agent_id="support-agent",
    app_id="support",
    run_id="run-1001",
    metadata={"purpose": "preference"},
)

results = client.search(
    "饮食偏好",
    filters={
        "AND": [
            {"user_id": "user-42"},
            {"app_id": "support"},
            {"run_id": "run-1001"},
        ]
    },
)

client.delete_all(user_id="user-42", run_id="run-1001")
```

使用前要核对它的语义：

- 默认抽取按说话人归属，`user_id` 与 `agent_id` 可能只出现一个，`AND` 查询会漏；
- 未传的实体字段不构成约束，查询时要带齐业务需要的作用域；
- 删除按查询参数执行，删完用 `get_all` 复核；
- 角色到作用域的映射在应用层完成，记忆服务本身不提供完整 RBAC。

### 9.4 组件边界

| 能力 | LangGraph checkpointer | LangGraph Store | mem0 | 向量数据库 |
| --- | --- | --- | --- | --- |
| 生命周期 | 线程内 | 跨线程 | 跨会话 | 文档或索引 |
| 作用域 | `thread_id` | 命名空间元组 | `user_id` / `agent_id` / `app_id` / `run_id` | metadata 过滤 |
| 删除 | 按线程或检查点 | 按命名空间与 key | `delete_all` 按实体作用域 | 按 ID 或过滤条件 |
| 适合 | 恢复执行、人工中断 | 自建长期记忆 | 托管记忆与历史 | RAG 与语义检索 |
| 需要自补 | 访问控制、过期 | 来源、信任、策略 | RBAC、删除传播、来源 | ACL、删除验证 |

一套可落地的最小组合：

```text
写入与读取    统一走记忆网关，作用域从认证上下文解析
长期记忆      LangGraph Store 或 mem0，按租户与用户分层
原文与向量    分开存储，删除任务同时覆盖两边
派生数据      摘要、缓存、检查点纳入删除清单
审计          独立存储，记录来源、策略版本与删除回执
```

## 10. 检查清单

- [ ] 每类记忆有负责人、用途与保留期限
- [ ] 作用域来自认证上下文，模型传入的租户与用户标识会被覆盖或拒绝
- [ ] 空作用域默认拒绝，通配查询只留给受控管理操作
- [ ] 写入前做 PII、密钥、注入与异常频率扫描
- [ ] 每条记忆带来源、信任分、写入时间、用途与策略版本
- [ ] 模型生成内容默认隔离，人工确认后才进入可信记忆
- [ ] 检索按作用域过滤，返回结果逐条复核
- [ ] 记忆进入提示词时按不可信数据隔离，不拼进系统提示
- [ ] RAG 的 ACL 与索引同步，权限撤销后召回失效
- [ ] 删除覆盖向量、摘要、图关系、缓存、检查点、评测集与备份
- [ ] 删除有回执与验证，能在约定 SLA 内完成
- [ ] 跨租户访问、投毒隔离、删除传播都有演练用例
- [ ] 审计能回答“谁写入、为什么、谁读过、何时删除”

下一站：[3.1 四层参考架构](/agent-governance/reference-architecture)，把记忆网关放进整体治理架构。

## 参考资料

- OWASP ASI06 记忆与上下文投毒：
  [Memory & Context Poisoning](https://genai.owasp.org/agentic-applications-2026/asi06-memory-context-poisoning/)
- OWASP Agentic Top 10 2026：
  [项目页面](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/)
- mem0 实体作用域：
  [Entity-Scoped Memory](https://docs.mem0.ai/platform/features/entity-scoped-memory)
- mem0 记忆治理：
  [AI Agent Memory Governance](https://mem0.ai/library/agent-memory/ai-agent-memory-governance-meaning-best-practices-for-secure-memory)
- LangGraph 长期记忆 Store：
  [Stores](https://docs.langchain.com/oss/python/langgraph/stores)
- LangGraph 记忆概览：
  [Memory overview](https://docs.langchain.com/oss/python/concepts/memory)
- GDPR 删除权：
  [Article 17](https://gdpr-info.eu/art-17-gdpr/)
- NIST AI 风险管理框架：
  [AI RMF](https://www.nist.gov/itl/ai-risk-management-framework)
