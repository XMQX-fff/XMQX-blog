# 8 常见坑与排错手册

这一篇按「现象 → 原因 → 排查 → 修复」组织，覆盖从客户端配置到工具逻辑的十二类高频问题，每一节都给可直接执行的命令或最小代码片段。

协议细节以官方规范为准，涉及 2025-11-25 与 2026-07-28 两代差异的地方单独说明。标「工程经验」的段落来自实际部署，官方页面没有对应条款。

排错的核心方法是分层：先把问题压到某一层，再在该层内做最小复现。跨层猜原因，通常会把一个路径问题拖成半天。

## 一、排错总原则：先分层

### 1.1 现象

客户端里看不到 server；工具列表为空；调用后一直转圈；日志出现 JSON 解析错误；Inspector 能连上，目标客户端连不上；改了一行配置后全部失效。这些症状看起来都像协议不兼容，实际原因分布很散。

### 1.2 原因

MCP 连接是一条链，任何一环断了，上层只能看到「没连上」。下面这张分层表是工程经验，官方只给了连接问题的排查顺序。

| 层 | 关注点 | 常见故障 | 第一手证据 |
| --- | --- | --- | --- |
| 客户端配置 | JSON 语法、命令、参数、env | 配置未加载、路径错误 | 客户端配置与日志 |
| 进程 | 可执行文件、cwd、环境变量、退出码 | ENOENT、启动即退出 | 进程状态、stderr |
| 传输 | stdio 分帧、HTTP 头、SSE、代理 | 解析失败、超时、断流 | 原始字节、curl |
| 报文 | JSON-RPC 结构、版本、`_meta`、错误码 | `-32602`、`-32020` | 请求与响应 JSON |
| 工具逻辑 | 参数校验、业务异常、返回结构 | `isError`、schema 不符 | 服务端业务日志 |

### 1.3 排查

官方给的顺序是：看客户端日志、确认进程在跑、用 Inspector 单测、核对协议版本、检查每请求 `_meta`。由外到内，先排环境再动协议。

```bash
tail -n 20 -F ~/Library/Logs/Claude/mcp*.log
ps -eo pid,ppid,stat,etime,cmd | grep -E 'your-server|mcp' | grep -v grep
npx @modelcontextprotocol/inspector node /abs/path/to/server/index.js
```

只跑一次工具列表用 `npx @modelcontextprotocol/inspector --cli node /abs/path/to/server/index.js --method tools/list --format json`。远程 HTTP 换成 `--server-url` 与 `--transport http`。Windows 的日志目录是 `%APPDATA%\Claude\logs`，用 `type "$env:AppData\Claude\logs\mcp*.log"` 查看。

### 1.4 修复

用最小配置复现：只留一个 server、最短参数、绝对路径、显式 env。每次只改一个变量，改完重启客户端。检查顺序固定成五步：日志最后 20 行、手动执行 command + args、Inspector 跑 `tools/list`、双方协议版本、失败请求的 `_meta` 与 HTTP 头。这五步能把大部分问题挡在工具逻辑层之外。

## 二、stdio 编码问题

### 2.1 现象

终端里正常，接进客户端就报 JSON 解析错误；中文变问号；日志出现 `invalid character`；带图片的工具一调用，整条连接断掉。

### 2.2 原因

规范要求 JSON-RPC 消息 **MUST** 是 UTF-8，stdio 服务端的 `stdout` 只能出现合法 MCP 消息，`stderr` 可写任意 UTF-8 日志。

常见成因：源码编码有误；Windows 控制台默认 GBK/CP936（工程经验）；把二进制直接写进 `stdout`；输出带 BOM 或 ANSI 颜色码。BOM 和颜色码都是 JSON 之外的多余字节，客户端取出一行后第一个字符不等于 `{` 就失败。

### 2.3 排查

抓原始字节，别只看终端渲染：

```bash
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \
  | ./your-server 2>/tmp/mcp.err | xxd | head -40
```

确认能否按 UTF-8 解码、有没有 BOM 或 NUL：

