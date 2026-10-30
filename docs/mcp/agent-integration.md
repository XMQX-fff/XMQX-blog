# 6 Agent 接入实战：LangGraph 与 AgentScope

前面几篇把协议拆开讲：生命周期、传输、工具、资源、提示词。到了落地阶段，
真正要回答的问题变成另一个：**Agent 框架从哪一层把 MCP 接进来，接进来之后
怎样管理连接、命名与权限。**

这一篇用一个具体场景走完整条链路：Agent 既要读本地文件，又要查业务数据库。
我们先看三种接入位置，再分别用 LangGraph 和 AgentScope 接线，然后手写两个
MCP Server，最后把「先读文件、再查库」的调用链跑通，并整理工程上最容易踩的坑。
文中涉及的框架 API 以官方文档为准，版本差异会在对应小节单独说明。

## 一、把 MCP 接进 Agent 框架的三个位置

### 1.1 Host 内嵌 client

最直接的做法是在 Agent 进程里创建一个 MCP client，由它启动子进程或连接远端
Server。Host 自己负责 `tools/list`、`tools/call`、会话生命周期与结果转换。
这种位置适合单机工具、桌面应用、脚本型 Agent，优点是链路短，调试时能看到
每一帧 JSON-RPC；缺点是连接管理、重连、鉴权都要自己写。

### 1.2 框架适配层

LangChain、AgentScope 这类框架提供适配层，把 MCP 工具定义转换成框架内部的
Tool 对象，再交给模型绑定。Host 仍然持有连接，协议细节被包装掉了。
适配层通常负责四件事：把 JSON Schema 转成工具参数模型、把 `tools/call` 的结果
转成消息对象、处理工具名冲突与命名空间、把连接生命周期挂到上下文管理器上。

### 1.3 自建工具网关

当多个 Agent、多个团队共享同一批 Server 时，常见做法是加一层网关：Agent 只连
网关，网关负责鉴权、审计、限流、按租户裁剪工具列表，再向后连接真实 Server。

```mermaid
flowchart LR
    A["Agent 进程"] -->|"内嵌 client"| S1["本地 stdio Server"]
    B["Agent 进程"] -->|"框架适配层"| S2["stdio / HTTP Server"]
    C["Agent 进程"] -->|"统一入口"| G["工具网关"]
    G --> S3["文件 Server"]
    G --> S4["数据库 Server"]
```

| 位置 | 连接由谁持有 | 适合 | 主要成本 |
| --- | --- | --- | --- |
| Host 内嵌 client | 业务进程 | 单机、脚本、桌面端 | 生命周期与重连自己写 |
| 框架适配层 | 框架上下文 | 已有 LangGraph / AgentScope 项目 | 受框架版本与 API 波动影响 |
| 自建工具网关 | 网关进程 | 多 Agent、多租户、集中审计 | 多一层部署与运维 |

## 二、LangChain / LangGraph：`langchain-mcp-adapters` 已停止主维护

### 2.1 迁移状态与版本选择

`langchain-ai/langchain-mcp-adapters` 仓库已经归档，README 顶部写明不再积极
维护，MCP 支持迁入 `langchain.mcp` 命名空间。新写法要求 `langchain[mcp]>=1.4.0`，
导入时触发一次 `LangChainBetaWarning`，官方提示 API 可能变化。核心类
`MCPAdapter` 基于 FastMCP 处理传输推断、协议协商、连接管理与鉴权。

旧包 `langchain-mcp-adapters` 的 0.3.x 仍可安装使用，已有项目不必当天迁移。
它提供 `MultiServerMCPClient`，支持一次配置多个 Server。

::: warning
版本漂移是这一节最大的风险。新旧两套 API 的类名、方法名、配置形状都不同，
网上大量示例混用了两个时代。升级前先锁版本，再跑集成测试。
:::

### 2.2 旧包：`MultiServerMCPClient` 连接配置

旧包用 `transport` 显式声明传输类型。stdio 走 `command` / `args` / `env`，
HTTP 与 SSE 走 `url` / `headers`。

```python
import os
from langchain_mcp_adapters.client import MultiServerMCPClient

client = MultiServerMCPClient(
    {
        "filesystem": {
            "transport": "stdio", "command": "npx",
            "args": ["-y", "@modelcontextprotocol/server-filesystem", "/srv/agent/workspace"],
            "env": {"NODE_NO_WARNINGS": "1"},
        },
        "docs": {
            "transport": "http", "url": "https://mcp.example.com/mcp",
            "headers": {"Authorization": f"Bearer {os.environ['DOCS_TOKEN']}"},
        },
        "legacy": {
            "transport": "sse", "url": "https://legacy.example.com/sse",
            "headers": {"Authorization": f"Bearer {os.environ['LEGACY_TOKEN']}"},
        },
    }
)
```

