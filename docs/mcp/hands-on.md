# 4 快速上手：跑通第一个 MCP Server

用 Python 跑通 MCP（Model Context Protocol）stdio（标准输入输出）最小闭环：FastMCP 注册一个工具（Tool）与一个只读 Resource。客户端完成 initialize 与 tools/call，再接入 Claude Desktop 与 Inspector。

前几篇拆过概念、消息格式与生命周期，这里直接动手。代码按 2025-11-25 版文档的 API 写；市面上大量现成 server、SDK 教程与 Claude Desktop 仍在使用这一代协议，2026-07-28 版换了包名与服务端入口，差异集中在第八节说明。

## 一、SDK 选型

### 1.1 官方 SDK 全表

MCP 官方维护多语言 SDK，按功能完整度、协议支持范围与维护承诺分为 Tier 1、Tier 2、Tier 3。官方 SDK 页面给出的清单如下。

| SDK | 官方仓库 | 层级 |
| --- | --- | --- |
| TypeScript | `modelcontextprotocol/typescript-sdk` | Tier 1 |
| Python | `modelcontextprotocol/python-sdk` | Tier 1 |
| C# | `modelcontextprotocol/csharp-sdk` | Tier 1 |
| Go | `modelcontextprotocol/go-sdk` | Tier 1 |
| Rust | `modelcontextprotocol/rust-sdk` | Tier 1 |
| Ruby | `modelcontextprotocol/ruby-sdk` | Tier 1 |
| Java | `modelcontextprotocol/java-sdk` | Tier 2 |
| Swift | `modelcontextprotocol/swift-sdk` | Tier 3 |
| PHP | `modelcontextprotocol/php-sdk` | Tier 3 |
| Kotlin | `modelcontextprotocol/kotlin-sdk` | Tier 3 |

做技术选型时，Tier 1 是默认起点：文档与示例更完整，维护投入更高，遇到问题时能对照的官方材料更多。Java 归在 Tier 2，Swift、PHP、Kotlin 归在 Tier 3；三个层级的差异来自官方对功能覆盖与维护投入的评级，具体定义见官方 SDK Tiering System 页面。

### 1.2 两代 API

SDK 与规范同步演进。2025-11-25 代文档对应 Python SDK 1.x 的 `FastMCP` 与 TypeScript 的 `@modelcontextprotocol/sdk`；2026-07-28 代文档已经换成新入口。

| 项目 | 2025-11-25 代 | 2026-07-28 代 |
| --- | --- | --- |
| Python 包 | `mcp[cli]` 1.x | `mcp[cli]` 2.x |
| Python 服务端类 | `FastMCP`（`mcp.server.fastmcp`） | `MCPServer`（`mcp.server`） |
| TypeScript 包 | `@modelcontextprotocol/sdk` | `@modelcontextprotocol/server`、`@modelcontextprotocol/client` |
| TypeScript stdio 入口 | `new StdioServerTransport()` 加 `server.connect()` | `serveStdio(createServer)` |
| 生命周期 | `initialize` 握手 | `server/discover`，无 `initialize` |

本篇使用左列。Claude Desktop 与大量社区 server 仍按 `initialize` 握手工作，按这一代文档起步最容易对上现成例子。右列的代码不能直接套用左列的包名与导入路径。

### 1.3 固定主版本

教程代码与 SDK 主版本必须对齐。Python 端把依赖限制在 1.x，TypeScript 端把 SDK 限制在 1.x；锁文件一起提交，团队与 CI 才会用同一套 API。

```bash
# Python 项目
uv add "mcp[cli]>=1.2,<2"

# TypeScript 项目
npm install @modelcontextprotocol/sdk@^1 zod@3
```

升级到 2026 代时，先读对应版本文档，再改导入路径、服务端入口与传输启动方式。把 `mcp` 升到 2.x 后，`FastMCP` 这套导入路径不再出现在 2026 文档中，代码需要按新入口改写。

## 二、环境准备

### 2.1 Python