```bash
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \
  | ./your-server 2>/dev/null > /tmp/mcp.out
python3 - <<'PY'
from pathlib import Path
raw = Path('/tmp/mcp.out').read_bytes()
print('bom:', raw.startswith(b'\xef\xbb\xbf'), 'nul:', b'\x00' in raw)
print(raw.decode('utf-8')[:200])
PY
```

Windows 上先看代码页与 Python 默认编码：`chcp`、`python -c "import sys; print(sys.stdout.encoding)"`。

### 2.4 修复

Python 入口显式固定编码：

```python
import sys
sys.stdin.reconfigure(encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8", newline="\n")
sys.stderr.reconfigure(encoding="utf-8")
```

写文件用 `encoding="utf-8"`，别用 `utf-8-sig`。二进制走 base64，放进 `blob` 或 `image` 内容块。Node 侧保证写出的是 Buffer：`process.stdout.write(Buffer.from(JSON.stringify(message) + "\n", "utf8"))`。

Windows 配置里补 `PYTHONUTF8=1` 与 `PYTHONIOENCODING=utf-8` 两个环境变量（工程经验），命令指向 Python 的绝对路径。

## 三、stdio 缓冲与刷新

### 3.1 现象

终端里输出立刻出现，被客户端拉起后第一条响应后就没动静。工具进度日志延迟很久才出现，或者进程退出时才一次性刷出。客户端表现为请求超时。

### 3.2 原因

标准输出接管道时，多数运行时把行缓冲切成块缓冲。`print` 写进缓冲区，没有换行触发刷新，数据停在用户态。

第二类原因是日志库写错流。Python 的 `logging.basicConfig()` 默认走 `stderr`，显式写 `stream=sys.stdout` 就会和协议消息抢同一条通道。第三方库导入时打印 banner 也会污染 `stdout`。

第三类是启动方式，`python server.py` 默认带缓冲，`python -u server.py` 才无缓冲。

### 3.3 排查

比较接终端与接管道的行为差异：

```bash
./your-server            # 直接跑
./your-server | cat      # 接管道
stdbuf -o0 -e0 ./your-server
PYTHONUNBUFFERED=1 ./your-server
```

看进程写到哪个 fd 可以用 `strace -f -e trace=write -s 200 ./your-server`（工程经验，Linux）。

### 3.4 修复

关键输出后刷新：

```python
import json
import sys

def send(message: dict) -> None:
    sys.stdout.write(json.dumps(message, ensure_ascii=False) + "\n")
    sys.stdout.flush()
```

日志统一走 `stderr`，并覆盖第三方库的 handler：

```python
import logging
import sys

logging.basicConfig(level=logging.INFO, stream=sys.stderr,
                    format="%(asctime)s %(levelname)s %(name)s %(message)s")
```

客户端配置的 `args` 里直接加 `-u`，例如 `["-u", "/abs/path/server.py"]`。Node 侧避免在协议路径上用 `console.log`，它写 `stdout`；日志改用 `console.error` 或结构化 logger。

## 四、stdio 进程生命周期

### 4.1 现象

配置写对了，客户端里就是没有这个 server；手动执行同一条命令能跑；日志提示 `spawn ... ENOENT`；读文件的工具在 Linux 正常，macOS 报找不到；server 启动几秒后消失；客户端退出后残留一堆进程。

### 4.2 原因

官方文档指出，客户端拉起 stdio server 时工作目录可能未定义，macOS 上可能表现为 `/`，配置里的相对路径会解析到意外位置。环境变量也只继承有限子集，具体集合与平台有关；GUI 启动的子进程 `PATH` 往往比终端短，`npx`、`uvx`、`node` 都可能找不到。

进程提前退出的常见原因是未捕获异常、stdin 读到 EOF、依赖缺失、文件锁冲突。客户端只拿到退出码，真正的错误在 `stderr`。关闭顺序也会出问题：客户端先关 stdin 再等退出，server 没处理 EOF 就会挂到被强杀。

### 4.3 排查

用客户端同款环境手动跑，先模拟空环境再模拟未定义的工作目录：