SSE 属于历史传输。MCP 规范从 2025-03-26 起转向 Streamable HTTP，旧 Server 才需要
`sse`，新项目优先用 `http`。

### 2.3 `get_tools()`、`get_prompt()`、`get_resources()`

旧包客户端暴露三个读取方法，分别对应工具、提示词、资源：

```python
tools = await client.get_tools()
prompt = await client.get_prompt("docs", "explain_table", arguments={"table": "orders"})
resources = await client.get_resources("analytics", uris=["file:///srv/data/schema.sql"])
```

`get_tools()` 返回 LangChain Tool 列表，直接交给 `bind_tools` 或 `ToolNode`。
`get_prompt()` 需要 Server 声明 prompts 能力，名称与参数形状由 Server 定义。
`get_resources()` 按 URI 取资源，Server 不支持 resources 时调用会失败。

有一个容易记错的名字：**不存在 `get_prompt_tools()`。** 提示词用
`get_prompt()` 读取，取回的是消息，不会变成可调用工具，包装成工具要自己在
业务层实现。

### 2.4 新包：`MCPAdapter` 的写法

新命名空间把多 Server 客户端收拢成一个类，连接目标可以是 URL、脚本路径、
进程内 FastMCP 实例，或标准 `MCPConfig` 字典：

```python
from langchain.mcp import MCPAdapter

config = {
    "mcpServers": {
        "filesystem": {
            "command": "npx",
            "args": ["-y", "@modelcontextprotocol/server-filesystem", "/srv/agent/workspace"],
        },
        "analytics": {
            "command": "python", "args": ["/srv/agent/analytics_server.py"],
            "env": {"ANALYTICS_DB": "/srv/data/analytics.db"},
        },
    }
}

async with MCPAdapter(config) as adapter:
    tools = await adapter.list_tools()
```

差异要点：旧包 `get_tools()` 对应新包 `list_tools()`，传输类型由目标推断；
多 Server 配置下工具名自动加 `{server}_{tool}` 前缀；`MCPAdapter` 是异步上下文
管理器，工具在上下文退出后仍持有客户端；新包暂不包装 prompts 与 resources，
需要时直接用 FastMCP client 的 `get_prompt()` 与 `read_resource()`。

配置里不要写裸字符串当脚本路径。`MCPAdapter` 的 `str` 目标必须是 `http` 或
`https` URL，本地脚本要用 `Path("analytics_server.py")` 传入。

## 三、LangGraph 接线

### 3.1 图结构

LangGraph 的标准工具循环只有四个节点：模型、工具、条件边、回到模型。

```mermaid
flowchart LR
    START(["START"]) --> CM["call_model<br/>bind_tools"]
    CM --> COND{"tools_condition"}
    COND -->|"有 tool_calls"| TN["ToolNode"]
    COND -->|"无 tool_calls"| END(["END"])
    TN --> CM
```

`tools_condition` 根据最后一条 AIMessage 是否包含 `tool_calls` 决定走向，
`ToolNode` 执行工具并把结果包成 ToolMessage。

### 3.2 完整可运行骨架

下面这份骨架沿用旧包 README 的接线方式，换成 `MCPAdapter` 时只需改工具加载那两行：

```python
import asyncio
from langchain.chat_models import init_chat_model
from langchain_mcp_adapters.client import MultiServerMCPClient
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition


async def main():
    client = MultiServerMCPClient(
        {
            "filesystem": {
                "transport": "stdio", "command": "npx",
                "args": ["-y", "@modelcontextprotocol/server-filesystem", "/srv/agent/workspace"],
            },
            "analytics": {
                "transport": "stdio", "command": "python",
                "args": ["/srv/agent/analytics_server.py"],
                "env": {"ANALYTICS_DB": "/srv/data/analytics.db"},
            },
        }
    )
    tools = await client.get_tools()
    model_with_tools = init_chat_model("openai:gpt-4.1").bind_tools(tools)

    def call_model(state: MessagesState):
        response = model_with_tools.invoke(state["messages"])
        return {"messages": response}

    builder = StateGraph(MessagesState)
    builder.add_node("call_model", call_model)
    builder.add_node("tools", ToolNode(tools))
    builder.add_edge(START, "call_model")
    builder.add_conditional_edges("call_model", tools_condition)
    builder.add_edge("tools", "call_model")
    graph = builder.compile()

    result = await graph.ainvoke(
        {"messages": [{"role": "user", "content": "读取 report.md，按里面的季度查已支付订单。"}]}
    )
    print(result["messages"][-1].content)


if __name__ == "__main__":
    asyncio.run(main())
```