官方 2025-11-25 页要求 Python 3.10 以上、Python MCP SDK 1.2.0 以上。用 uv 建项目与虚拟环境：

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh

uv init mcp-demo
cd mcp-demo
uv venv
source .venv/bin/activate
uv add "mcp[cli]>=1.2,<2"
touch server.py client.py
```

Windows 的激活命令是 `.venv\Scripts\activate`，uv 安装脚本换成官方页给出的 PowerShell 一行命令。装完重启终端，确保 `uv` 进入 PATH。

`uv add` 会写入 `pyproject.toml` 并生成 `uv.lock`；`uv run` 自动使用项目环境，不需要每次手动激活。

### 2.2 Node

TypeScript 对照与 Inspector 需要 Node。官方不同页面给出的下限不一致，按用途取较严的值。

| 用途 | 文档来源 | 版本要求 |
| --- | --- | --- |
| 2025-11-25 TypeScript server | build-server | Node 16 以上 |
| 2025-11-25 TypeScript client | build-client | Node 17 以上 |
| 2026-07-28 TypeScript server 与 client | build-server、build-client | Node 20 以上 |
| MCP Inspector | Inspector 仓库 README | Node 22.19.0 以上 |

Node 16 与 17 已结束维护。实际装 Node 22.19.0 以上，一个版本同时满足 TypeScript server 与 Inspector。检查版本：

```bash
node --version
npm --version
```

Python server 本身不依赖 Node；装 Node 只影响第六节与第七节。

## 三、最小 stdio Server

### 3.1 项目结构

```text
mcp-demo/
├── pyproject.toml
├── uv.lock
├── server.py
└── client.py
```

`server.py` 是服务端，`client.py` 是验证用客户端，两个文件放在同一个 uv 项目里，共享同一套依赖。

### 3.2 完整代码

```python
import json
import logging

from mcp.server.fastmcp import FastMCP

logging.basicConfig(level=logging.WARNING)
logger = logging.getLogger(__name__)

mcp = FastMCP("demo")


@mcp.tool()
def add(a: int, b: int) -> int:
    """Add two integers and return the sum."""
    logger.info("add called with a=%s b=%s", a, b)
    return a + b


@mcp.resource("config://server")
def server_config() -> str:
    """Return the server configuration as JSON."""
    return json.dumps(
        {"name": "demo", "transport": "stdio", "version": "0.1.0"},
        ensure_ascii=False,
    )