```bash
env -i PATH=/usr/local/bin:/usr/bin:/bin HOME="$HOME" /abs/path/to/your-server
cd / && /abs/path/to/your-server
```

启动时把关键信息写到 `stderr`：

```python
import os, sys
print(f"cwd={os.getcwd()}", file=sys.stderr)
print(f"PATH={os.environ.get('PATH')}", file=sys.stderr)
print(f"argv={sys.argv}", file=sys.stderr)
```

检查退出码与残留进程：

```bash
/abs/path/to/your-server; echo "exit=$?"
ps -eo pid,ppid,stat,cmd | grep your-server | grep -v grep
```

### 4.4 修复

`command`、`args`、资源目录、`.env` 全部用绝对路径，例如 `command` 填 `/usr/local/bin/npx`，`args` 里直接放 `/Users/username/data`。

服务端内部别信 `cwd`，相对资源按源文件位置解析：

```python
from pathlib import Path
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
```

环境显式传入 `MYAPP_API_KEY` 与 `PATH`，别依赖登录 shell。

异常写 `stderr` 并以非零码退出，客户端日志里才有线索；入口用 `try/except` 包住 `run()`，在 `except` 里 `traceback.print_exc(file=sys.stderr)`，然后 `raise SystemExit(1)`。

处理 stdin EOF，循环结束代表输入流关闭，进程自然退出，清理放在 `finally`。

## 五、stdio 分帧与消息边界

### 5.1 现象

工具返回多行文本后客户端报解析错误；连续调用两次，第二次的响应被拼到第一行后面；超大结果传到一半断掉；Inspector 只看到第一条消息。

### 5.2 原因

stdio 的分帧规则只有一条：消息按换行分隔，消息内部 **MUST NOT** 包含嵌入换行；服务端不得向 `stdout` 写任何非 MCP 消息。

破坏规则的写法：`json.dumps(obj, indent=2)` 美化输出；在消息间打印分隔线或空行；一次写入多个 JSON 对象；序列化后忘了补 `\n` 导致两条消息粘连；消息体超过管道缓冲区或客户端单行上限。JSON 字符串里的换行会转义成 `\n` 两个字符，不会破坏分帧。完整的分帧对比见 [传输模式深度对比](/mcp/transport-deep)。

### 5.3 排查

逐行解析，定位第一条坏消息：

```bash
./your-server > /tmp/mcp.out 2>/tmp/mcp.err
python3 - <<'PY'
import json
from pathlib import Path
for n, line in enumerate(Path('/tmp/mcp.out').read_text('utf-8').splitlines(), 1):
    try:
        json.loads(line)
    except Exception as exc:
        print(f'line {n} bad: {exc}', repr(line[:200])); break
else:
    print('all lines are valid JSON')
PY
```

统计行长并检查粘连，用 `grep -c '}{' /tmp/mcp.out` 看有没有一次写入多条。

### 5.4 修复

序列化保持紧凑，一条消息一次写出：

```python
import json, sys

def send(message: dict) -> None:
    line = json.dumps(message, ensure_ascii=False, separators=(",", ":"))
    if "\n" in line or "\r" in line:
        raise ValueError("embedded newline in serialized message")
    sys.stdout.write(line + "\n")
    sys.stdout.flush()
```

Node 侧同理，`JSON.stringify` 后检查 `/[\r\n]/`，再 `process.stdout.write(line + "\n")`。

结果特别大时别硬塞进一条响应，优先返回资源链接让客户端走 `resources/read`，或者分页、分块。客户端单条消息上限没有统一规定，工程上按 1 MB 量级做预算（工程经验）。

## 六、Claude Desktop / 客户端配置类坑

### 6.1 现象

改完 `claude_desktop_config.json`，重启客户端，server 还是不出现；界面上没有工具入口；Windows 日志里出现 `ENOENT` 和字面量 `${APPDATA}`；手动执行同一条命令完全正常。

### 6.2 原因

