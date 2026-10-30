# 6.3 A2A Agent 内部通过 MCP 调工具

一个 Agent 对外要接受任务，对内要使用工具。A2A 处理 Agent 之间的任务委派、状态跟踪与产物交付，MCP 处理 Agent 与工具、数据源之间的能力发现与调用。

本文接着 [A2A 实战：RAG 与工具调用](/a2a/hands-on-rag) 里的 `enterprise-search` 例子，把「A2A Server 收到任务后，在处理器内部开 MCP 会话」这条链路补完整。A2A 术语沿用 [A2A 架构](/a2a/architecture)：Task、Message、Artifact、Agent Card。MCP 侧按 2025-11-25 版讲，涉及 2026-07-28 的变化单独标注。

## 一、回顾：一个 Agent 的两张脸

### 1.1 对外：A2A Server 与 A2A Client

A2A Server 的职责是接单。它发布 Agent Card，声明名称、描述、`skills`、`supportedInterfaces`、`capabilities` 与鉴权方案。上游读卡片，发 `SendMessage`，拿到 Task；之后用 `GetTask` 查状态，必要时用 `CancelTask` 取消。

同一个 Agent 往往既是 Server 又是 Client：接上游的任务，也把子任务交给下游 Agent。A2A 官方把这一层称为横向连接（horizontal），连接对象是另一个 Agent，可能属于另一个团队或另一家公司。

### 1.2 对内：MCP Client

对内，Agent 进程扮演 MCP Host 里的 Client。它连上 OCR、检索、ERP 等 MCP Server，完成三件事：握手并协商能力，用 `tools/list` 取工具名、描述与 `inputSchema`，用 `tools/call` 执行并读取 `content`、`structuredContent` 与 `isError`。

