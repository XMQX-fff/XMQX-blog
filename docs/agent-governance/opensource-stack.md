---
description: Agent 治理开源生态选型：LangGraph 的检查点与中断、LangChain 中间件、Trustcall 的结构化校验、ContextForge 与 Docker MCP Gateway、LangSmith 与 Langfuse 观测、mem0 记忆作用域，以及它们各自不能替代的部分。
---

# 3.2 开源生态选型：从 LangGraph 到专用治理组件

<ArticleMindMap page="opensource-stack" />

## 1. 先划清组件边界

治理需要多种能力，社区里的组件各管一段。选型前先确认每件工具到底解决什么，避免把“能记录”当成“能拦截”，把“能过滤”当成“能授权”。

| 能力 | 可用组件 | 组件实际提供什么 | 不能替代什么 |
| --- | --- | --- | --- |
| 编排与状态 | LangGraph | 图执行、检查点、中断、时间旅行 | 身份、权限、网络隔离 |
| Agent 框架 | LangChain | `create_agent`、中间件、HITL、PII、限流 | 统一策略中心、跨框架网关 |
| 结构化输出 | Trustcall | Schema 校验失败后的补丁式重试 | 权限判断、安全策略 |
| MCP 网关 | ContextForge、Docker MCP Gateway | 统一入口、工具代理、鉴权、限流、观测 | 业务级权限模型 |
| 策略引擎 | OPA、Cedar、OpenFGA | 策略表达与决策 | 执行点、身份、审计存储 |
| 观测 | LangSmith、Langfuse、OTel | trace、评测、成本、反馈 | 防篡改审计、合规证据 |
| 记忆 | mem0 | 作用域、历史、删除 | 角色权限、业务授权 |
| 护栏 | NeMo Guardrails | 输入输出与工具调用检查 | 网络与沙箱硬控制 |

## 2. LangGraph：状态与中断是治理的基础

### 2.1 Checkpointer

LangGraph 的 checkpointer 在每个超步保存图状态，按 `thread_id` 组织。它让三件事成为可能：

- 断点续跑；
- 时间旅行与状态回放；
- 人在回路中断。

治理价值：

- 高危操作前中断，状态不会丢；
- 事故后可以回到某个检查点，查看当时的完整状态；
- 长任务可以暂停几小时甚至几天等审批。

注意：checkpointer 保存的是图状态；工具参数、策略决策、审批理由要单独记录在审计里。

### 2.2 Interrupt

`interrupt()` 在节点内暂停执行，把 JSON 可序列化的载荷交给调用方。恢复时用 `Command(resume=...)`，恢复值成为 `interrupt()` 的返回值。

治理用法：

- 写操作前暂停，等待审批；
- 计划生成后暂停，等待计划校验；
- 跨域委派前暂停，等待数据出口确认。

关键约束：

- 必须有 checkpointer；
- 恢复要用同一个 `thread_id`；
- 被中断的节点恢复时会从头执行，`interrupt()` 之前的副作用要幂等或移到之后；
- 中断载荷不要放密钥与完整个人信息。

### 2.3 LangGraph Auth 的边界

LangGraph 的认证与授权在 LangSmith / Agent Server 部署层提供：

- `@auth.authenticate` 验证凭据，返回用户身份；
- `@auth.on` 按资源与动作做授权，支持 threads、assistants、crons、store 等资源；
- 可以返回过滤条件，限制列表与读取范围。

它解决的是“谁能访问哪个线程、助手、定时任务、存储”，属于平台资源级授权。节点级的工具权限、参数级策略，需要自己在节点、工具包装层或 MCP 网关实现。不要以为开了 LangGraph Auth 就有完整的 Agent 工具治理。

## 3. LangChain：中间件是治理挂载点

LangChain v1 的 `create_agent` 以中间件组织行为。治理常用的内置中间件：

| 中间件 | 治理用途 | 注意点 |
| --- | --- | --- |
| `HumanInTheLoopMiddleware` | 高危工具审批，支持批准、修改、拒绝、直接回复 | 需要 checkpointer；`when` 谓词恢复时要稳定 |
| `PIIMiddleware` | 检测与处理个人信息 | 规则与模型结合，注意误判与性能 |
| `ToolCallLimitMiddleware` | 限制工具调用次数，防止循环与成本失控 | 按工具或全局配置 |
| `ModelCallLimitMiddleware` | 限制模型调用次数 | 与预算控制配合 |
| `ToolRetryMiddleware` | 工具失败重试 | 只对幂等工具启用 |
| `ModelFallbackMiddleware` | 主模型失败时切换 | 切换后的模型能力与策略要重新评估 |
| 自定义 `@wrap_tool_call` | 在工具调用前后做策略、审计、脱敏 | 放在中间件链的前面 |