坑集中在五处：JSON 语法错误（注释、尾逗号、中文引号）；路径含空格或反斜杠没转义；GUI 找不到 `npx`；配置引用了 `%APPDATA%` 但客户端没有展开；只关窗口没退出进程，配置没有重新加载。

配置路径：macOS `~/Library/Application Support/Claude/claude_desktop_config.json`，Windows `%APPDATA%\Claude\claude_desktop_config.json`。

### 6.3 排查

先做 JSON 语法校验：

```bash
python3 -m json.tool < "$HOME/Library/Application Support/Claude/claude_desktop_config.json" > /dev/null
```

确认命令存在且 GUI 能看到：

```bash
command -v npx; command -v node; ls -l "$(command -v npx)"
```

Windows 用 `where.exe npx`、`where.exe node`、`echo $env:APPDATA`、`npm root -g`。再手动执行配置里的完整命令，包括每个参数。最后看日志：

```bash
tail -n 50 -F ~/Library/Logs/Claude/mcp*.log
```

### 6.4 修复

配置保持纯 JSON，别写注释和尾逗号。路径含空格时把整段路径作为一个数组元素：

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "/usr/local/bin/npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/Users/username/My Documents"]
    }
  }
}
```

包名以官方 servers 仓库的 filesystem 条目为准：`@modelcontextprotocol/server-filesystem`（[README](https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem)）。

Windows 下 `command` 指向 `npx.cmd` 的绝对路径，或直接 `node.exe` 加脚本。日志提示 `${APPDATA}` 时按官方文档在 `env` 里补展开值，例如 `"APPDATA": "C:\\Users\\user\\AppData\\Roaming\\"`，同时放入 `BRAVE_API_KEY` 这类业务变量。

官方文档强调 Node.js 与 `npx` 必须能被 GUI 进程找到；Windows 上确认 `npx` 在 `PATH` 中，必要时在 `command` 里写绝对路径，或按 [官方 servers 仓库](https://github.com/modelcontextprotocol/servers#readme)说明用 `cmd /c npx`。

改完配置要完全退出再启动：macOS 用 `Cmd+Q`，Windows 从托盘退出，关窗口不算。服务端代码改动同样需要重启客户端。

## 七、SSE 断线重连与消息丢失（2025 版）

### 7.1 现象

长耗时工具执行到一半，网络抖一下，客户端再也收不到结果；重连后进度通知重复或缺失；经过 nginx 的部署，SSE 流稳定在 60 秒左右被截断；换一台机器重放，响应和原请求对不上。

### 7.2 原因

2025-11-25 版把断线与取消分开：断线 **SHOULD NOT** 被解释为客户端取消，取消要显式发 `CancelledNotification`。

服务端可给 SSE 事件加 `id`，客户端重连带 `Last-Event-ID`，服务端据此重放该流此后的消息。约束有几条：事件 ID 在该会话的所有流中全局唯一（无会话时在该客户端的所有流中唯一）；事件 ID 应编码足够信息，让服务端关联回原流；服务端 **MUST NOT** 把应发往另一条流的消息重放到当前流；续传总是 HTTP GET 加 `Last-Event-ID`。

代理层是另一类问题。nginx 默认缓冲上游响应，SSE 事件被攒在缓冲区；`proxy_read_timeout` 默认 60 秒，长时间没数据就断开（工程经验）。

### 7.3 排查

用 `curl -N` 关掉客户端缓冲，观察 SSE 事件：

```bash
curl -N -sS -X POST https://api.example.com/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -H 'Mcp-Session-Id: <session-id>' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"slow_job","arguments":{}}}'
```

重连时带上最后收到的事件 ID：

```bash
curl -N -sS https://api.example.com/mcp -H 'Accept: text/event-stream' \
  -H 'MCP-Protocol-Version: 2025-11-25' \
  -H 'Mcp-Session-Id: <session-id>' -H 'Last-Event-ID: <last-event-id>'
```

检查代理配置：

```bash
nginx -T 2>/dev/null | grep -E 'proxy_buffering|proxy_read_timeout|proxy_cache'
```

### 7.4 修复

服务端为每条流维护独立游标，重放只发生在原流：

```python
STREAMS: dict[str, list[tuple[int, dict]]] = {}