几个细节：`add_node("tools", ToolNode(tools))` 的节点名必须是 `tools`，
`tools_condition` 默认返回这个名称；模型必须用 `bind_tools(tools)` 绑定，
否则不会产生 `tool_calls`；`MessagesState` 自带 `messages` 追加语义，图编译后
可以复用，连接生命周期放在 `main()` 外层管理。

## 四、AgentScope 接入

### 4.1 `MCPClient` 与两种配置

AgentScope 2.0.9 的 MCP 入口在 `agentscope.mcp`，客户端类是 `MCPClient`，
配置分 `StdioMCPConfig` 与 `HttpMCPConfig`，通过 `Toolkit(mcps=[client])`
注册给 Agent。

```python
from agentscope.mcp import HttpMCPConfig, MCPClient, StdioMCPConfig
from agentscope.tool import Toolkit

client = MCPClient(
    name="filesystem",
    is_stateful=True,
    mcp_config=StdioMCPConfig(
        command="npx",
        args=["-y", "@modelcontextprotocol/server-filesystem", "/srv/agent/workspace"],
    ),
)

await client.connect()
try:
    toolkit = Toolkit(mcps=[client])
finally:
    await client.close()
```

stateless 模式只支持 HTTP，用 `HttpMCPConfig` 构造：

```python
client = MCPClient(
    name="search", is_stateful=False,
    mcp_config=HttpMCPConfig(url="https://api.search.com/mcp",
                             headers={"Authorization": "Bearer xxx"}),
)
```

### 4.2 stateful 与 stateless

| 模式 | 传输 | 生命周期 | 适合 |
| --- | --- | --- | --- |
| stateful | STDIO 或 HTTP | 显式 `connect()` / `close()`，会话常驻 | 本地进程、需要复用连接 |
| stateless | 仅 HTTP | 每次工具调用临时建会话，无需管理生命周期 | 远端无状态服务、Serverless |

stateful 客户端必须在构造 `Toolkit` 之前完成 `connect()`。文档写得很明确：
stateful clients must be connected before the toolkit is constructed。顺序反过来，
工具列表可能为空或调用直接失败。stateless 只支持 HTTP，stdio 进程本身有生命
周期，官方因此没有提供 stateless stdio。

### 4.3 工具命名空间与过滤

AgentScope 把 MCP 工具统一命名为 `mcp__{server_name}__{tool_name}`，例如
`mcp__analytics__query_orders` 与 `mcp__filesystem__read_text_file`。

只暴露子集时，在客户端构造参数上过滤：

```python
client = MCPClient(
    name="analytics", is_stateful=True,
    mcp_config=StdioMCPConfig(command="python", args=["/srv/agent/analytics_server.py"]),
    enable_tools=["list_tables", "query_orders"],
)
```

`enable_tools` 是白名单，`disable_tools` 是黑名单，二者都作用在客户端本身。
这份过滤在 Agent 侧生效，Server 仍然暴露全部工具，权限控制不能只靠它。

## 五、实战场景设计

### 5.1 场景约束

需求可以写成一句话：Agent 读取工作区里的一份经营摘要，提取季度编号，然后到
业务库里查询该季度的已支付订单并汇总金额。数据源有两个：`/srv/agent/workspace/`
下的 Markdown 由业务人员维护，变化频繁；`/srv/data/analytics.db` 是只读的
业务库，表结构稳定，含订单与客户信息。

### 5.2 为什么拆成两个 MCP Server

| 维度 | 拆成两个 Server | 合成一个 Server |
| --- | --- | --- |
| 权限边界 | 文件目录与数据库权限分别授予 | 一个进程同时持有两类权限 |
| 故障隔离 | 文件服务崩溃不影响查库 | 任一依赖异常拖垮全部工具 |
| 复用 | 其他 Agent 可按需只接其中一个 | 接一个就拿到全部能力 |
| 部署 | 文件侧用现成 npx，数据库侧自写 | 只能整包部署 |