`@wrap_tool_call` 是最通用的治理挂载点：

```python
from collections.abc import Callable
from langchain.agents.middleware import wrap_tool_call
from langchain.messages import ToolMessage
from langchain.tools.tool_node import ToolCallRequest
from langgraph.types import Command

AGENT_ID = "ops-agent"

@wrap_tool_call
def govern(
    request: ToolCallRequest,
    handler: Callable[[ToolCallRequest], ToolMessage | Command],
) -> ToolMessage | Command:
    call = request.tool_call
    decision = policy.evaluate(
        agent=AGENT_ID,
        tool=call["name"],
        args=call["args"],
    )
    audit.write({
        "tool": call["name"],
        "call_id": call["id"],
        "decision": decision.effect,
        "policy_version": policy.version,
    })
    if decision.effect == "deny":
        return ToolMessage(
            content=f"策略拒绝：{decision.reason}",
            tool_call_id=call["id"],
            status="error",
        )
    return handler(request)
```

真实实现要处理审批、脱敏、超时与异常。这个例子展示的是“策略执行在模型之外、审计与决策同点”。

## 4. Trustcall：结构化输出不等于治理

Trustcall 是社区库，做法是让模型生成 JSON Patch，在 Schema 校验失败时让模型补丁式修复，减少整段重生成。它适合：

- 复杂嵌套 Schema 的抽取；
- 更新已有结构化文档而不丢字段；
- 多工具调用的参数校验与修复。

治理用途：

- 校验计划的结构；
- 校验审计事件的字段；
- 校验策略输入的结构化数据。

它不能替代权限判断、工具白名单、网络隔离。把 Trustcall 放进治理链路，位置应当是“提高结构化数据的可靠性”，不要放在安全边界上。

## 5. MCP 网关：ContextForge 与 Docker MCP Gateway

### 5.1 IBM ContextForge

ContextForge 是 Apache 2.0 的开源 AI Gateway / Registry / Proxy，支持 MCP、A2A、REST/gRPC 的统一入口。公开文档列出的治理相关能力包括：

- 工具、提示词、资源的可见性与 RBAC；
- 全局、团队、个人作用域；
- Token 作用域与权限双层模型；
- 限流、鉴权、重试；
- 插件：PII 过滤、内容审核、密钥检测、SQL 清洗、URL 信誉、OPA 等；
- OpenTelemetry 观测；
- 审计与安全事件日志。

适合需要自建统一 MCP 入口、并且愿意维护一套网关的团队。部署与插件组合需要评估，功能多不等于开箱即用。

### 5.2 Docker MCP Gateway

Docker MCP Gateway 是 MIT 许可的开源组件，把 MCP Server 放进容器运行，提供统一入口、密钥管理、OAuth、工具发现与调用追踪。Docker 另有商业版 MCP Enterprise Gateway / AI Governance，提供按调用的策略、工具范围、凭据托管、审计到 SIEM 等能力。

开源版适合本地开发与容器隔离；企业级策略与审计能力要以商业产品文档为准。

### 5.3 自研网关的底线

无论选哪个，网关至少要具备：

- 工具注册与定义哈希；
- 身份验证与受众校验；
- 工具白名单与参数约束；
- 限流、超时、熔断；
- 结果脱敏；
- 审计事件；
- 默认拒绝与故障关闭。

## 6. 策略引擎：OPA、Cedar、OpenFGA

| 引擎 | 模型 | 适合 | 注意点 |
| --- | --- | --- | --- |
| OPA / Rego | 通用策略即代码 | 跨系统、复杂条件、已有 OPA 基础设施 | Rego 学习曲线，决策性能要评估 |
| Cedar | 授权策略语言 | AWS 生态、细粒度授权、可分析性 | 主要围绕授权，业务规则要另建 |
| OpenFGA | 关系授权（ReBAC） | 文档、项目、层级的关系统授权 | 关系模型设计是主要成本 |

策略引擎只负责“给出决策”。执行点、身份、审计仍要单独建设。选型时优先考虑团队已有能力与可观测性，不要只看语言表达力。

## 7. 观测：LangSmith、Langfuse、OTel

| 工具 | 强项 | 边界 |
| --- | --- | --- |
| LangSmith | LangChain / LangGraph 原生 trace、数据集、离线与在线评测 | 审计证据不可篡改性要靠外部存储 |
| Langfuse | 开源可自托管、trace、评分、成本、提示词管理 | 复杂策略分析要配合数据仓库 |
| OTel Collector | 标准、可扇出、可脱敏、可接任意后端 | 需要自己搭管线与维护 |