def emit(stream_id: str, event_id: int, message: dict) -> None:
    STREAMS.setdefault(stream_id, []).append((event_id, message))
    write_sse(event_id=event_id, data=message)
```

客户端重连时先判断能否拿到原流，拿不到就发新请求。重放窗口按条数和时间双重限制（工程经验）。

代理层关闭响应缓冲、放宽读超时、允许分块：`proxy_buffering off`、`proxy_cache off`、`proxy_read_timeout 3600s`，并把 `proxy_http_version` 设为 `1.1`、`Connection` 置空。用 `nginx -T | grep -E 'proxy_buffering|proxy_read_timeout'` 核对实际生效的配置。

服务端在 SSE 响应头里加 `X-Accel-Buffering: no`。这个头在 2026-07-28 版写进了规范，2025 版部署里同样有效（工程经验）。

## 八、2026-07-28 的无续传

### 8.1 现象

服务端升级到 2026-07-28 后，客户端带 `Last-Event-ID` 重连收不到重放；原来的 GET 订阅端点返回 405；请求带 `Mcp-Session-Id` 没有反应；长任务中断后客户端一直等一个不会到来的响应。

### 8.2 原因

2026-07-28 版对 Streamable HTTP 做了大改：

- 移除 SSE 可续传与消息重投递，包括 `Last-Event-ID` 和事件 ID；
- 断流即丢失在途请求，客户端 **MUST** 用新请求 ID 重发；
- 移除协议级会话与 `Mcp-Session-Id`；
- 移除 HTTP GET 端点，改用 `subscriptions/listen`；
- 服务端不再主动发 JSON-RPC 请求，服务端到客户端交互走 MRTR 的 `InputRequiredResult`。

这一代把「断线后服务端补发」换成「客户端自己重发」。旧客户端按 2025 逻辑重连，会看到 405、空响应或一直挂起。

::: warning 版本分界
`Last-Event-ID`、`Mcp-Session-Id`、GET 订阅流属于 2025-11-25 及更早的 Streamable HTTP。2026-07-28 不再提供这些机制，混用两代实现是升级期最常见的故障源。
:::

### 8.3 排查

先确认双方实际使用的版本。2026 版看 `server/discover`：

```bash
curl -sS -X POST https://api.example.com/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}' \
  | python3 -m json.tool
```

确认 GET 是否已被移除，执行 `curl -i -sS https://api.example.com/mcp -H 'Accept: text/event-stream'`。2026 版服务端对 GET 与 DELETE 返回 405，属于预期行为。

### 8.4 修复

客户端把「续传」改成「重发」，并换新的 JSON-RPC `id`：

```python
import itertools, uuid

_ids = itertools.count(1)

def call_with_retry(client, method: str, params: dict, attempts: int = 3):
    last_error = None
    for _ in range(attempts):
        try:
            return client.request(next(_ids), method, params)
        except StreamBroken as exc:
            last_error = exc
            params = dict(params)
            params.setdefault("arguments", {})["idempotency_key"] = str(uuid.uuid4())
    raise last_error
```

幂等键属于工程经验。协议层只要求换新 ID，重发是否产生重复副作用由工具自己保证。

服务端按 2026 规则处理旧流量：GET 与 DELETE 返回 405，收到 `Mcp-Session-Id` 或 `Last-Event-ID` 就忽略，不铸造也不回显会话 ID。需要变更通知时，客户端发 `subscriptions/listen` 声明订阅类型，服务端在通知的 `_meta` 里带 `io.modelcontextprotocol/subscriptionId` 供客户端关联。

## 九、版本与能力协商失败

### 9.1 现象

初始化失败，日志里是 `-32602 Unsupported protocol version` 或 `-32022`；请求返回 `-32021`；HTTP 400 且响应体是 `-32020 HeaderMismatch`；Inspector 能列出工具，自己的客户端却报缺少字段。

### 9.2 原因

两代协议的协商机制不同：