def main() -> None:
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
```

### 3.3 代码说明

`FastMCP("demo")` 创建服务端实例，名字会出现在客户端看到的 server info 里。`@mcp.tool()` 把普通函数注册成工具：参数类型注解生成 input schema，docstring 生成工具描述。客户端调用 `add` 时，FastMCP 负责参数校验、调用函数、把返回值包装成 content block。

`@mcp.resource("config://server")` 注册一个静态资源。资源函数返回字符串，客户端按 URI 读取；这条路径只做读取，不产生副作用。需要执行动作、写文件、发请求的能力放 Tool 里，需要提供给模型读取的数据放 Resource 里。

`mcp.run(transport="stdio")` 启动 stdio 传输：JSON-RPC 消息走 stdin 与 stdout。进程启动后没有输出，停在 stdin 上等待客户端。按 Ctrl+C 结束。

日志用标准库 `logging`，默认输出到 stderr。`print()` 默认写 stdout，会与 JSON-RPC 消息混在一起，客户端会解析失败。确实要临时打印，先 `import sys`，再用 `print(..., file=sys.stderr)`，并且记得删掉。

stdio server 的另一条纪律：检查第三方库的启动日志。有些库默认往 stdout 打 banner 或警告，一样会污染协议流。

### 3.4 启动

```bash
uv run server.py
```

终端没有输出属于正常现象。server 在等客户端发 `initialize`，不会主动打印提示。验证工作交给下一节的客户端或第六节的 Inspector。

## 四、手写客户端验证

官方 build-client 教程用 `ClientSession` 包住 stdio 流，先 `initialize()`，再 `list_tools()`，最后 `call_tool()`。下面的脚本保留这条主线，去掉 LLM 部分，只验证 server 是否按协议工作。

### 4.1 客户端代码

```python
import asyncio
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python client.py <path_to_server_script>")
        sys.exit(1)

    server_params = StdioServerParameters(
        command=sys.executable,
        args=[sys.argv[1]],
        env=None,
    )

    async with stdio_client(server_params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()

            response = await session.list_tools()
            print(
                "Connected to server with tools:",
                [tool.name for tool in response.tools],
            )

            result = await session.call_tool("add", {"a": 2, "b": 3})
            for block in result.content:
                if block.type == "text":
                    print("add(2, 3) =", block.text)


if __name__ == "__main__":
    asyncio.run(main())
```

`command=sys.executable` 让子进程使用当前虚拟环境的 Python，避免 `python` 与 `python3` 指向不同解释器。官方教程按扩展名选择 `"python"` 或 `"node"`；脚本化验证时，`sys.executable` 更稳。

`stdio_client` 拉起子进程并返回读写流，`ClientSession` 在这对管道上发 JSON-RPC。两个 `async with` 退出时会关闭 session、结束子进程。

### 4.2 预期输出

```text
Connected to server with tools: ['add']
add(2, 3) = 5
```

第一行来自 `tools/list`，第二行来自 `tools/call`。看到这两行，工具注册、schema 生成、参数校验、调用分发与结果序列化都通了。server 的 `logger.info` 默认不输出；把日志级别调到 INFO 后，日志会出现在 stderr，和标准输出分开。

运行方式：

```bash
uv run client.py server.py
```

### 4.3 客户端调用与协议方法

| 客户端调用 | JSON-RPC 方法 | 作用 |
| --- | --- | --- |
| `session.initialize()` | `initialize` | 协商协议版本与能力 |
| `session.list_tools()` | `tools/list` | 取工具名、描述与 input schema |
| `session.call_tool("add", {...})` | `tools/call` | 执行工具并取 content |

客户端的 `call_tool` 返回 `CallToolResult`，`content` 是内容块列表。文本结果在 `TextContent` 块里，读 `.text` 之前先判断 `block.type == "text"`。

连接失败时，先确认 server 能单独启动，再检查路径与解释器。`FileNotFoundError` 多半是脚本路径问题；`ModuleNotFoundError` 说明子进程用的 Python 没有装 `mcp`。

## 五、接入 Claude Desktop

Claude Desktop 是 MCP host（宿主）：它读取配置，拉起本地 server 子进程，把工具列表交给模型，并在调用前请求用户批准。

### 5.1 配置文件路径

| 系统 | 配置文件 |
| --- | --- |
| macOS | `~/Library/Application Support/Claude/claude_desktop_config.json` |
| Windows | `%APPDATA%\Claude\claude_desktop_config.json` |

[2026-07-28 版连接指南](https://modelcontextprotocol.io/docs/2026-07-28/develop/connect-local-servers)只列出 macOS 与 Windows 的路径；Linux 版 Claude Desktop 的配置位置以客户端文档为准。本篇以 macOS 与 Windows 为主。

### 5.2 写入 mcpServers

```json
{
  "mcpServers": {
    "demo": {
      "command": "uv",
      "args": [
        "--directory",
        "/ABSOLUTE/PATH/TO/PARENT/FOLDER/mcp-demo",
        "run",
        "server.py"
      ]
    }
  }
}
```

`demo` 是显示在 Claude Desktop 里的名字，可以改成别的。`--directory` 指向包含 `server.py` 的绝对路径，`run server.py` 让 uv 在该项目环境里启动。

Windows 的配置只需要换路径：

```json
{
  "mcpServers": {
    "demo": {
      "command": "uv",
      "args": [
        "--directory",
        "C:\\ABSOLUTE\\PATH\\TO\\PARENT\\FOLDER\\mcp-demo",
        "run",
        "server.py"
      ]
    }
  }
}
```

JSON 里的 Windows 路径用双反斜杠或正斜杠。

GUI 应用的 PATH 往往比终端短，`command: "uv"` 可能找不到。用 `which uv`（macOS 与 Linux）或 `where uv`（Windows）取绝对路径填进 `command`，例如 macOS 上通常是 `/Users/you/.local/bin/uv`。

配置文件语法错误、路径不存在、命令找不到，都会让 server 不出现在界面里。先确认 JSON 能解析，再确认路径是绝对路径。

### 5.3 重启与日志

保存后完全退出 Claude Desktop，再重新打开。macOS 用 Cmd+Q，Windows 从托盘或菜单退出；只关窗口不一定会退出进程，配置可能不会重新加载。

启动后，点开对话输入框左下角的连接器入口，在 Connectors 列表里应看到 `demo`。选中后能看到 `add` 工具；资源是否展示取决于客户端版本。MCP 相关 UI 只在至少一个 server 正确配置后出现。

连不上时先看日志：

```bash
tail -n 20 -f ~/Library/Logs/Claude/mcp*.log
```

macOS 日志目录是 `~/Library/Logs/Claude`，Windows 是 `%APPDATA%\Claude\logs`。`mcp.log` 记录连接与启动失败，`mcp-server-demo.log` 记录该 server 的 stderr，Python traceback 通常在这里。

### 5.4 安全提示

- 配置里的 `command` 会以当前用户权限执行。只添加你愿意在终端里手动运行的 server。
- 第三方 server 先读 README 与源码，确认它会访问哪些目录、网络地址与凭据。
- 密钥放在 `env` 字段，不要拼进 `args`；`args` 会出现在进程列表与配置文件里。
- Claude Desktop 在每次工具调用前请求批准。批准前看清工具名、参数与目标路径。
- filesystem 类 server 的目录参数就是访问边界，只给必要的目录。
- 配置文件是明文，不要提交到仓库，也不要把含 token 的配置贴到公开 issue。

## 六、MCP Inspector 调试

Inspector 是官方提供的调试工具，包名 `@modelcontextprotocol/inspector`。它能在浏览器里列出 tools、resources、prompts，手工填参数调用，并查看 JSON-RPC 往返。要求 Node 22.19.0 以上。

### 6.1 启动

```bash
cd mcp-demo
npx @modelcontextprotocol/inspector uv run server.py
```

命令会启动一个本地 web 服务，打印带本次会话 token 的 URL，并尝试打开浏览器。token 是本次会话的访问凭证，不要贴到公开地方。Inspector 会自己拉起 server，不需要另开终端先跑 `server.py`。

### 6.2 调试顺序

1. 点 Connect，确认状态变成 connected。
2. 打开 Tools，点 List Tools，应看到 `add`。
3. 选中 `add`，填 `a=2`、`b=3`，点 Run，结果区应出现 `5`。
4. 打开 Resources，读 `config://server`，应看到那段 JSON 字符串。
5. 打开监控侧栏，对照 `tools/list` 与 `tools/call` 的请求和响应。

CLI 模式适合放进脚本做 smoke test：

```bash
npx @modelcontextprotocol/inspector --cli uv run server.py --method tools/list
```

Inspector 默认按 legacy（2025 代）协议连接，正好覆盖本篇的 server。换到 2026 代 server 时，需要按 Inspector 的 protocol era 文档切换。

## 七、TypeScript 最小 Server 对照

同一套能力换到 TypeScript，工具注册思路一致，包名与启动方式不同。这一节按 2025-11-25 代 SDK 写，方便与前面的 Python 代码对照。

### 7.1 初始化

```bash
mkdir mcp-demo-ts
cd mcp-demo-ts
npm init -y
npm install @modelcontextprotocol/sdk@^1 zod@3
npm install -D @types/node typescript
mkdir src
touch src/index.ts
```

在 `package.json` 里补上 ESM 类型与构建脚本：

```json
{
  "type": "module",
  "scripts": {
    "build": "tsc && chmod 755 build/index.js"
  }
}
```

Windows 的 cmd 与 PowerShell 没有 `chmod`，把 `build` 脚本改成 `tsc` 即可。

`tsconfig.json` 基于官方教程的 Node16 配置，补上 `types` 让 `process` 有类型：

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "types": ["node"],
    "outDir": "./build",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules"]
}
```

### 7.2 核心代码

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
  name: "demo",
  version: "1.0.0",
});

server.registerTool(
  "add",
  {
    description: "Add two integers and return the sum",
    inputSchema: {
      a: z.number().describe("First addend"),
      b: z.number().describe("Second addend"),
    },
  },
  async ({ a, b }) => {
    return {
      content: [{ type: "text", text: String(a + b) }],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("demo MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error in main():", error);
  process.exit(1);
});
```

