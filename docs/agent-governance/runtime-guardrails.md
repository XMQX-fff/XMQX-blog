---
description: Agent 运行时护栏设计：输入、规划、动作、输出四类护栏的放置位置与实现方式，熔断触发条件，人在回路的审批疲劳问题，以及 LangGraph 与 LangChain 的可运行示例。
---

# 2.3 运行时护栏：在不打断体验的前提下守住底线

<ArticleMindMap page="runtime-guardrails" />

## 1. 护栏在循环里的位置

一个工具型 Agent 的典型循环是：

```text
用户输入 → 模型规划 → 选择工具 → 执行工具 → 观察结果 → 继续规划 → ... → 输出
```

护栏可以放在五个位置：

| 位置 | 护栏类型 | 主要作用 |
| --- | --- | --- |
| 模型调用前 | 输入护栏 | 拦截注入、敏感数据、越权意图 |
| 计划生成后 | 规划护栏 | 校验步骤、工具组合、预算 |
| 工具调用前 | 动作护栏 | 权限、参数、人工审批 |
| 工具返回后 | 结果护栏 | 脱敏、注入隔离、Schema 校验 |
| 最终输出前 | 输出护栏 | 合规、引用、格式、敏感信息 |

放置位置决定护栏能看到什么。输入护栏看不到模型后来生成的计划；动作护栏看得到具体参数，却不知道这个动作在整体计划里的作用。高风险场景需要多处配合。

## 2. 四类护栏

### 2.1 输入护栏

输入护栏处理进入模型的内容：

- 提示注入与越狱模式；
- 个人信息与密钥；
- 与业务无关的敏感主题；
- 超长输入与上下文挤占；
- 文件与图片的类型、大小、恶意内容。

实现方式分三类：

| 方式 | 优点 | 局限 |
| --- | --- | --- |
| 规则与正则 | 快、确定性、可解释 | 覆盖有限，易绕过 |
| 分类模型 | 语义理解强 | 有误判，成本与延迟更高 |
| 组合策略 | 规则兜底 + 模型补充 | 需要调参与评测 |

输入护栏的输出应当是“通过 / 拦截 / 改写 / 转人工”，不要只给一个分数。下游需要可执行的决策。

### 2.2 规划护栏

规划护栏检查模型生成的计划，通常发生在计划显式化之后，或者工具调用序列的前几步。

可检查的项：

- 计划中的工具是否都在白名单内；
- 工具组合是否触发禁止模式，例如“先读敏感数据，再调用外部网络”；
- 步骤数是否超过上限；
- 预计成本与 token 是否超预算；
- 是否存在循环或重复调用；
- 是否缺少必要的确认步骤；
- 计划目标与用户原始意图是否一致。

规划护栏最难的地方是“计划”未必显式存在。很多 Agent 边想边做，没有单独的计划对象。工程上有两种做法：

1. **强制计划**：在系统提示或图结构里要求先输出结构化计划，再执行；
2. **增量检查**：不要求完整计划，在每次工具调用前检查当前调用与历史序列。

强制计划更可控，会增加延迟与提示复杂度。增量检查更贴合现有 Agent，能看到的全局信息更少。研究界的 Soteria 采用“先生成计划，再用形式化方法验证，再执行”的路线；LeanGuard、VEPA 则把策略写成形式化规则，在工具调用边界做确定性判定。这些工作展示了可行性，生产落地仍要评估规约编写成本与覆盖范围。

### 2.3 动作护栏

动作护栏是最后一道能阻止副作用的关口。它至少要检查：

- 身份与权限；
- 工具是否允许；
- 参数是否满足约束；
- 是否需要人工审批；
- 是否需要 dry-run；
- 是否有回滚方案；
- 是否处于冻结或熔断状态。

动作护栏要放在模型之外。NIST 原则第七条把“策略与推理分离”单列，理由是 LLM 把数据与指令放在同一个 token 流里处理，提示注入可以影响推理，却改不了外部策略执行点。护栏如果只是系统提示里的一句“不要执行危险操作”，不构成硬保证。

### 2.4 输出护栏

输出护栏处理最终返回给用户或下游系统的内容：

- 敏感信息与个人信息；
- 未经授权的内部数据；
- 引用缺失或引用造假；
- 结构化输出 Schema；
- 有害内容与合规风险；
- 与工具结果不一致的陈述。