权限边界是最关键的一条。文件 Server 天然带写入工具，数据库 Server 是只读的，
放在同一个进程里，一次配置失误就可能让「只读分析」拿到写文件能力。

### 5.3 部署拓扑

```mermaid
flowchart LR
    AG["Agent 进程"] -->|"stdio"| FS["filesystem Server<br/>npx 子进程"]
    AG -->|"stdio"| DB["analytics Server<br/>python 子进程"]
    FS --> W["/srv/agent/workspace"]
    DB --> SQL[("analytics.db<br/>mode=ro")]
```

生产环境可以把数据库 Server 换成 HTTP 部署，把连接串与凭据留在服务端。

## 六、文件服务

### 6.1 官方 filesystem 参考服务器的 npx 配置

MCP 官方仓库提供 `@modelcontextprotocol/server-filesystem`，可以通过 npx 直接
启动，官方 README 的配置形状如下：

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/srv/agent/workspace"]
    }
  }
}
```

放进 LangChain 旧包时补上 `"transport": "stdio"`；放进 `MCPAdapter` 的
`MCPConfig` 时保持上面的形状。运行要求是 Node.js 24 或更高版本，Windows 下
需要 `cmd /c npx`，官方 README 给了对应写法。

### 6.2 只授权必要目录

目录访问控制靠命令行参数，Server 只能触碰传入的目录，这条规则在 2025 与 2026 两代协议下都有效：

- 只传业务真正需要的目录，不要传 `/`、`$HOME` 或整个仓库根目录；需要读取但
  禁止修改的目录用只读挂载或独立副本；
- 启动后先调用 `list_allowed_directories` 核对实际授权范围；容器部署时把目录
  挂到固定路径，避免宿主路径泄漏进工具参数。

2025 时代的客户端还可以通过 Roots 在运行时替换允许目录，但 Roots 在 2026-07-28 版已弃用，新项目直接用命令行参数。

### 6.3 参考实现的边界

::: warning
官方 servers 仓库明确说明，这些 Server 属于 reference implementations，用于演示
MCP 特性与 SDK 用法，不能直接当作生产方案。使用前要按威胁模型补充鉴权、
审计、限流与输入校验。
:::

filesystem Server 同时提供读工具与写工具，包括 `write_file`、`edit_file`、
`move_file`。如果 Agent 只需要读，应该在框架侧用白名单裁掉写工具，或者只挂载
只读目录。它的路径校验基于传入路径，硬链接会让同一文件拥有多个名字。

## 七、数据库服务

### 7.1 设计约束

- 连接串使用 SQLite URI 的 `mode=ro`，从驱动层禁止写入；
- 表名走白名单，绝不把模型给的字符串直接拼进 SQL；值一律参数化；
- 行数上限在服务端强制，只暴露少量语义明确的查询工具，不提供任意 SQL 执行。

### 7.2 完整代码

```python
import os
import sqlite3
from contextlib import closing
from typing import Any
from mcp.server.fastmcp import FastMCP

DB_PATH = os.environ.get("ANALYTICS_DB", "/srv/data/analytics.db")
ALLOWED_TABLES = {"orders", "customers", "products"}
MAX_ROWS = 200
mcp = FastMCP("analytics-readonly")


def connect() -> sqlite3.Connection:
    # mode=ro 由 SQLite 驱动保证只读，即使 SQL 里出现写语句也会失败
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=5.0)
    conn.row_factory = sqlite3.Row
    return conn


@mcp.tool()
def list_tables() -> list[str]:
    """List tables exposed by this read-only analytics server."""
    with closing(connect()) as conn:
        rows = conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall()
    return sorted(row["name"] for row in rows if row["name"] in ALLOWED_TABLES)


@mcp.tool()
def query_orders(status: str, quarter: str | None = None, limit: int = 50) -> list[dict[str, Any]]:
    """Query orders by status and optional quarter. Rows are capped server-side."""
    if not isinstance(limit, int) or limit < 1:
        raise ValueError("limit must be a positive integer")
    limit = min(limit, MAX_ROWS)
    sql = """
        SELECT id, customer_id, quarter, status, total_cents, created_at
        FROM orders
        WHERE status = ?
          AND (? IS NULL OR quarter = ?)
        ORDER BY created_at DESC
        LIMIT ?
    """
    with closing(connect()) as conn:
        rows = conn.execute(sql, (status, quarter, quarter, limit)).fetchall()
    return [dict(row) for row in rows]


