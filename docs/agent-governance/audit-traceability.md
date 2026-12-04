---
description: Agent 全链路审计：审计事件的核心字段、OpenTelemetry GenAI 语义约定、LangSmith 与 Langfuse 的接入方式、防篡改证据链，以及如何从一次事故还原完整决策过程。
---

# 2.4 全链路审计：构建可追溯的 Agent 决策链

<ArticleMindMap page="audit-traceability" />

## 1. 审计要回答什么

一次 Agent 行为结束后，审计至少要能回答五个问题：

1. 谁发起的，代表谁；
2. 当时看到了什么上下文；
3. 为什么选择这个动作；
4. 执行了什么，结果是什么；
5. 谁批准或拦截了它。

“看到了什么”和“为什么”最容易缺。模型调用日志往往只记输入输出，工具日志只记参数结果，两者没有用同一个 trace 串起来。事故复盘时只能拼图。

## 2. 三层日志

| 层 | 内容 | 主要读者 | 保留建议 |
| --- | --- | --- | --- |
| 业务审计 | 谁在什么时间对什么资源做了什么，结果如何 | 业务、合规、审计 | 长期，按法规 |
| Agent trace | 计划、模型调用、工具调用、委派、审批 | 工程、SRE | 中期，可采样 |
| 安全事件 | 鉴权失败、策略拒绝、异常外联、注入告警 | 安全运营 | 中长期，全量 |

三层共用 `trace_id` 与 `agent_id`，但存储与访问权限可以不同。业务审计给合规看，trace 给工程看，安全事件进 SIEM。

## 3. 核心字段

下面是一份与厂商无关的审计事件 schema。字段名是自定义的，用来说明需要哪些信息。

| 字段 | 说明 | 是否敏感 |
| --- | --- | --- |
| `event_id` | 事件唯一 ID | 否 |
| `event_type` | decision / tool_call / approval / error | 否 |
| `timestamp` | 带时区时间 | 否 |
| `trace_id` / `span_id` / `parent_span_id` | 链路关联 | 否 |
| `agent_id` / `agent_version` | Agent 身份与版本 | 否 |
| `principal` | 发起人，用户或上游 Agent | 可能 |
| `delegation_chain` | 委托链，每一跳的身份与 scope | 可能 |
| `tenant_id` | 租户 | 可能 |
| `thread_id` / `run_id` / `task_id` | 会话与任务 | 否 |
| `model` / `prompt_version` | 模型与提示词版本 | 否 |
| `plan` / `reasoning_summary` | 计划或决策摘要 | 可能 |
| `tool_name` / `server_id` | 工具与来源 | 否 |
| `arguments_hash` | 参数哈希 | 否 |
| `arguments_redacted` | 脱敏后的参数 | 可能 |
| `policy_id` / `policy_version` | 命中的策略 | 否 |
| `decision` | allow / deny / require_approval | 否 |
| `decision_reason` | 规则或原因码 | 否 |
| `approval` | 审批人、时间、结果、理由 | 可能 |
| `result_hash` | 结果哈希 | 否 |
| `result_summary` | 脱敏摘要 | 可能 |
| `data_classification` | 数据分类 | 否 |
| `egress_destination` | 出口目标 | 可能 |
| `duration_ms` | 耗时 | 否 |
| `error_code` | 错误码 | 否 |

关于“思考过程”，需要谨慎。多数模型 API 不返回原始思维链，部分产品即使返回也不建议长期保存：里面可能包含个人信息、密钥片段、内部推理策略，且难以验证真伪。可落地的是保存：

- 结构化计划；
- 决策摘要或理由码；
- 模型可见的上下文哈希；
- 工具调用序列；
- 策略命中与审批记录。

这些信息足以复盘“为什么走了这条路”，同时避免把不可控的原始推理全文沉淀成新的风险源。

## 4. 用 OpenTelemetry 串起调用链

OpenTelemetry 的 GenAI 语义约定已经覆盖 Agent 与工具调用。写作时这些约定仍处于 Development 状态，属性名可能变化，接入时要锁定版本。

关键 span 与属性：

| 操作 | `gen_ai.operation.name` | 关键属性 |
| --- | --- | --- |
| Agent 调用 | `invoke_agent` | `gen_ai.agent.id`、`gen_ai.agent.name`、`gen_ai.provider.name` |
| 工作流 | `invoke_workflow` | `gen_ai.agent.name` |
| 计划 | `plan` | `gen_ai.agent.name` |
| 工具执行 | `execute_tool` | `gen_ai.tool.name`、`gen_ai.tool.call.id` |
| 模型推理 | `chat` | `gen_ai.request.model` |
| Agent 间转移 | `execute_tool` + transfer 属性 | `gen_ai.transfer.mode`、`gen_ai.transfer.target.name` |

一个最小的 span 示例：

```python
from opentelemetry import trace

tracer = trace.get_tracer("agent.governance")

def call_tool(tool_name: str, call_id: str, fn):
    with tracer.start_as_current_span(f"execute_tool {tool_name}") as span:
        span.set_attribute("gen_ai.operation.name", "execute_tool")
        span.set_attribute("gen_ai.tool.name", tool_name)
        span.set_attribute("gen_ai.tool.call.id", call_id)
        span.set_attribute("governance.policy.version", "2026-11-01.3")
        try:
            result = fn()
            span.set_attribute("governance.decision", "allow")
            return result
        except Exception as exc:
            span.record_exception(exc)
            span.set_attribute("governance.decision", "error")
            raise
```