推荐组合：

- 应用侧统一用 OTel 语义约定；
- LangSmith 或 Langfuse 做开发与运营视图；
- 审计事件另存到不可变存储；
- SIEM 接收安全事件。

这样换观测厂商时，不用重写埋点。

## 8. 记忆：mem0 的作用与边界

mem0 提供：

- `user_id`、`agent_id`、`app_id`、`run_id` 作用域；
- 按作用域写入、搜索、删除；
- `history()` 返回 ADD / UPDATE / DELETE 事件；
- 组织与项目级成员管理；
- 元数据与过期清理。

边界：

- 它提供的是作用域原语，角色权限要应用层映射；
- 作用域字段不传全，可能查到不该查的记录；
- 删除要覆盖派生数据与链接数据；
- 记忆内容可能含敏感信息，写入前要过滤；
- 记忆污染是 OWASP ASI06 的独立风险，需要来源与可信度标记。

展开见[数据与记忆治理](/agent-governance/data-memory)。

## 9. 护栏：NeMo Guardrails 的工具轨

NeMo Guardrails 的 IORails 引擎提供两类结构化工具轨：

- `tool call validation`：检查模型发出的工具调用，工具名必须在声明集合内，参数必须满足 JSON Schema；
- `tool result validation`：检查应用返回的工具结果，必须关联到之前的调用、工具名一致、内容格式正确。

两条轨都是本地检查，不额外调用模型，失败关闭。注意：内置结构化校验要求 IORails 引擎；`LLMRails` 只支持自定义 Colang 流，`per_tool` 轨在 `LLMRails` 下不会运行。选型时要确认引擎与版本。

护栏适合做工具调用边界的结构校验，无法替代网关的授权、网络控制与沙箱。

## 10. 一套最小开源栈

```text
编排        LangGraph（checkpointer + interrupt）
Agent 框架  LangChain（HITL、PII、调用上限、wrap_tool_call）
MCP 入口    ContextForge 或 Docker MCP Gateway
策略        OPA 或 Cedar（按团队熟悉度）
观测        OTel Collector → Langfuse / LangSmith
审计        对象存储 + 追加日志（独立账号）
记忆        mem0（作用域 + history + 删除）
护栏        NeMo Guardrails（工具轨）或自研规则
```

这套栈能覆盖大部分治理需求，仍需要自己补：

- 身份提供方与工作负载身份；
- 业务权限模型；
- 审批工作流；
- 跨组织信任与合同；
- 审计取证流程。

## 11. 选型检查清单

- [ ] 组件解决的是记录、拦截还是授权
- [ ] 是否有确定性执行点，能否默认拒绝
- [ ] 策略是否可版本化、可测试
- [ ] 审计是否能独立存储、防篡改
- [ ] trace 是否遵循 OTel，能否换后端
- [ ] MCP 网关是否支持定义哈希与参数策略
- [ ] 记忆是否有作用域、历史与删除
- [ ] 护栏是否在模型之外执行
- [ ] 开源许可与商业版边界是否清楚
- [ ] 出问题时能否定位到策略版本与审批人

下一站：[3.3 企业级方案对比](/agent-governance/enterprise-platforms)。

## 参考资料

- LangGraph 检查点：
  [Checkpointers](https://docs.langchain.com/oss/python/langgraph/checkpointers)
- LangGraph 中断：
  [Interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts)
- LangGraph 认证与授权：
  [Authentication & access control](https://docs.langchain.com/langsmith/auth)
- LangChain 人在回路：
  [Human-in-the-loop](https://docs.langchain.com/oss/python/langchain/human-in-the-loop)
- LangChain 预置中间件：
  [Prebuilt middleware](https://docs.langchain.com/oss/python/langchain/middleware/built-in)
- Trustcall：
  [GitHub](https://github.com/hinthornw/trustcall)
- IBM ContextForge：
  [GitHub](https://github.com/IBM/mcp-context-forge/) ·
  [Security features](https://github.com/IBM/mcp-context-forge/blob/main/docs/docs/architecture/security-features.md)
- Docker MCP Gateway：
  [GitHub](https://github.com/docker/mcp-gateway) ·
  [MCP Enterprise Gateway](https://www.docker.com/products/mcp-enterprise-gateway/)
- Langfuse OpenTelemetry：
  [OTEL](https://langfuse.com/integrations/native/opentelemetry)
- mem0 作用域：
  [Entity-Scoped Memory](https://docs.mem0.ai/platform/features/entity-scoped-memory)
- NeMo Guardrails 工具轨：
  [Tool Calling](https://docs.nvidia.com/nemo/guardrails/configure-guardrails/guardrail-catalog/tool-calling)