| 场景 | 2025-11-25 | 2026-07-28 |
| --- | --- | --- |
| 版本不支持 | 初始化错误示例 `-32602`，`data.supported` 给候选 | `-32022`，`data` 里给 supported 列表 |
| 缺必填 `_meta` | 不适用，版本在 `initialize` 里 | `-32602`，HTTP 400 |
| 缺客户端能力 | 初始化阶段协商失败 | `-32021`，`data.requiredCapabilities` |
| HTTP 头与 body 不一致 | 头缺失或版本不支持返回 400 | `-32020`，HTTP 400 |
| 方法不存在 | JSON-RPC `-32601` | HTTP 404 + `-32601` |

2026 版的每个请求必须在 `_meta` 里带 `io.modelcontextprotocol/protocolVersion` 与 `io.modelcontextprotocol/clientCapabilities`，建议再带 `clientInfo`。HTTP 上还要求 `MCP-Protocol-Version`、`Mcp-Method`，`tools/call`、`resources/read`、`prompts/get` 额外要求 `Mcp-Name`。头与 body 必须一致，这是新增的强约束。两代生命周期细节见 [生命周期与通知、心跳、错误机制](/mcp/lifecycle)。

### 9.3 排查

抓一次完整请求，逐项核对：

```bash
curl -i -sS -X POST https://api.example.com/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: tools/call' -H 'Mcp-Name: get_weather' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_weather","arguments":{"location":"Boston"},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientInfo":{"name":"curl","version":"8"},"io.modelcontextprotocol/clientCapabilities":{}}}}'
```

检查响应头、HTTP 状态与 JSON-RPC 错误码是否自洽，用 `curl -sS -o /tmp/body.json -w '%{http_code}\n' ...` 保存 body 后 `python3 -m json.tool` 查看。2025 版先发 `initialize`，看返回的 `protocolVersion` 与 `capabilities`。

### 9.4 修复

客户端从服务端给出的候选里选双方都支持的版本，别硬编码：

```python
def negotiate(server_supported: list[str], client_supported: list[str]) -> str:
    for version in client_supported:
        if version in server_supported:
            return version
    raise RuntimeError(f"no common version: {server_supported}")
```

2026 版在每个请求上补齐 `_meta`，HTTP 头与 body 同源。把版本、`clientInfo`、`clientCapabilities` 收进一个构造函数集中产出，避免两处各写一份。

服务端声明能力要克制，需要 `elicitation` 而客户端没声明时返回 `-32021`，别默默降级。

跨代探测按规范走：2026 客户端在 stdio 上先发 `server/discover`；返回 `DiscoverResult` 就按现代版继续；返回 `-32022` 说明服务端是现代版但不支持该版本，从 `supported` 里选；返回其他错误或超时才回退 `initialize`。HTTP 上先发现代请求，遇到 400 先看响应体是否属于已知现代错误，确认不属于再回退。判断别只盯一个错误码，旧服务端对未知请求的报错是实现自定义的。

## 十、工具参数 schema 校验失败

### 10.1 现象

`tools/list` 能看到工具，一调用就报 `Invalid params`；Inspector 里手填参数能过，模型自动填就失败；`null` 被当成缺省值；数字变成字符串；多传一个字段就被拒；`structuredContent` 与 `outputSchema` 对不上。

### 10.2 原因

规范要求 `inputSchema` 是合法的 JSON Schema 对象，且不能为 `null`。没有 `$schema` 时默认按 2020-12 解释，也可以显式声明 draft-07。`tools/call` 的 `arguments` 本身是对象，schema 根节点通常写 `type: "object"`。schema 的完整写法见 [Tools：工具调用](/mcp/tools)。

常见错配：用 `zod` 定义参数，转换库版本不同生成的 schema 不同；无参数工具写成 `null` 或省略；可选字段只写 `optional()`，没处理显式 `null`；`integer` 与 `number` 混用；参数名大小写不一致；`additionalProperties: false` 写太早，模型多带一个字段就整次失败；`outputSchema` 要求三个字段，`structuredContent` 只回两个。