`governance.*` 是自定义命名空间，不要冒充标准属性。标准属性用于跨工具关联，自定义属性用于治理决策。

跨 MCP Server 与 A2A Agent 传播时，用 W3C Trace Context 的 `traceparent` 与 `tracestate`。MCP 的请求头、A2A 的 HTTP 头都可以承载。接收方要验证来源，不要盲目信任外部传入的 trace 信息。

## 5. 工具接入

### 5.1 LangSmith

LangSmith 提供 trace、数据集、离线与在线评测。它支持 OpenTelemetry 接入：OTLP 基地址是 LangSmith API 地址加 `/otel`，LangChain / LangGraph 可以通过 `LANGSMITH_OTEL_ENABLED=true` 打开。非 LangChain 应用可以用标准 OTel 客户端发送。

审计用途：

- 查看每次运行的完整步骤；
- 把失败 trace 加入数据集做回归；
- 在线 evaluator 监控安全与质量；
- 关联实验与提示词版本。

LangSmith 是观测与评测平台，审计证据的不可篡改性要靠独立存储与访问控制补足。

### 5.2 Langfuse

Langfuse 可以作为 OpenTelemetry 后端接收 trace，OTLP 端点是 `/api/public/otel`，支持 HTTP/JSON 与 HTTP/protobuf，gRPC 暂不支持。它的数据模型把 trace、observation、score 分开，适合做成本、延迟、质量与人工反馈分析。

审计用途：

- 按用户、会话、标签过滤；
- 记录人工评分与评审意见；
- 对比不同版本的表现；
- 导出到数据仓库做长期分析。

### 5.3 OTel Collector

生产环境通常加一层 Collector：

```text
Agent / MCP Gateway / A2A Server
    → OTel SDK
    → OTel Collector
        ├── LangSmith
        ├── Langfuse
        ├── SIEM
        └── 对象存储（长期证据）
```

Collector 负责批处理、脱敏、采样、扇出。敏感字段在 Collector 层统一处理，避免每个服务各写一套。

## 6. 防篡改与保留

NIST 原则第十条要求不可篡改证据：日志基础设施独立于 Agent，追加写入，能支撑取证。

落地方式：

- Agent 运行环境只有写审计的权限，没有改删权限；
- 审计存储用对象锁、WORM 或追加日志；
- 每条事件带哈希，按批次做链式哈希或签名；
- 密钥与审计存储分离；
- 访问审计日志本身也要留痕；
- 定期做完整性校验；
- 保留期限按法规与业务确定，到期删除也要有记录。

不要把审计日志和业务数据库放在同一个可写账号下。Agent 一旦被攻破，攻击者会先删日志。

## 7. 采样策略

全量记录成本高，采样又会丢证据。建议按风险分层：

| 数据类型 | 采样策略 |
| --- | --- |
| 高危工具调用、审批、拒绝、异常 | 全量 |
| 生产环境写操作 | 全量 |
| 普通读操作 | 按比例采样，保留聚合指标 |
| 开发与测试 | 可高比例采样 |
| 模型输入输出全文 | 默认不长期保存，保存哈希与脱敏摘要 |

采样决策要记录在事件里，避免事后误以为“没有事件等于没有发生”。

## 8. 从事故还原决策链

一个可复用的查询顺序：

1. 用 `trace_id` 拉出全部 span；
2. 找到 `invoke_agent` 根 span，确认 Agent 身份与版本；
3. 找到 `plan` 或计划事件，确认目标与步骤；
4. 按时间顺序列出 `execute_tool`，看工具、参数哈希、策略决策；
5. 找到审批事件，确认谁在什么信息下批准；
6. 找到结果与后续模型调用，确认 Agent 是否根据结果改变计划；
7. 对照策略版本，确认当时规则是否允许；
8. 对照数据分类与出口，确认是否发生外带。

如果第 3 步缺失，复盘会退化成“模型调用了这些工具”，无法解释路径。计划与决策摘要的采集要在 Agent 设计阶段就加进去。

## 9. 检查清单

- [ ] 业务审计、trace、安全事件三层分开
- [ ] 所有事件有 `trace_id`、`agent_id`、`policy_version`
- [ ] 记录计划或决策摘要，不依赖原始思维链
- [ ] 工具参数与结果有哈希与脱敏摘要
- [ ] 审批记录包含审批人、理由、上下文
- [ ] OTel GenAI 属性版本锁定
- [ ] 跨 MCP / A2A 传播 trace context
- [ ] 审计存储独立、追加写入、可校验
- [ ] 采样策略按风险分层并记录
- [ ] 有从 trace 还原决策链的 runbook
- [ ] 日志中不出现密钥与完整个人信息

下一站：[2.5 A2A 跨 Agent 治理](/agent-governance/a2a-trust)。

## 参考资料

- OpenTelemetry GenAI Agent Spans：
  [gen-ai-agent-spans](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-agent-spans.md)
- OpenTelemetry GenAI Spans：
  [gen-ai-spans](https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-spans.md)
- LangSmith OpenTelemetry：
  [Trace with OpenTelemetry](https://docs.langchain.com/langsmith/trace-with-opentelemetry)
- LangSmith 可观测性：
  [Observability](https://docs.langchain.com/langsmith/observability)
- Langfuse OpenTelemetry：
  [OTEL for LLM Observability](https://langfuse.com/integrations/native/opentelemetry)
- NIST Agent 身份设计原则（不可篡改证据）：
  [Design Tenets](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems)
- A2A 审计与监控建议：
  [Specification 13.4](https://a2a-protocol.org/latest/specification/)