if __name__ == "__main__":
    mcp.run(transport="stdio")
```

代码里三处防线互相独立：`mode=ro` 挡住写操作，白名单挡住非授权表，
`LIMIT ?` 挡住大结果集。任何一处失效，另外两处仍然生效。

### 7.3 启动与连接

```bash
ANALYTICS_DB=/srv/data/analytics.db python /srv/agent/analytics_server.py
```

这段命令用于本地调试。交给 Agent 时让 stdio 配置拉起子进程，环境变量写在
`env` 字段里；`mcp.run(transport="stdio")` 会把 stdout 留给协议帧，日志写 stderr。

## 八、Agent 循环

### 8.1 合并两个 Server 的工具

沿用 3.2 的连接配置创建 `client`，旧包把两个 Server 的工具合并成一个列表：

```python
tools = await client.get_tools()
model_with_tools = init_chat_model("openai:gpt-4.1").bind_tools(tools)
```

工具名直接来自 Server，两个 Server 都叫 `query` 时会冲突。旧包支持
`tool_name_prefix=True` 自动加前缀；新包默认加 `{server}_{tool}`，
AgentScope 固定使用 `mcp__{server}__{tool}`。

### 8.2 「先读文件再查库」的调用链

用户只给一句自然语言，模型需要分两步：先读摘要拿季度，再查订单。

```mermaid
sequenceDiagram
    participant U as 用户
    participant A as Agent
    participant M as 模型
    participant F as filesystem Server
    participant D as analytics Server

    U->>A: 读取 report.md，按季度查已支付订单
    M-->>A: tool_call read_text_file
    A->>F: tools/call read_text_file
    F-->>A: 文本内容，含 Q3-2026
    A->>M: ToolMessage
    M-->>A: tool_call query_orders
    A->>D: tools/call query_orders
    D-->>A: 订单行
    A->>M: ToolMessage
    M-->>A: 汇总金额
    A-->>U: 最终回答
```

这条链成立的前提是文件内容里有结构化线索，数据库工具的参数能表达这个线索。
工具描述写清楚「`quarter` 形如 `Q3-2026`」，模型才不容易传错。

### 8.3 关键日志与预期输出

在 `graph.ainvoke` 返回后按消息类型打印，足以复盘整条链：

```python
for message in result["messages"]:
    kind = message.__class__.__name__
    if kind == "AIMessage":
        print("AI tool_calls:", message.tool_calls)
    elif kind == "ToolMessage":
        print("TOOL", message.name, "->", str(message.content)[:300])