`strict` 是部分模型厂商函数调用协议的字段，MCP 这一层用 JSON Schema 的 `additionalProperties` 与 `required`（工程经验）。两套概念混在一起，排查会看错地方。

### 10.3 排查

拉下工具定义，单独校验参数。`npx @modelcontextprotocol/inspector --cli node /abs/path/server.js --method tools/list --format json` 输出到 `/tmp/tools.json`，再用 `json.loads` 逐个打印 `inputSchema`。

用 2020-12 校验器验证真实参数：

```bash
python3 - <<'PY'
import json
from pathlib import Path
from jsonschema import Draft202012Validator

schema = json.loads(Path('/tmp/schema.json').read_text())
args = json.loads(Path('/tmp/args.json').read_text())
Draft202012Validator(schema).validate(args)
print('ok')
PY
```

服务端在业务逻辑前把原始参数打到 `stderr`，例如 `print(f"tool={name} args={arguments}", file=sys.stderr)`，别只打校验后的对象。

### 10.4 修复

无参数工具用官方推荐写法 `{"type": "object", "additionalProperties": false}`，别省略 schema。

有参数时把类型、必填、可空写清楚：

```json
{
  "name": "search_orders",
  "description": "Search orders by status and date range",
  "inputSchema": {
    "type": "object",
    "properties": {
      "status": { "type": "string", "enum": ["paid", "shipped", "closed"] },
      "since": { "type": ["string", "null"], "format": "date" },
      "limit": { "type": "integer", "minimum": 1, "maximum": 100, "default": 20 }
    },
    "required": ["status"],
    "additionalProperties": false
  }
}
```

`type` 写成数组表示可空，配合 `required` 控制字段是否必须出现。模型传 `null` 与字段缺失是两种输入，schema 要分别表达。

输出侧保持两边一致：`content` 里放序列化后的 JSON 文本，`structuredContent` 放同一个对象。有 `outputSchema` 时，`structuredContent` **MUST** 符合该 schema。规范建议同时把序列化 JSON 放进一个 `TextContent`。2026-07-28 把 `structuredContent` 放宽到任意 JSON 值，对象、数组、字符串都可以，只要符合 `outputSchema`。

TypeScript SDK 用 `zod` 时固定 `zod` 与转换库版本，并在 CI 里跑一次 `tools/list` 快照。升级 `zod` 大版本后生成结果可能多出 `$ref` 或改变可选字段语义，快照能第一时间发现（工程经验）。

## 十一、错误语义用错

### 11.1 现象

业务失败后模型反复重试同一个无效参数；客户端把正常的业务拒绝显示成「服务器错误」；HTTP 返回 500，body 里却是合法 JSON-RPC 错误；资源不存在返回 `-32002`，升级到 2026 版后被判为未知错误。

### 11.2 原因

工具错误分两类，规范对它们的定位不同：

| 类型 | 返回位置 | 适用场景 | 模型能否自纠 |
| --- | --- | --- | --- |
| 协议错误 | JSON-RPC `error` | 未知工具、请求结构不合法、服务端内部错误 | 通常不能 |
| 工具执行错误 | `result` 且 `isError: true` | API 失败、输入校验失败、业务规则拒绝 | 通常能 |

业务失败包成协议错误，客户端通常不会把可操作反馈交给模型；结构性错误包成 `isError`，模型可能以为换个参数就能过，实际请求根本没被正确解析。

HTTP 状态码与 JSON-RPC 错误是两层。2026 版对版本不支持、头不匹配、缺 `_meta`、缺能力都要求 HTTP 400，同时 body 里带对应错误。通知成功返回 202，没有 body；方法不存在返回 404 加 `-32601`。报文结构见 [底层协议：JSON-RPC 2.0](/mcp/json-rpc)。

错误码也有版本差异。资源不存在在 2025-11-25 是 `-32002`；2026-07-28 改成 `-32602`，服务端 **MUST NOT** 再发 `-32002`，客户端 **SHOULD** 继续接受旧服务端的 `-32002`。`-32042` 是 2025-11-25 的 URL elicitation 专用码，2026 版同样不再使用。