输出护栏不能替代动作护栏。一个 Agent 已经删了数据，输出护栏只能决定怎么措辞，无法恢复数据。

## 3. 熔断：什么时候必须叫停

熔断的目标是在不可逆后果发生前停止执行。触发条件要可观测、可复现。

| 触发条件 | 示例阈值 | 建议动作 |
| --- | --- | --- |
| 重复失败 | 同一工具连续 3 次失败 | 停止重试，转人工或结束任务 |
| 步骤超限 | 单任务超过 30 步 | 冻结线程，要求复核 |
| 预算耗尽 | token 或费用超过任务预算 | 终止，返回已得结果 |
| 循环调用 | 相同工具与参数重复 5 次 | 判定循环，强制结束 |
| 高危动作 | 删除、转账、权限变更 | 无审批直接拒绝 |
| 异常外联 | 访问未登记域名或内部地址 | 阻断并告警 |
| 数据外带模式 | 读敏感数据后调用外部发送工具 | 阻断组合，转人工 |
| 风险分数 | 注入检测或异常行为分数超阈值 | 降级为只读或转人工 |
| 人工急停 | 值班人触发 | 冻结线程、撤销短期凭据 |

阈值必须按业务校准。上面只是起点，不能直接照搬。阈值太低会造成大量误拦，团队最后会把护栏关掉；阈值太高等于没有。

熔断动作要区分粒度：

- **单次调用**：拒绝这一次，允许 Agent 换路径；
- **单任务**：冻结当前线程，等待人工；
- **单 Agent**：停用 Agent，撤销凭据；
- **全局**：关闭某类工具或某个 Server。

## 4. 人在回路：避免审批疲劳

人在回路（HITL）是最有效的高危动作控制之一，也最容易失效。失效方式很具体：审批弹窗太多，操作员形成条件反射，看到就点通过。

NIST 原则第五条专门提醒“同意疲劳”：当人工升级频繁到一定程度，审批会变成习惯性动作，失去风险判断的意义。

设计要点：

- **按风险路由**：只把高危、不可逆、跨域、异常的动作转人工；
- **给足上下文**：展示工具、参数、影响范围、历史、策略命中原因；
- **提供结构化决策**：批准、修改参数、拒绝并说明、转交他人；
- **设置超时**：超时默认拒绝，不能默认通过；
- **双人复核**：不可逆操作要求两人独立批准；
- **批量与逐条结合**：低风险批量确认，高风险逐条；
- **记录审批理由**：审批本身也要审计。

LangChain 的 `HumanInTheLoopMiddleware` 提供四种决策：`approve`、`edit`、`reject`、`respond`。其中 `respond` 用于“工具本来就是问人”的场景，不适合用来拒绝有副作用的工具，因为它的消息会被当作成功的工具结果。

一个按参数条件触发审批的例子：

```python
from langchain.agents import create_agent
from langchain.agents.middleware import HumanInTheLoopMiddleware, ToolCallRequest
from langgraph.checkpoint.memory import InMemorySaver

def writes_outside_workspace(request: ToolCallRequest) -> bool:
    path = request.tool_call["args"].get("path", "")
    return not path.startswith("/workspace/")

def is_write_query(request: ToolCallRequest) -> bool:
    query = request.tool_call["args"].get("query", "")
    return not query.lstrip().upper().startswith("SELECT")

agent = create_agent(
    model="claude-sonnet-4-6",
    tools=[write_file, execute_sql, read_data],
    middleware=[
        HumanInTheLoopMiddleware(
            interrupt_on={
                "write_file": {
                    "allowed_decisions": ["approve", "edit", "reject"],
                    "when": writes_outside_workspace,
                },
                "execute_sql": {
                    "allowed_decisions": ["approve", "reject"],
                    "when": is_write_query,
                },
                "read_data": False,
            },
        ),
    ],
    checkpointer=InMemorySaver(),
)
```

`when` 谓词在恢复时会再次执行，必须对同一次调用返回稳定结果。官方文档明确：如果恢复时谓词返回 `False`，工具会直接执行，审批人的拒绝会被忽略。

## 5. 用 LangGraph 中断做自定义审批

需要更细的控制时，可以直接在节点里调用 `interrupt()`：