### 7.3 构建与接入

```bash
npm run build
node build/index.js
```

构建产物在 `build/index.js`。接 Claude Desktop 时，把 `command` 改成 `node`，`args` 指向这个文件的绝对路径；其余配置结构与 Python 版一致。

TypeScript 的 stdout 纪律与 Python 相同：`console.log()` 写 stdout，会破坏 JSON-RPC；日志用 `console.error()`。

## 八、2026-07-28 代写法差异

::: warning 2026-07-28 代 SDK 换了入口
2026-07-28 版文档对应的 SDK 与本文代码不兼容：

- Python SDK 要求 2.0.0 以上，服务端类从 `FastMCP` 换成 `MCPServer`，导入路径是 `mcp.server`。
- TypeScript 拆成 `@modelcontextprotocol/server` 与 `@modelcontextprotocol/client`，stdio 入口改成 `serveStdio(createServer)`，`inputSchema` 用 `z.object({...})`。
- 协议层移除了 `initialize` 握手，改用 `server/discover` 与每请求 `_meta`；`ping` 也在这个版本中删除。

`serveStdio` 会同时协商两代协议；手写 `server.connect(new StdioServerTransport())` 的 server 只服务 2025 代客户端。
:::

对应的 Python 入口变成：

```python
from mcp.server import MCPServer

mcp = MCPServer("demo")


@mcp.tool()
def add(a: int, b: int) -> int:
    """Add two integers and return the sum."""
    return a + b


if __name__ == "__main__":
    mcp.run(transport="stdio")
```