### 11.3 排查

先看响应形状，确认错误落在哪一层。用 curl 调一次失败工具，把 body 交给 `python3 -m json.tool`：

```bash
curl -sS -X POST http://127.0.0.1:8000/mcp -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"refund","arguments":{"order_id":"not-exist"}}}' \
  | python3 -m json.tool
```

再按下面的规则判断：顶层有 `error`，走的是协议错误；顶层有 `result` 且 `result.isError` 为 `true`，走的是工具执行错误；`result` 里既没有 `content` 也没有 `structuredContent`，客户端很难展示，按坏结果处理。

服务端日志把错误码、HTTP 状态、工具名一起打出来，例如 `logger.error("tool=%s code=%s status=%s", name, code, status)`。

### 11.4 修复

业务失败返回 `isError: true`，文本写清楚怎么改：

```json
{
  "jsonrpc": "2.0",
  "id": 4,
  "result": {
    "content": [{"type": "text", "text": "Invalid departure date: must be in the future. Current date is 08/08/2025."}],
    "isError": true
  }
}
```

未知工具、请求结构不合法才用协议错误：

```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "error": { "code": -32602, "message": "Unknown tool: invalid_tool_name" }
}
```

HTTP 层按规范配套状态码，别统一 500：

| 情况 | HTTP 状态 | JSON-RPC 错误 |
| --- | --- | --- |
| 通知被接受 | 202 | 无 body |
| 版本不支持 | 400 | `-32022`（2026）或 `-32602`（2025 初始化） |
| 缺必填 `_meta` | 400 | `-32602` |
| 缺客户端能力 | 400 | `-32021` |
| 头与 body 不一致 | 400 | `-32020` |
| 方法不存在 | 404 | `-32601` |
| Origin 非法 | 403 | 可选，无 `id` 的错误响应 |
| 旧版 GET / DELETE | 405 | 无 |

自建错误码避开 `-32020` 到 `-32099`，这段由规范保留；`-32000` 到 `-32019` 是历史遗留区，新实现也不该再用。应用自定义错误放到 JSON-RPC 保留范围之外（工程经验，规范对此只给了「SHOULD allocate outside」的建议）。

## 十二、小结

排错从分层开始：客户端配置、进程、传输、报文、工具逻辑。官方顺序是客户端日志、进程状态、Inspector 单测、协议版本、每请求 `_meta`，照着走能省掉大量猜测。

把结论压缩成几张卡片：

- stdio 的 `stdout` 只写合法 MCP 消息，日志走 `stderr`；编码固定 UTF-8，Windows 加 `PYTHONUTF8=1`。
- 缓冲问题先比较终端与管道，再用 `stdbuf`、`python -u`、`flush()` 逐个排除。
- 工作目录可能未定义，配置里的路径全部用绝对路径，环境变量显式传。
- 一条消息一行，序列化后检查有没有嵌入换行；大结果改用资源链接或分页。
- Claude Desktop 配置先过 `json.tool`，改完完全退出重启；日志在 `~/Library/Logs/Claude` 或 `%APPDATA%\Claude\logs`。
- 2025 版断线不等于取消，续传靠 `Last-Event-ID`，事件 ID 按流分配，服务端不得跨流重放。
- 2026 版移除续传与会话，断流就丢在途请求，客户端必须用新 ID 重发；变更通知改走 `subscriptions/listen`。
- 版本与能力错误码按版本区分：2025 初始化常用 `-32602`，2026 用 `-32022`、`-32021`、`-32020`；HTTP 头与 body 必须一致。
- `inputSchema` 必须是合法 JSON Schema 对象，默认 2020-12；可选与可空分开写，`outputSchema` 与 `structuredContent` 保持一致。
- 业务失败用 `isError: true`，协议错误才进 JSON-RPC `error`；HTTP 状态码与错误码按规范配套。

每接入一个新 server，先用 Inspector 跑通 `tools/list` 与一次最小 `tools/call`，再把命令原样搬进客户端配置。这一步多花两分钟，能挡掉后面大半的「连不上」。