```python
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

class State(TypedDict):
    action: dict
    approved: bool

def propose(state: State):
    return {"action": {"tool": "rollback_service", "service": "checkout"}}

def approval(state: State):
    decision = interrupt({
        "question": "是否执行回滚？",
        "action": state["action"],
        "risk": "high",
    })
    return {"approved": decision.get("approve", False)}

def execute(state: State):
    if not state["approved"]:
        return {"action": {**state["action"], "status": "rejected"}}
    return {"action": {**state["action"], "status": "executed"}}

builder = StateGraph(State)
builder.add_node("propose", propose)
builder.add_node("approval", approval)
builder.add_node("execute", execute)
builder.add_edge(START, "propose")
builder.add_edge("propose", "approval")
builder.add_edge("approval", "execute")
builder.add_edge("execute", END)

graph = builder.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "rollback-1"}}
graph.invoke({}, config=config)
graph.invoke(Command(resume={"approve": True}), config=config)
```

关键点：

- 必须有 checkpointer，否则中断状态无法恢复；
- 同一个 `thread_id` 才能恢复同一线程；
- 恢复时被中断的节点会从头执行，`interrupt()` 之前的代码会再次运行，副作用要放在中断之后；
- 审批结果要写审计，不能只存在图状态里。

## 6. 护栏的组合顺序

推荐的执行顺序：

```text
输入护栏
  → 模型
  → 规划护栏
  → 动作护栏（权限、参数、审批）
  → 工具
  → 结果护栏（脱敏、注入隔离、Schema）
  → 模型
  → 输出护栏
```

顺序有两层含义：

- 便宜的确定性检查放在前面，减少后续开销；
- 硬控制放在副作用之前，软控制放在之后。

不要让模型决定是否跳过护栏。护栏的启用与顺序由运行时配置决定，Agent 只能请求，不能关闭。

## 7. 评测与灰度

护栏上线前要有评测集：

- 正常请求的通过率；
- 已知攻击样本的拦截率；
- 误拦率与人工复核成本；
- 延迟增加；
- 对不同模型、不同提示词的稳定性；
- 绕过尝试的成功率。

上线时灰度：

1. 影子模式：只记录不拦截，观察会拦掉什么；
2. 告警模式：拦截但通知，允许人工覆盖；
3. 强制模式：按风险等级逐步启用；
4. 红队复测：定期用新攻击样本验证。

护栏规则要版本化，和模型版本、提示词版本一起记录在审计里。

## 8. 检查清单

- [ ] 输入、规划、动作、输出四类护栏都有明确归属
- [ ] 动作护栏在模型之外，不依赖提示词
- [ ] 高危动作默认拒绝或默认审批
- [ ] 审批展示足够上下文，超时默认拒绝
- [ ] 熔断阈值按业务校准，有分级动作
- [ ] 急停能冻结线程并撤销凭据
- [ ] 护栏有影子、告警、强制三种运行模式
- [ ] 护栏规则与阈值有版本号
- [ ] 有攻击样本评测集与定期红队
- [ ] 审批与拦截都有审计

下一站：[2.4 全链路审计](/agent-governance/audit-traceability)。

## 参考资料

- NIST Agent 身份设计原则（策略与推理分离、人在回路、确定性决策）：
  [Design Tenets](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems)
- LangChain 人在回路：
  [Human-in-the-loop](https://docs.langchain.com/oss/python/langchain/human-in-the-loop)
- LangGraph 中断：
  [Interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts)
- LangGraph Checkpointer：
  [Checkpointers](https://docs.langchain.com/oss/python/langgraph/checkpointers)
- NVIDIA NeMo Guardrails 工具护栏：
  [Tool Calling](https://docs.nvidia.com/nemo/guardrails/configure-guardrails/guardrail-catalog/tool-calling)
- MCP 工具注解的边界：
  [Tool Annotations as Risk Vocabulary](https://blog.modelcontextprotocol.io/posts/2026-03-16-tool-annotations/)
- Soteria 论文：
  [Formally Verified Planning with Runtime Enforcement](https://arxiv.org/abs/2611.17880v1)
- LeanGuard 论文：
  [Lean-Verified Guardrails for Tool-Using Agents](https://arxiv.org/abs/2611.02332)