TypeScript 侧从 `@modelcontextprotocol/server` 导入 `McpServer`，从 `@modelcontextprotocol/server/stdio` 导入 `serveStdio`；工具注册的 `inputSchema` 改成 `z.object({ a: z.number(), b: z.number() })`。其余注册逻辑与第七节接近。

升级前先确认三件事：依赖是否切到 2026 代包名与主版本；客户端是否支持 `server/discover`；Inspector 是否用 `--protocol-era modern`。三项都对齐，再改代码。

## 九、小结

- 选型从官方 Tier 1 SDK 起步；本篇代码锁定 2025-11-25 代 API，Python 用 `mcp[cli]>=1.2,<2`，TypeScript 用 `@modelcontextprotocol/sdk@^1`。
- stdio server 的 stdout 只承载 JSON-RPC。`print()` 会污染协议流，日志统一走 stderr。
- FastMCP 用类型注解与 docstring 生成工具 schema；Resource 承载只读数据，Tool 承载动作。
- 客户端的 `initialize`、`tools/list`、`tools/call` 是验证 server 的最短路径，`add(2, 3) = 5` 说明链路通了。
- Claude Desktop 配置使用绝对路径，改完完全退出重启；连不上先看 `mcp.log` 与 `mcp-server-*.log`。
- Inspector 用 `npx @modelcontextprotocol/inspector` 启动，能手工调用工具、读取资源、查看报文。
- 2026-07-28 代换了包名、服务端类与生命周期；升级时按对应版本文档改入口，并确认客户端与 Inspector 的 protocol era。