```

预期输出示意，实际 id 与金额取决于数据：

```text
AI tool_calls: [{'name': 'read_text_file', 'args': {'path': '/srv/agent/workspace/report.md'}, 'id': 'call_01'}]
TOOL read_text_file -> # 2026 Q3 经营摘要 ...
AI tool_calls: [{'name': 'query_orders', 'args': {'status': 'paid', 'quarter': 'Q3-2026'}, 'id': 'call_02'}]
TOOL query_orders -> [{"id": 1042, "quarter": "Q3-2026", "status": "paid", "total_cents": 128000}]
AI: Q3-2026 共有 3 笔已支付订单，合计 3560.00 元。
```

### 8.4 human-in-the-loop

规范对工具调用的要求是：涉及敏感操作时，客户端应当向用户确认，并保证用户有
拒绝调用的能力。文件 Server 带写工具，数据库 Server 只读，前者的确认需求更高。

LangGraph 可以用 `interrupt` 在工具执行前暂停，把调用参数交给人工审核，再恢复
执行；具体接入方式以当前版本文档为准。更简单的做法是在 `ToolNode` 外面包一层
审批函数，按工具名与参数做规则判断，命中写操作就阻塞。

数据库侧建议直接不提供写工具。审批只能降低误操作概率，把写能力从 Server 里
删掉才是确定性的边界。

## 九、常见工程问题

### 9.1 工具数量与上下文膨胀

MCP 官方客户端最佳实践把这个问题的解法叫 progressive discovery。做法是：
照常通过 `tools/list` 拉取工具定义但暂不注入上下文，先给模型一个轻量的
`search_tools` 元工具，只返回名称与一句描述，选中后再单独取完整 schema 执行。
推荐用上下文窗口的百分比做阈值，例如 1%~5%；工具定义占比小时直接全量加载，
超过阈值再切换。实现分三层：catalog 负责搜索，inspect 取单个工具的完整定义，
execute 负责调用。官方还给了几条配套建议：

| 建议 | 作用 |
| --- | --- |
| 提供多个详细级别 | 模型可以按需选择只要名称、名称加描述、完整 schema |
| 监听 `list_changed` | 收到 `notifications/tools/list_changed` 后重建索引 |
| 按 Server 分组 | 让模型理解工具之间的来源关系 |

### 9.2 工具名冲突

三个层面的命名策略：

- Server 内：工具名唯一，规范建议只使用字母、数字、下划线、连字符与点，
  长度 1~128；
- 框架内：LangChain 新包加 `{server}_{tool}`，AgentScope 加
  `mcp__{server}__{tool}`；
- 网关上：可以再叠加租户或环境前缀，例如 `prod_analytics_query_orders`。

旧包默认不加前缀，两个 Server 都有 `search` 时会出现重名，接入前应显式检查
工具名清单。

### 9.3 超时与取消

规范的安全建议里明确要求客户端为工具调用实现超时。工程上分三层：单次调用
超时，防止模型等待卡死的 Server；会话建立超时，防止 stdio 子进程启动失败后
无限挂起；整轮 Agent 超时，防止模型反复重试。

超时后要取消底层请求并清理会话，否则连接会留在半开状态。取消语义以当前版本
文档为准，stdio Server 还要注意子进程回收。

### 9.4 处理 `isError`

MCP 把错误分成两类：**协议错误**指 JSON-RPC 层的错误，例如未知工具、请求结构
不合法；**工具执行错误**指结果里的 `isError: true`，例如参数越界、业务校验失败。

规范建议把工具执行错误原样交给模型，让它有机会自我修正；协议错误交给模型
通常也修不好。两者不要混成一个笼统的「调用失败」。

框架侧的默认行为不一样。旧包默认 `handle_tool_errors=True`，把 `isError` 转成
`status="error"` 的 ToolMessage；新包 `langchain.mcp` 把这一行为固定下来，不再
提供开关。AgentScope 的结果转换以当前版本文档为准。统一原则是：执行错误进
模型上下文，传输错误抛异常并中止本轮。

### 9.5 多 Server 生命周期管理

| 形态 | 连接时机 | 关闭时机 | 风险 |
| --- | --- | --- | --- |
| 进程级常驻 | 应用启动 | 应用退出 | 子进程泄漏、连接僵死 |
| 请求级临时 | 每次任务 | 任务结束 | 启动开销、冷启动延迟 |
| 混合 | 常驻核心 Server，按需连其他 | 按需断开 | 状态管理复杂 |

AgentScope 的 stateful 客户端需要显式 `connect()` 与 `close()`，stateless HTTP
每次调用临时建会话。LangChain 旧包默认每次工具调用新建一个 `ClientSession`，
也可以用 `client.session("analytics")` 显式持有会话；新包 `MCPAdapter` 每个工具
调用各自开会话。无论哪种形态，都要保证异常路径能关闭连接，Python 里用
`AsyncExitStack` 或 `try/finally` 统一收口。

## 十、小结

- 接入位置有三种：Host 内嵌 client、框架适配层、自建工具网关，选择依据是
  连接由谁持有、权限边界放在哪一层。
- `langchain-mcp-adapters` 已归档，新项目用 `langchain[mcp]>=1.4.0` 的
  `MCPAdapter`；旧项目可以继续用 0.3.x 的 `MultiServerMCPClient`，但要锁版本。
- 旧包用 `get_tools()`、`get_prompt()`、`get_resources()` 读取三类能力，
  没有 `get_prompt_tools()`；新包只包装工具，提示词与资源走 FastMCP client。
- LangGraph 的接线是 `StateGraph` + `ToolNode` + `tools_condition`，模型侧
  必须 `bind_tools`，工具节点名默认叫 `tools`。
- AgentScope 用 `MCPClient` 加 `Toolkit(mcps=[...])`，stateful 先 `connect()`
  再建 Toolkit，工具名固定为 `mcp__{server}__{tool}`。
- 文件与数据库拆成两个 Server，换来的是权限边界、故障隔离与复用能力。官方
  filesystem 是参考实现，只授权必要目录，并按需裁掉写工具。
- 自写数据库 Server 的四条底线：只读连接、表名白名单、参数化查询、行数上限。
- 工具变多后上 progressive discovery；执行错误（`isError`）交给模型自纠，
  传输错误抛异常，超时、取消与连接关闭都要有明确的收口路径。