A2A 官方用横向与纵向区分两层：A2A 是横向连接（horizontal），MCP 是纵向连接（vertical），见 [A2A and MCP](https://a2a-protocol.org/latest/topics/a2a-and-mcp/)。对单个 Agent 来说，每接一个 Server，能力就加深一层；工具运行在 Server 进程里，Agent 进程只持有客户端与会话。

### 1.3 同一进程里的位置

```mermaid
flowchart LR
    C["外部 A2A Client"] -->|"A2A"| S["A2A Server"]
    S --> P["内部规划器"]
    P --> MC["MCP Client"]
    MC -->|"MCP"| T["OCR / 检索 / ERP Server"]
```

| 面向 | 角色 | 对象 | 主要动作 |
| --- | --- | --- | --- |
| 对外 | A2A Server | 上游 Agent | 接 `SendMessage`、推进 Task、交付 Artifact |
| 对外 | A2A Client | 下游 Agent | `SendMessage`、`GetTask`、取 Artifact |
| 对内 | MCP Client | 工具 Server | 握手、`tools/list`、`tools/call` |

两层协议互不嵌套。上游只看得到 Agent Card 的 `skills` 与最终 Artifact，看不到 MCP 的工具名、参数 schema 与 Server 地址。这条不透明边界是后面所有设计的出发点。

## 二、边界划分：任务与工具各管一段

### 2.1 A2A 管什么

A2A 管跨 Agent 的任务委派，提供四样东西：Agent Card 用于发现，Task 与状态机用于表达 `SUBMITTED`、`WORKING`、`INPUT_REQUIRED`、`COMPLETED`、`FAILED`、`CANCELED`，Message 承载多轮对话，Artifact 交付产物。

> "Not a sub-agent or tool-call protocol. A2A does not specify how an agent
> talks to its own sub-agents or how it invokes tools — use your framework's
> native primitives, or MCP, for those."

工具调用属于 Agent 的内部实现。A2A 的 Message Part 只有 text、url、raw、data 四类，没有 `tool_call`；Task 状态机里也没有「等待工具执行」这个状态。

### 2.2 MCP 管什么

MCP 管单个 Agent 与工具、数据之间的连接。Server 用 `tools/list` 暴露工具名、描述与 JSON Schema；Client 用 `tools/call` 传 `name` 与 `arguments`；结果放在 `content` 与 `structuredContent`，执行失败用 `isError: true` 表达，协议错误走 JSON-RPC `error`。

MCP 的调用模型按一次请求一次响应设计。2025-11-25 版新增的实验性 tasks 扩展可以包装长时工具调用，它包装的仍然是一次 `tools/call`，没有 Agent 之间的委派语义。

### 2.3 职责对照表

| 维度 | A2A | MCP |
| --- | --- | --- |
| 连接对象 | Agent 与 Agent | Agent 与工具、资源 |
| 方向 | 横向，跨边界协作 | 纵向，加深单个 Agent |
| 发现方式 | Agent Card | 握手后 `tools/list`；2026-07-28 版改为 `server/discover` |
| 调用单位 | Task | 请求，典型方法是 `tools/call` |
| 状态载体 | Task 状态机，可多轮、可中断 | 单次请求一次响应；tasks 扩展为实验性 |
| 结果形态 | Artifact，Part 支持 text、url、raw、data | `content[]` 与可选的 `structuredContent` |
| 失败表达 | `TASK_STATE_FAILED`、`TASK_STATE_INPUT_REQUIRED` | JSON-RPC `error` 与 `isError: true` |
| 鉴权入口 | Agent Card 的 `securitySchemes` | HTTP 传输授权；stdio 从进程环境取凭据 |

### 2.4 两条容易越界的线

不要在 A2A 消息里表达「我要调某个工具」。Part 的类型集合里没有工具调用，硬塞只能借用 `data`，上游会被迫理解你的内部实现，Agent Card 的不透明承诺随之失效。

也不要让一个 MCP 工具承担整段任务编排。工具可以有内部状态，协议层仍按一次调用建模。需要多轮澄清、人工审批、多个 Artifact 的流程，交给 A2A 的 Task。官方的总结是：

> "A2A is about agents *partnering* on tasks; MCP is more about agents *using* capabilities."

## 三、完整链路：从 SendMessage 到 Artifact

### 3.1 场景

上游「差旅申请 Agent」把发票图片与报销单交给「报销审核 Agent」。审核 Agent 内部调三个工具：

| 工具 | 作用 | 关键参数 | 返回 |
| --- | --- | --- | --- |
| `ocr_invoice` | 识别发票图片 | `image` | 发票号、金额、类别、开票日期 |
| `search_knowledge` | 检索差旅政策 | `query`、`top_k` | 带来源的片段与相关度 |
| `erp_query` | 查历史报销记录 | `invoiceNo` | 已报销次数、历史金额、异常标记 |

检索工具沿用 `enterprise-search`，OCR 与 ERP 可以独立成 Server，也可以合并进同一个进程。对上，它们统一表现为 Agent 的内部能力。

### 3.2 时序图

```mermaid
sequenceDiagram
    participant C as 外部 Agent
    participant S as A2A Server
    participant P as 内部规划器
    participant M as MCP Client
    participant T as MCP Server
    C->>S: SendMessage(发票图片 + 报销单)
    S->>S: 建 Task(SUBMITTED)，迁到 WORKING
    S-->>C: Task(id, contextId)
    S->>P: 解析目标，拆成工具步骤
    P->>M: initialize / tools/list
    M->>T: initialize / tools/list
    T-->>M: 工具清单与 inputSchema
    M->>T: tools/call ocr_invoice
    T-->>M: 结构化发票字段
    M->>T: tools/call search_knowledge
    T-->>M: 命中片段与来源
    M->>T: tools/call erp_query
    T-->>M: 历史报销记录
    P->>S: 汇总审核结论
    S->>S: add_artifact(结论 + 结构化数据)
    S-->>C: Task COMPLETED + Artifact
```

这张图按流式或异步模式绘制：第一次响应先回 `SUBMITTED`，后续通过状态事件推进。同步模式下第一次响应可以直接带终态与 Artifact，内部步骤不变。

### 3.3 两段报文

A2A 入站请求：

```json
{
  "jsonrpc": "2.0", "id": 7, "method": "SendMessage",
  "params": { "message": {
    "messageId": "msg-2f7a", "role": "ROLE_USER",
    "parts": [
      { "text": "请审核这张发票", "mediaType": "text/plain" },
      { "data": { "invoiceNo": "INV-2026-0031" }, "mediaType": "application/json" }
    ]
  }}
}
```

服务端建好 Task 后返回 `result.task`，字段为 `id`、`contextId` 与 `status.state`，状态取 `TASK_STATE_WORKING`。

处理器内部的 MCP 调用：

```json
{
  "jsonrpc": "2.0", "id": 12, "method": "tools/call",
  "params": {
    "name": "ocr_invoice",
    "arguments": { "image": "data:image/png;base64,..." },
    "_meta": { "progressToken": "t-1a2b:ocr" }
  }
}
```

响应里，`content` 带一段序列化文本，`structuredContent` 带发票字段，`isError` 为 `false`。两段报文分属不同连接：A2A 请求体里不会出现 MCP 帧，MCP 的 `id` 也不会出现在 Task 里。实现上它们共享进程与追踪上下文，协议上各自独立。

### 3.4 汇总成 Artifact

工具结果不能原样丢给上游。审核 Agent 把 OCR 字段、政策条款、ERP 记录合成结论，再拆成双 Part：

```json
{
  "artifact": {
    "artifactId": "a-7c1e", "name": "报销审核结论",
    "parts": [
      { "text": "符合 2026 年差旅政策，建议通过。发票金额 1280.5 元，未超出单次限额。", "mediaType": "text/plain" },
      { "data": { "decision": "approved", "amount": 1280.5, "policyRefs": ["policy-2026"] }, "mediaType": "application/json" }
    ],
    "metadata": { "policyHitCount": 2 }
  }
}
```

`text` Part 给人看，`data` Part 给下游系统消费。ERP 整表、OCR 原始坐标与检索片段留在内部日志，Artifact 只带结论与引用。

## 四、代码骨架一：A2A 处理器里创建 MCP 会话

### 4.1 MCP Server：复用 `enterprise-search` 写法

沿用 [A2A 实战：RAG 与工具调用](/a2a/hands-on-rag) 3.1 节的 FastMCP 写法，用 `@mcp.tool()` 注册 `search_knowledge`、`ocr_invoice`、`erp_query` 三个函数。工具描述来自 docstring，参数 schema 由类型注解生成，Server 启动后由 Agent 侧的 `tools/list` 发现。三个工具共享一个 Server，适合权限边界与部署节奏一致的场景；OCR 要访问外部服务、ERP 连接核心库时，拆成独立 Server 更稳妥，Agent 侧调用方式不变。

### 4.2 MCP 会话封装

沿用该文 3.2 节的 `ClientSession` 与 `stdio_client`，补上错误分流与结构化结果读取：

```python
from contextlib import asynccontextmanager

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


class ToolFailed(Exception):
    pass

class ToolMissingInput(Exception):
    pass

def _text_of(result) -> str:
    return "\n".join(b.text for b in result.content if b.type == "text")

class McpToolbox:
    def __init__(self, command: str, args: list[str], env: dict[str, str]) -> None:
        self.command, self.args, self.env = command, args, env

    @asynccontextmanager
    async def session(self):
        params = StdioServerParameters(command=self.command, args=self.args, env=self.env)
        async with stdio_client(params) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                yield session

    async def call(self, session, name: str, arguments: dict) -> dict:
        result = await session.call_tool(name, arguments)
        if result.isError:
            message = _text_of(result)
            if "缺少" in message or "请提供" in message:
                raise ToolMissingInput(message)
            raise ToolFailed(f"{name}: {message}")
        if result.structuredContent is not None:
            return result.structuredContent
        return {"text": _text_of(result)}
```

`env` 注入 OCR 与 ERP 的出站凭据，由 Agent 进程的密钥管理模块提供，不能从上游 A2A 请求透传。每次调用新建会话适合骨架演示；生产环境通常按 Server 常驻会话，用 `AsyncExitStack` 统一关闭，并处理 stdio 子进程的启动失败与回收。

### 4.3 A2A 处理器

处理器只做四件事：读入参、推进状态、驱动工具、组装产物。

```python
from protocol import Artifact, Part, new_id

TOOLBOX = McpToolbox("python", ["-m", "enterprise_search_server"], {"ERP_TOKEN": os.environ["ERP_TOKEN"]})


async def expense_handler(ctx: RequestContext) -> None:
    await ctx.transition("TASK_STATE_WORKING", "正在识别发票…")

    image = (ctx.message.first_data() or {}).get("image")
    if not image:
        await ctx.ask("请补充发票图片或图片链接")
        return

    try:
        async with TOOLBOX.session() as session:
            ocr = await TOOLBOX.call(session, "ocr_invoice", {"image": image})
            hits = await TOOLBOX.call(session, "search_knowledge", {"query": f"{ocr['category']} 报销限额"})
            erp = await TOOLBOX.call(session, "erp_query", {"invoiceNo": ocr["invoiceNo"]})
    except ToolMissingInput as exc:
        await ctx.ask(str(exc))
        return
    except ToolFailed as exc:
        await ctx.fail(f"内部工具调用失败：{exc}")
        return

    decision = evaluate_policy(ocr, hits, erp)
    await ctx.add_artifact(
        Artifact(
            artifact_id=new_id(), name="报销审核结论",
            parts=[Part.text_part(decision.summary), Part.data_part(decision.to_dict())],
            metadata={"policyHitCount": len(hits)},
        )
    )
    await ctx.complete("审核完成")
```

`ctx.ask` 把 Task 切到 `TASK_STATE_INPUT_REQUIRED`，上游补一条带 `taskId` 的消息后继续。`ctx.fail` 切到 `TASK_STATE_FAILED`，状态消息带诊断文本。

### 4.4 版本差异

上面的 `session.initialize()` 属于 2025-11-25 这一代协议。2026-07-28 版移除了握手，改用 `server/discover` 发现能力，并把协议版本与客户端能力放进每个请求的 `_meta`。业务分层不受影响，变化集中在 MCP Client 的建连与请求封装层。

## 五、代码骨架二：把 MCP 工具注册进内部规划器

### 5.1 从 `tools/list` 生成规划器工具清单

规划器需要「工具名、描述、参数 schema」三件套，MCP 的 `Tool` 正好有这三个字段：

```python
def to_planner_tool(tool) -> dict:
    return {"type": "function", "function": {
        "name": tool.name,
        "description": tool.description or "",
        "parameters": tool.inputSchema,
    }}


async def load_planner_tools(session) -> list[dict]:
    listed = await session.list_tools()
    return [to_planner_tool(tool) for tool in listed.tools]
```

`tool.inputSchema` 是 Server 声明的 JSON Schema，直接作为参数定义。不要手抄 schema，手抄会与 Server 版本漂移；工具多时按 6.4 节的准则筛选。

### 5.2 规划与执行的循环

`run_planner` 用直接函数调用实现，不依赖特定框架。规划器每轮返回文本或一组工具调用，执行器把结果写回消息列表，直到给出最终答复或触到步数上限。

```python
import json
class PlannerBudgetExceeded(Exception): pass

async def run_planner(goal: str, session, planner, max_steps: int = 6) -> str:
    tools = await load_planner_tools(session)
    messages = [{"role": "user", "content": goal}]
    for _ in range(max_steps):
        turn = await planner.next(messages, tools=tools)
        if not turn.tool_calls:
            return turn.content
        messages.append({"role": "assistant", "tool_calls": turn.tool_calls})
        for call in turn.tool_calls:
            result = await session.call_tool(call.name, call.arguments)
            payload = (
                {"error": _text_of(result)} if result.isError
                else result.structuredContent if result.structuredContent is not None
                else {"text": _text_of(result)}
            )
            messages.append({
                "role": "tool", "tool_call_id": call.id, "name": call.name,
                "content": json.dumps(payload, ensure_ascii=False),
            })
    raise PlannerBudgetExceeded(f"规划步数超过 {max_steps}")
```

这段循环有三条工程约束：

- **步数上限**：`max_steps` 防止反复调同一个工具。触顶后抛异常，由处理器映射成 `TASK_STATE_FAILED`。
- **结果截断**：检索返回 50 个片段时，保留前几条与总数，不要把整包塞回规划器。
- **错误分流**：`isError` 文本进上下文，规划器有机会改参数重试；JSON-RPC 协议错误直接抛异常，改参数修不好。

这套接法把规划器抽成了 `planner.next(messages, tools)`。换 LangGraph 时替换这一层，`tools/call` 仍由同一个 MCP 会话执行，A2A 处理器、状态迁移与 Artifact 组装保持不变。

### 5.3 需要用户补参时向上冒泡

工具返回「缺少发票号」「请提供报销单编号」时，Agent 无法自行补齐。处理器把这个信号翻译成 A2A 的中断态：

```python
class UserInputNeeded(Exception):
    def __init__(self, question: str) -> None:
        super().__init__(question)
        self.question = question


def check_user_fixable(result) -> None:
    if result.isError:
        message = _text_of(result)
        if "缺少" in message or "请提供" in message:
            raise UserInputNeeded(message)
```

`UserInputNeeded` 在处理器里对应 `ctx.ask(question)`。工具层与规划器都不需要知道 A2A 状态机，翻译集中在处理器这一层。

## 六、官方配合模式：把 Agent 技能暴露成 MCP 能力

### 6.1 官方原文

A2A 官方《A2A and MCP》专设一节 "Representing A2A Agents as MCP Resources"：

> "An A2A Server (a remote agent) can expose some skills as MCP-compatible
> resources. This works best when the skills are well-defined and can be called
> in a tool-like, stateless way. Another agent might then "discover" the skill
> through an MCP-style tool description, perhaps derived from the Agent Card."

官方给了适用条件：技能定义清晰，能以工具式、无状态的方式调用。它同时提醒，A2A 的主场是灵活、有状态、需要协作的交互。

### 6.2 两张描述表怎样映射

Agent Card 的 `skills` 与 MCP 的工具描述语义重合，字段并不一一对应：

| A2A 侧 | MCP 侧 | 说明 |
| --- | --- | --- |
| `name`、`description` | Server 或工具的名称与描述 | 可直接复用 |
| `skills[].id` | 工具名或资源 URI 片段 | 需要 slug 化，保证字符合法 |
| `skills[].description` | 工具描述 | 直接影响模型是否选中 |
| `skills[].tags`、`examples` | 无直接字段 | 可拼进描述或资源注解 |
| `skills[].inputModes`、`outputModes` | 无直接字段 | 需另写 `inputSchema` 与 `outputSchema` |
| `supportedInterfaces[].url` | 工具内部的转发目标 | 不暴露给调用方 |

最关键的缺口是参数 schema。Agent Card 的 skill 只有输入输出模式，没有 JSON Schema；MCP 的 `inputSchema` 必须是合法的 JSON Schema 对象。包装层要手写这份 schema，或从示例参数反推，再纳入版本管理。

资源描述符示意：

```text
uri: a2a://agents/kb-agent/skills/kb-search
name: kb-search
description: 企业知识检索，输入自然语言问题，返回带来源的片段
mimeType: application/json
```

`a2a://` 是自定义 URI scheme，MCP 允许按 RFC 3986 定义自定义 scheme。在这套设计里，客户端用 `resources/list` 发现技能，用 `resources/read` 读描述符拿到元数据，不会触发远程任务。真正执行要另配一个 MCP 工具：收到参数后向远程 Agent 发 `SendMessage`，等 Task 到终态，再把 Artifact 转成 `CallToolResult` 的 `content` 与 `structuredContent`。这一层是门面（facade），把 A2A 的任务语义压平成一次工具调用。

### 6.3 适用与不适用

| 场景 | 适合包装成 MCP | 原因 |
| --- | --- | --- |
| 无状态、单轮、工具式调用 | 适合 | 与普通工具调用同构 |
| 查询类技能，幂等且无副作用 | 适合 | 重试成本低，失败好处理 |
| 多轮澄清、等待人工审批 | 不适合 | `INPUT_REQUIRED` 被压平成一次错误 |
| 运行几分钟到几小时的长任务 | 不适合 | 包装层只能阻塞等待或轮询 |
| 需要流式进度与中途取消 | 不适合 | A2A 原生的状态事件更完整 |
| 产出多个大 Artifact | 不适合 | 工具结果不适合承载大文件与多产物 |

包装之后，上层看到的是工具，Task 生命周期被隐藏。短调用省事，长流程会丢掉中断、取消、进度与产物管理。

### 6.4 三条判断准则

1. 这次调用能否在一次请求与一次响应内结束？
2. 输入能否用一份稳定的 JSON Schema 描述？
3. 失败是否只需一句错误文本，不涉及补参、续做与人工审批？

三条都为「是」，可以把技能包装成 MCP 工具；任意一条为「否」，保留 A2A 接口，让调用方按 Task 处理。一个远程 Agent 有十项技能时，暴露十个小工具比暴露一个 `do_anything` 更利于模型选择、鉴权与限流。

## 七、工程要点：鉴权、追踪、失败、幂等与超时

### 7.1 鉴权分层

入站与出站是两套凭据，必须分开。

| 层 | 凭据 | 校验方 | 存放位置 | 典型失败 |
| --- | --- | --- | --- | --- |
| A2A 入站 | 调用方令牌，audience 指向本 Agent | A2A Server 鉴权中间件 | 请求头，按 `securitySchemes` 校验 | `401`、`403`，Task 不应创建 |
| MCP 出站 | 服务身份或工具专用令牌，audience 指向 MCP Server | OCR、ERP 等 Server | 密钥管理或工作负载身份 | 工具报错，Task 映射为 `FAILED` |

三条纪律：不转发入站令牌，上游令牌的 audience 是本 Agent，拿它调 ERP 会扩大权限并让审计失真；按工具最小授权，ERP 只读账号不配写权限；入站身份用于审计与业务规则，出站调用使用服务身份再加业务参数。

出站凭据失效属于内部故障，映射到 `TASK_STATE_FAILED`。A2A 的 `TASK_STATE_AUTH_REQUIRED` 表示上游需要补授权，两者分属不同层。

### 7.2 任务与 MCP 请求的追踪关联

跨两套协议排障，关键是让日志能从一个 `taskId` 追到每一次 `tools/call`。

| 标识 | 产生方 | 作用域 | 跨协议用法 |
| --- | --- | --- | --- |
| `taskId` | A2A Server | 全局任务 | 日志主键，注入 MCP 请求的 `_meta` |
| `contextId` | A2A Server | 会话分组 | 关联同一用户的多次任务 |
| `messageId` | A2A 调用方 | 单条消息 | 幂等键，与 `taskId` 一起记录 |
| JSON-RPC `id` | MCP Client | 单条连接 | 只在本会话内唯一，不能当全局主键 |
| `progressToken` | MCP Client | 单次请求 | 进度通知回传，可编码为 `taskId:step` |
| `trace_id` | APM 或网关 | 全链路 | 贯穿 A2A 与 MCP 日志 |

一条可检索的日志：

```text
a2a.task_id=t-1a2b a2a.context_id=c-9f3e a2a.message_id=msg-2f7a
mcp.session=s-4d21 mcp.rpc_id=12 mcp.tool=ocr_invoice trace_id=7f3c9a
```

`_meta` 是 MCP 的扩展位，可以放追踪字段。`progressToken` 有协议定义，适合放进度关联；自定义键要带组织前缀，避免与 MCP 保留前缀冲突。JSON-RPC `id` 在响应后可以被复用，单独拿它做全局检索会串号。

### 7.3 失败映射

MCP 的失败分两层：JSON-RPC `error` 表示请求没被正确接收或路由，`isError: true` 表示工具执行失败。映射到 A2A 时还要再分一类：业务拒绝属于成功的审核结论。

| MCP 侧现象 | 判定 | A2A 侧动作 |
| --- | --- | --- |
| 连接失败、超时、5xx | 可重试传输故障 | 预算内重试；耗尽后 `TASK_STATE_FAILED` |
| `error.code = -32602`，未知工具或参数不合法 | 配置或契约错误 | 不重试，`TASK_STATE_FAILED`，状态消息带工具名 |
| `isError: true`，文本为「缺少发票号」 | 用户可补参 | `TASK_STATE_INPUT_REQUIRED`，用 `ctx.ask` 提问 |
| `isError: true`，文本为「不符合差旅政策」 | 业务结论 | `TASK_STATE_COMPLETED`，Artifact 写 `decision: rejected` |
| 出站 `401`、`403` | 内部凭据失效 | `TASK_STATE_FAILED`，告警，不使用 `AUTH_REQUIRED` |
| 收到 `CancelTask` | 上游主动取消 | 取消在途 MCP 请求，Task 迁到 `TASK_STATE_CANCELED` |

第三行与第四行最容易写错。工具报「缺少参数」时，任务在等输入；工具报「政策不允许」时，任务产出了否定结论。把所有 `isError` 映射成 `FAILED`，上游会重试那些不该重试的请求。

### 7.4 幂等与重试

A2A 侧，服务端可以把 `(调用方, messageId)` 映射到 `taskId`。调用方超时重发同一条消息时拿到同一个 Task，不会重复创建。映射表要设过期时间，并按调用方隔离。

MCP 侧，`tools/call` 没有内建幂等键。读工具天然幂等，重试安全；写工具要在参数里带业务幂等键，例如 `requestId`，由 Server 侧去重。OCR 这类计费工具重复调用会产生费用。

重试的所有权只能有一个：传输抖动由 MCP 客户端在单次调用内重试；A2A 网关不重试已经进入 `WORKING` 的任务；上游重试依赖 `messageId` 幂等。三层同时重试会造成乘法效应，一次上游重试触发三次 MCP 重试，内部就是九次工具调用。

### 7.5 超时预算

超时要分层设置，并且从外向内传递剩余预算。

| 层 | 预算示例 | 超时后的动作 |
| --- | --- | --- |
| A2A 任务总预算 | 120 秒 | Task 迁到 `FAILED`，状态消息写「处理超时」 |
| 规划器单步 | 30 秒 | 中止本轮规划，按预算耗尽处理 |
| 单次 MCP 工具调用 | 8 秒 | 取消请求，按可重试故障处理 |
| MCP 连接建立 | 3 秒 | 关闭半开会话，重连或失败 |

预算要沿调用链传下去，不能每层从自己的上限重新计时：

```python
def remaining(deadline: float) -> float:
    return max(0.0, deadline - time.monotonic())

async def call_with_deadline(session, name: str, arguments: dict, deadline: float):
    budget = remaining(deadline)
    if budget <= 0:
        raise TimeoutError(f"任务预算已耗尽，未调用 {name}")
    return await asyncio.wait_for(
        session.call_tool(name, arguments), timeout=min(TOOL_TIMEOUT, budget)
    )
```

`asyncio.wait_for` 取消的是等待，底层请求是否停止取决于 SDK 与 Server。stdio 场景最稳妥的收口是关闭会话并回收子进程；Streamable HTTP 场景要同时取消请求与相关流。

## 八、反模式与边界

### 8.1 用 A2A 调一个纯工具

**现象**：为一次天气查询、汇率换算或单次数据库查询单独建 Agent，写 Agent Card，发 `SendMessage`，等 Task 完成。

**代价**：多出 Task 创建与状态存储、消息与产物编解码、Agent Card 发布与发现，换来的只是一次函数调用。调用方还要处理 `INPUT_REQUIRED`、`CANCELED` 这些永远用不上的状态。

**改法**：把能力做成 MCP 工具，让调用方直接 `tools/call`。需要跨团队复用时，把 MCP Server 独立部署，用网络策略与凭据隔离，不必套一层 A2A。

### 8.2 用 MCP 做长任务编排

**现象**：一个 `run_workflow` 工具内部跑十分钟，靠参数传阶段，靠返回值里的 `status` 让调用方轮询；或者把任务状态塞进 `structuredContent`，让上游自己解析。

**代价**：MCP 的请求模型按一次调用设计，长流程一旦断线，恢复语义要自己发明。任务状态、产物版本、人工审批、多轮补参都没有协议支撑。

MCP 2025-11-25 的 tasks 扩展确实提供了任务状态与轮询，但官方明确标注它是实验性的：

> "Tasks were introduced in version 2025-11-25 of the MCP specification and are
> currently considered **experimental**."

它包装的仍然是一次 `tools/call`，覆盖「这个工具跑得久」这一种情况。跨 Agent 的委派、产物交付与多轮协作由 A2A 的 Task 表达。

**改法**：流程留在单个 Agent 内部时，用框架自带的图编排；流程跨团队、跨组织时，拆成 A2A Task，内部工具调用继续走 MCP。

### 8.3 两协议混用导致的双重超时与重复重试

```text
t=0s    A2A 网关开始处理，任务预算 30s；MCP OCR 调用同时发出
t=30s   网关超时返回 FAILED，OCR 未收到取消，仍在执行
t=60s   OCR 返回，规划器继续发起 ERP 查询
t=90s   内部任务结束，结果无人接收
t=95s   上游用新 messageId 重发，第二个 Task 再次执行 OCR，重复计费
```

三个问题叠在一起：预算没有向下传递，取消没有传到 MCP 会话，上游重试没有命中幂等表。改法是用 7.5 节的 `deadline` 传总预算；收到 `CancelTask` 或网关超时时关闭 MCP 会话并取消在途请求；上游重试复用 `messageId`；重试只由一层负责。

## 九、小结

- 一个 Agent 对外用 A2A Server 接任务、用 A2A Client 委派子任务，对内用 MCP Client 调工具。两张脸共享进程，协议上彼此独立。
- A2A 管 Task、Message、Artifact 与状态机，MCP 管工具发现、调用与结果。工具调用属于 Agent 内部实现，A2A 的 Part 与状态机里没有它的位置。
- 完整链路是：外部 `SendMessage` 建 Task，处理器进入 `WORKING`，规划器按 `tools/list` 选工具，`tools/call` 调 OCR、检索、ERP，最后组装双 Part Artifact 并 `COMPLETED`。
- 处理器里的 MCP 会话可以封装成 `McpToolbox`，复用 `ClientSession` 与 `stdio_client`。2026-07-28 版移除握手后，变化集中在这一层。
- 规划器接入 MCP 工具只需三件套：工具名、描述、`inputSchema`。规划循环要有步数上限、结果截断与错误分流。
- 官方允许把定义清晰、无状态的 Agent 技能暴露成 MCP 资源或工具。多轮、长任务、人工审批与大产物继续走 A2A。
- 鉴权分两层：入站令牌校验调用方，出站凭据访问工具服务，入站令牌不向下转发。
- 追踪用 `taskId` 做主键，`contextId`、`messageId`、MCP 会话 ID、JSON-RPC `id`、`progressToken` 与 `trace_id` 逐层关联。
- 失败映射要区分用户可补参、业务拒绝与真实故障。业务拒绝产出 `COMPLETED` 的否定结论，用户可补参进 `INPUT_REQUIRED`，其余进 `FAILED`。
- 幂等与重试的所有权只留给一层，超时预算从外向内传递，取消要真正到达 MCP 会话。
- 纯工具直接走 MCP，长流程委派走 A2A。两套协议同时用时，最容易出问题的地方是双重超时、重复重试与凭据透传。
