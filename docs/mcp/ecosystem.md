# 9 生态与扩展：官方服务器、Registry 与未来边界

前八篇拆协议，这一篇看生态：哪些东西由规范定义，哪些由 SDK 提供，哪些由厂商
和社区维护；找现成 server 时该信谁；官方 Registry 能解决什么；2026-07-28 的
扩展机制把边界推到了哪里。本篇数字都带日期和口径，先看日期，再看统计的是
“server 条目”“活跃 server”还是“SDK 下载量”，三者不能直接相加。

## 一、生态的三层结构：协议规范 / SDK / 服务器与客户端产品

MCP 生态可以分成三层。三层的发布节奏、责任主体和失效方式都不一样。

| 层 | 产物 | 主要维护者 | 发布节奏 | 出问题时看哪里 |
| --- | --- | --- | --- | --- |
| 协议规范 | 版本化规范文本与 schema | 核心维护者、工作组 | 按 revision 发布 | `specification/<版本>/` |
| SDK | 各语言客户端 / 服务端库 | SDK 维护者、SDK 工作组 | 按语言自身 release | SDK 仓库与 Tier 评级 |
| 服务器与客户端产品 | 具体 server、Host、市场 | 厂商、社区、平台方 | 各自独立 | 产品文档与仓库 |

规范版本序列：`2024-11-05`（首个版本）→ `2025-03-26` → `2025-06-18` →
`2025-11-25` → `2026-07-28`（最新）。本专栏主体按 2025-11-25 版讲解，因为大量
现成 server、旧教程和桌面客户端仍停在这一代。2026-07-28 的变化集中在无状态化、
扩展机制和弃用清单，本篇在对应位置说明。

看一个 server 能不能用，至少分别判断三件事：

1. **协议兼容性**：它支持哪个 revision，是否处理了 `initialize` 到
   `server/discover` 的代际差异；
2. **SDK 健康度**：依赖的 SDK 属于哪个 Tier，关键 bug 修复时限是多少；
3. **产品维护状态**：它是参考实现、官方集成还是社区项目，仓库最近有没有人管。

官方文档把 server 分成参考服务器、官方集成、社区实现三类，分类依据是维护者身份。
三类都能在 Registry 里出现，Registry 本身不做质量背书。

## 二、官方参考服务器（7 个 current）

官方参考服务器放在
[modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers)
仓库，由 MCP steering group 维护。截至本文写作，current 状态的有 7 个。

| Server | 仓库路径 | 覆盖原语 | 一句话定位 |
| --- | --- | --- | --- |
| Everything | `src/everything` | tools / resources / prompts | 参考与测试服务器，三类原语都摆出来 |
| Fetch | `src/fetch` | tools | 抓取网页并转成适合 LLM 使用的文本 |
| Filesystem | `src/filesystem` | tools | 带可配置访问控制的文件操作 |
| Git | `src/git` | tools | 读取、搜索、操作 Git 仓库 |
| Memory | `src/memory` | tools | 基于知识图谱的持久记忆 |
| Sequential Thinking | `src/sequentialthinking` | tools | 用思考序列做动态、反思式的问题拆解 |
| Time | `src/time` | tools | 时间与时区转换 |

这 7 个的共同点是**它们是教学材料**。仓库 README 的警告写得很直接：

> The servers in this repository are intended as **reference implementations**
> to demonstrate MCP features and SDK usage. They are meant to serve as
> educational examples for developers building their own MCP servers, not as
> production-ready solutions.

中文转述：这些 server 用来演示 MCP 特性和 SDK 用法，供开发者照着写自己的
server，官方未把它们定位成生产就绪方案。

### 2.1 启动方式与传输

TypeScript 写的用 `npx -y @modelcontextprotocol/server-memory`，Python 写的推荐
`uvx mcp-server-git`。仓库 README 只给出这两种启动方式，没有对每个 server 的
传输能力做逐一承诺。`uvx mcp-server-git` 跑起来不会监听端口，
终端看起来像卡住，实际在等 stdin 上的 JSON-RPC 消息。正常用法是由客户端按配置
拉起子进程。

```json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/path/to/allowed/files"]
    },
    "git": {
      "command": "uvx",
      "args": ["mcp-server-git", "--repository", "path/to/git/repo"]
    }
  }
}
```

不想配客户端时，可以用 `npx @modelcontextprotocol/inspector uvx mcp-server-git`
直接连。Everything 还保留了已弃用的 HTTP+SSE 示例；这条传输在 2025-03-26 就被
标记为 deprecated，新项目直接用 Streamable HTTP。

## 三、归档与官方集成：三类 server 的边界

### 3.1 servers-archived 里的历史服务器

不再活跃维护的参考服务器移到了
[servers-archived](https://github.com/modelcontextprotocol/servers-archived)。
官方示例页的措辞是 “provided for historical reference only”。

| 归档 Server | 原来的能力 | 现状说明 |
| --- | --- | --- |
| GitHub | 仓库管理、文件操作、GitHub API | GitHub 现维护 `github/github-mcp-server` |
| GitLab | GitLab API、项目管理 | 归档 |
| PostgreSQL | 只读数据库访问与 schema 检查 | 归档 |
| Puppeteer | 浏览器自动化与网页抓取 | 归档 |
| Slack | 频道管理与消息 | README 注明现由 Zencoder 维护 |
| Sentry | 读取与分析 Sentry issue | Sentry 现维护 `getsentry/sentry-mcp` |
| SQLite | 数据库交互与 BI 能力 | 归档 |
| Brave Search | Brave Search API 网页与本地搜索 | README 注明已由 Brave 官方 server 取代 |
| AWS KB Retrieval / EverArt / Google Drive / Google Maps / Redis | 知识库、图像、云盘、地图、键值存储 | 均归档 |

这张表说明的是维护状态：这些技术仍然可以用 MCP 接，只是这几个具体实现已经停止
维护。GitHub、Slack、Sentry、Brave 都有接手方。归档代码的风险很具体：依赖老化、
OAuth 流程没跟上新规范、工具描述里可能还写着旧方法名。拿它做协议学习可以，直接
部署到生产不合适。

### 3.2 官方集成与社区实现

| 类别 | 维护者 | 官方描述 | 选型时看什么 |
| --- | --- | --- | --- |
| Reference Servers | MCP steering group | 演示特性与 SDK 用法 | 学习价值，生产需自评 |
| Official Integrations | 各平台所属公司 | 由公司为其平台维护 | 厂商文档、SLA、支持渠道 |
| Community Servers | 社区成员 | 由社区成员维护 | 仓库活跃度、issue 响应、许可证 |

“Official Integrations”里的 official 指维护者是平台方，MCP 项目并未给它盖章。
社区实现出现在列表里也不代表经过安全审计。三类列表都只是索引。选型时先看平台方
有没有自维护 server，再看社区实现的提交记录、release 和 issue 响应；都不合适再
基于 SDK 自建，把工具面收窄到真正需要的范围。

### 3.3 两代协议并存的现实

归档服务器和大量社区 server 停留在 2025-11-25 或更早，依赖 `initialize` 握手、
`ping`、`logging/setLevel`。2026-07-28 移除了 `initialize` 和 `ping`，改用每请求
`_meta` 加 `server/discover`。规范给 stdio 定义了兼容探测：客户端先发
`server/discover`，收到不支持的错误再回退到 `initialize`。

## 四、MCP Registry：元数据目录的定位与边界

### 4.1 上线时间与当前状态

官方 Registry 于 **2025-09-08** 以 preview 形式上线，地址是
`https://registry.modelcontextprotocol.io`。仓库 README 在 **2025-10-24** 记录了
API freeze（v0.1），同时继续为 v1 和 GA 收集反馈。

截至本文写作，官方文档仍挂着 preview 提示，明确说 GA 前可能出现破坏性变更或
数据重置。现在适合做实验和聚合，不适合当成有持久性承诺的基础设施。

### 4.2 它存什么、不存什么

Registry 存**元数据**。代码和二进制仍托管在 npm、PyPI、Docker Hub 这类包仓库，
Registry 只记录“这个 server 叫什么、包在哪、怎么启动、支持什么能力”。元数据里
有 `packages[].identifier`、`remotes[].url`、传输方式、发布者命名空间和描述；
安全扫描、评分、分类留给下游聚合器，官方页面也不提供全库总数。元数据刻意保持
“无观点”（unopinionated），预期由聚合器用 REST API 定期拉取，例如每小时一次。

### 4.3 server.json 的结构

```json
{
  "$schema": "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
  "name": "io.github.my-username/weather",
  "description": "An MCP server for weather information.",
  "version": "1.0.1",
  "packages": [
    {
      "registryType": "npm",
      "identifier": "@my-username/mcp-weather-server",
      "version": "1.0.1",
      "transport": { "type": "stdio" }
    }
  ]
}
```

关键字段：`name` 是反向 DNS 形式的全局唯一名；`packages` 记录包类型、包名、版本、
传输、环境变量；`version` 是 server 版本。远程 server 改用 `remotes` 数组，每项写
`type`（`streamable-http` 或 `sse`）和 `url`，还可以带 URL 模板变量和自定义请求头。
Registry 要求远程 server 在给定 URL 上公开可访问。SSE 传输已经弃用，只在兼容旧
客户端时发布。

### 4.4 命名空间与 DNS 验证

| 认证方式 | 名称格式 | 例子 |
| --- | --- | --- |
| GitHub | `io.github.username/*` 或 `io.github.orgname/*` | `io.github.alice/weather-server` |
| 域名 | 域名的反向 DNS 形式 | `io.modelcontextprotocol/everything` |

域名验证靠 DNS TXT 记录。发布者生成密钥对，把公钥写进 TXT：

```text
example.com. IN TXT "v=MCPv1; k=ed25519; p=<BASE64_PUBLIC_KEY>"
```

`k` 支持 `ed25519` 和 `ecdsap384`，密钥可以放在本地文件，也可以走 Google Cloud
KMS 或 Azure Key Vault。TXT 记录生效后，用 `mcp-publisher login dns` 完成验证。
除 DNS 外还有 HTTP 验证：把同样的证明放到
`https://example.com/.well-known/mcp-registry-auth`。命名空间只保证发布者身份与
名称前缀一致，不保证代码没有漏洞。

### 4.5 REST API

| 端点 | 用途 |
| --- | --- |
| `GET /v0.1/servers` | 列出 server，支持搜索、分页、按更新时间过滤 |
| `GET /v0.1/servers/{serverName}/versions` | 列出某个 server 的所有版本 |
| `GET /v0.1/servers/{serverName}/versions/{version}` | 取指定版本，`latest` 表示最新 |

```bash
curl "https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.my-username/weather"
curl "https://registry.modelcontextprotocol.io/v0.1/servers?updated_since=2025-10-23T00:00:00.000Z"
```

分页是游标式的，响应里带 `metadata.nextCursor`。`metadata.count` 只代表当前页条数，
全库总数没有官方口径。路径参数里的 `serverName` 必须 URL 编码，例如
`io.modelcontextprotocol%2Feverything`。

### 4.6 私有 server 与常见误用

Registry 服务公开可发现的 server。官方定义里，私有 server 指只对一小部分用户开放、
部署在私有网络（如 `mcp.acme-corp.internal`）或只存在于私有包仓库的 server。这类
server 不进官方 Registry。企业需要私有目录时，官方建议自建私有 registry；官方
代码库没有为 self-hosting 设计，维护者也不提供支持。Registry 的 OpenAPI 规范公开，
私有 registry 可以实现同一套接口。常见误用包括把“已收录”当成“已审核”、把下载量
当成质量指标、拿不同聚合器的条目数直接比较，以及忽略 `status` 字段。

## 五、生态规模：哪些数字能引用，怎么引用

### 5.1 官方口径

2025-12-09，Anthropic 宣布把 MCP 捐给 Linux Foundation 下的 Agentic AI
Foundation（AAIF），同一篇公告给出两组数字：

| 数字 | 原文口径 | 日期 |
| --- | --- | --- |
| >10,000 | active public MCP servers | 2025-12-09 |
| 97M+ | monthly SDK downloads，范围是 Python 与 TypeScript | 2025-12-09 |

Linux Foundation 当天的新闻稿用了另一个说法：more than 10,000 published MCP
servers。两个数字接近，统计对象不同：一个强调 active，一个强调 published。
公告没有给出“active”的判定标准，也没有说明统计窗口。

同一篇公告还提到 MCP 已被 ChatGPT、Cursor、Gemini、Microsoft Copilot、VS Code
等产品采用。这类声明适合说明覆盖面，不适合拿来推算 server 数量。

### 5.2 官方 Registry 不提供全库总数

官方 Registry 页面不打印总数，REST API 的分页响应里也只有当前页的
`metadata.count`。因此“Registry 里有 N 个 server”这种说法，除非注明是第三方按
API 遍历计数，否则没有官方依据。这属于 Registry 的设计选择：它把策展、评分、统计
交给下游，主要供聚合器消费，不直接面向终端 Host 应用。

### 5.3 第三方追踪数字

| 来源 | 日期 | 数字 | 口径 |
| --- | --- | --- | --- |
| PulseMCP 目录页 | 2026-10-29 抓取 | 21,627 条 | 其自建抓取库中的 server 条目 |

PulseMCP 的统计页说明，这个数字来自它自己抓取和筛选的数据库，会刻意排除它认为
质量过低、除了作者之外不会有人使用的实现，因此总数可能低于其他聚合器。21,627
只覆盖 PulseMCP 自建库，不能和官方的“10,000 active public servers”直接对比。

不同目录统计的对象可能是包、版本、托管 server 或去重后的项目。看到“十万个 MCP
server”这类说法，先问三个问题：哪天统计的、统计的是条目还是项目、去重和筛选规则
是什么。需要精确到当下的数量时，自己调 API 计数，并附上时间戳和查询条件。

## 六、代表性远程 Server：四个已落地的样本

### 6.1 GitHub

| 项目 | 信息 |
| --- | --- |
| 公开预览 | 2025-06-12 |
| 正式可用 | 2025-09-04 |
| 认证 | GA 时引入 OAuth 2.1 + PKCE，同时保留 PAT |
| 端点 | `https://api.githubcopilot.com/mcp/` |
| 本地版本 | `ghcr.io/github/github-mcp-server`，stdio |

GitHub 的路径很有代表性：先用远程托管降低安装成本，再补齐 OAuth，最后把
Copilot Coding Agent、secret scanning、code scanning 这些平台能力接进工具面。
GA 公告提到 OAuth 接入了 VS Code、Visual Studio、JetBrains、Eclipse、Xcode 和
Cursor 等 Host。远程版与本地版共享代码库，也可退回 Docker 或二进制。

### 6.2 Cloudflare

| 项目 | 信息 |
| --- | --- |
| 远程 MCP 支持 | 2025-03-25 发布构建与部署能力 |
| 当前 API 端点 | `https://mcp.cloudflare.com/mcp` |
| 认证 | OAuth，也支持 API Token 作为 Bearer |
| 相关组件 | `workers-oauth-provider`、`McpAgent`、`mcp-remote` |

Cloudflare 在 2025-03-25 的博客里把远程 MCP 的四个难点拆开：OAuth、远程传输、
旧客户端适配、可视化调试，同时押注了当时还未定稿的 Streamable HTTP。现在的
Cloudflare API MCP Server 走“搜索 + 执行”的 Code Mode：暴露 `search()`、
`execute()`、`docs()` 少量工具，由模型写 JavaScript 调用大量 API，避免上下文膨胀。

### 6.3 Linear

| 项目 | 信息 |
| --- | --- |
| 上线 | 2025-05-01 |
| 初始端点 | `https://mcp.linear.app/sse` |
| 当前主端点 | `https://mcp.linear.app/mcp` |
| 只读端点 | `https://mcp.linear.app/mcp/readonly` |
| 认证 | OAuth 2.1，也支持 Bearer token / API key |

Linear 很适合观察传输迁移。2025-05-01 上线时用 `/sse`，后续文档把主端点改成
`/mcp`，并提供只读端点。2026-02-05 的变更日志宣布移除 `/sse`，理由是 SSE 传输
自 `2024-11-05` 起就已弃用，现代客户端都支持 HTTP 流。**端点会迁移**，把 `/sse`
硬编码进客户端配置，迟早要改。

### 6.4 Sentry

| 项目 | 信息 |
| --- | --- |
| 公开说明 | 2025-06-10 的官方博客 |
| 基础端点 | `https://mcp.sentry.dev/mcp` |
| 组织级 / 项目级 | `https://mcp.sentry.dev/mcp/{organizationSlug}`、`.../{projectSlug}` |
| 认证 | OAuth；也支持显式 `Sentry-Bearer` 头 |

Sentry 的远程 server 定位很窄：服务人类在环的编码 Agent，聚焦调试和开发工作流，
不追求覆盖 Sentry 全部功能。它把组织、项目作为 URL 作用域，作用域越窄，暴露的
发现类工具越少。`Bearer` 留给 MCP OAuth 访问令牌，`Sentry-Bearer` 用来透传上游
Sentry token；把两种令牌混在一个头里，会让 token 生命周期和安全边界都变得模糊。

### 6.5 四个样本的共同点

四个样本都把主端点统一到 Streamable HTTP，SSE 仅作兼容；认证以 OAuth 为主，
PAT / API token 作为回退；作用域用 URL 路径或请求头收窄到组织、项目、仓库；
工具面从“暴露全部 API”转向按需工具集或 Code Mode。这些远程 server 也是
2026-07-28 无状态化最直接的受益者。去掉 `Mcp-Session-Id` 之后，远程 server 更
接近普通 HTTP 工作负载，负载均衡、缓存和水平扩展都更容易做。

## 七、SDK 生态：10 种语言与 Tier 分级

### 7.1 语言与 Tier

| SDK | Tier | 仓库 |
| --- | --- | --- |
| TypeScript | Tier 1 | `modelcontextprotocol/typescript-sdk` |
| Python | Tier 1 | `modelcontextprotocol/python-sdk` |
| C# | Tier 1 | `modelcontextprotocol/csharp-sdk` |
| Go | Tier 1 | `modelcontextprotocol/go-sdk` |
| Rust | Tier 1 | `modelcontextprotocol/rust-sdk` |
| Ruby | Tier 1 | `modelcontextprotocol/ruby-sdk` |
| Java | Tier 2 | `modelcontextprotocol/java-sdk` |
| Swift | Tier 3 | `modelcontextprotocol/swift-sdk` |
| PHP | Tier 3 | `modelcontextprotocol/php-sdk` |
| Kotlin | Tier 3 | `modelcontextprotocol/kotlin-sdk` |

Tier 1 有 6 种语言，这个数量本身说明了官方的投入重心。分级看的是功能完整度、
维护承诺和文档质量，跟语言流行度没有直接关系。

### 7.2 Tier 的硬指标

| 要求 | Tier 1 | Tier 2 | Tier 3 |
| --- | --- | --- | --- |
| 一致性测试通过率 | 100% | 80% | 无最低要求 |
| 新协议特性 | 新版本发布前完成，时间线按复杂度约定 | 6 个月内 | 无时间承诺 |
| Issue 分诊 | 2 个工作日内 | 1 个月内 | 无要求 |
| 关键 bug 修复 | 7 天内 | 2 周内 | 无要求 |
| 稳定版 | 必须有，版本规则清晰 | 至少一个稳定版 | 不要求 |
| 文档 | 覆盖全部特性并带示例 | 覆盖核心特性的基础文档 | 无最低要求 |
| 依赖更新政策 | 必须公开 | 必须公开 | 不要求 |
| Roadmap | 必须公开 | 公开通往 Tier 1 的计划或留在 Tier 2 的理由 | 不要求 |

几个定义要看清楚：**Issue 分诊**指打标签并判断 issue 是否有效，不等于修复；
**关键 bug** 指 P0，包括 CVSS ≥ 7.0 的安全漏洞和阻断连接、消息交换、核心原语的
基础功能故障；**稳定版**指明确标记为生产可用的版本，例如 `1.0.0` 或更高，且不带
`-alpha`、`-beta`、`-rc` 这类预发布标识。

### 7.3 一致性测试与降级

SDK 用
[modelcontextprotocol/conformance](https://github.com/modelcontextprotocol/conformance)
的自动化测试评估。计分只算“适用的必需测试”：目标规范版本的测试，排除 pending /
skipped、实验特性、旧版兼容测试（除非 SDK 声明支持旧版）和标记为 `disputed` 的测试。
两个关键日期：**2026-01-23** 一致性测试可用，**2026-02-23** 官方 SDK 分级发布。

Tier 会降级。最新稳定版的一致性测试连续失败 4 周，就可能降级：Tier 1 任意测试
失败降到 Tier 2，Tier 2 超过 20% 失败降到 Tier 3。Issue 两个月无人处理也可能触发
降级。实验特性和协议扩展（例如 Tasks、MCP Apps）不纳入任何 Tier 的必测范围，
Tier 1 只保证核心协议完整。选型时，新建 TypeScript / Python 服务优先 Tier 1；
企业 Java 栈要接受 Tier 2 的维护承诺；移动端 Swift / Kotlin 属于 Tier 3，重点看
最近 release 和 issue 响应；依赖 Tasks / Apps 时还要单独查扩展支持矩阵。

## 八、官方扩展（2026-07-28）：Tasks、Apps、Skills

### 8.1 扩展机制本身

2026-07-28 把扩展（extensions）正式纳入协议。扩展是核心协议之外的可选能力，
可以模块化、行业专用，也可以是还在孵化、未来可能进核心的。

扩展标识符格式是 `{vendor-prefix}/{extension-name}`。官方扩展用
`io.modelcontextprotocol` 前缀，仓库放在 MCP GitHub 组织下，以 `ext-` 开头。
第三方扩展要用自己拥有的反向域名做前缀，例如 `com.example/my-extension`。

扩展生命周期走 SEP 流程：在 MCP 主仓库提 SEP，类型选 Extensions Track；至少一个
官方 SDK 有参考实现，这是进入评审的前提；核心维护者评审并有最终决定权；通过后向
扩展仓库提 PR；其他客户端、服务器、SDK 再跟进。扩展可以独立于核心协议演进，更新
由扩展仓库维护者管理。破坏性变更沿用原标识符；只有新旧行为需要在同一协议版本下
共存时，才启用新标识符，例如 `.../my-extension-v2`。这条规则见
[扩展生命周期](https://modelcontextprotocol.io/extensions/overview.md#extension-lifecycle)。

### 8.2 三个官方扩展

| 扩展 | 标识符 | 解决的问题 | 关键机制 |
| --- | --- | --- | --- |
| Tasks | `io.modelcontextprotocol/tasks` | 长时间运行的操作 | 任务句柄、轮询、中途输入、取消 |
| MCP Apps | `io.modelcontextprotocol/ui` | 对话内的交互式 UI | `ui://` 资源、沙箱 iframe、postMessage |
| Skills over MCP | `io.modelcontextprotocol/skills` | 结构化的工作流说明 | `SKILL.md`、`skills/list`、`skills/get` |

认证方向还有两个扩展：OAuth Client Credentials（机器对机器）和
Enterprise-Managed Authorization（企业集中管控）。它们放在 `ext-auth` 仓库，
和上面三个一样属于可选能力。

### 8.3 协商方式

扩展**默认关闭**，必须由开发方显式开启。客户端在每次请求的
`_meta["io.modelcontextprotocol/clientCapabilities"]` 里声明：

```json
{
  "_meta": {
    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientCapabilities": {
      "extensions": {
        "io.modelcontextprotocol/ui": {
          "mimeTypes": ["text/html;profile=mcp-app"]
        }
      }
    }
  }
}
```

服务端在 `server/discover` 响应的 `capabilities.extensions` 里声明同样的标识符；
2025-11-25 及更早在 `initialize` 的 `capabilities.extensions` 里协商。只有双方都
声明支持，扩展才生效。一方不支持时，支持方要回退到核心协议行为，或者在扩展是
必需项时返回错误。官方建议扩展文档写清回退行为：带 UI 的工具在纯文本客户端上仍应
返回有意义的文本内容。

### 8.4 Tasks：把长任务从连接里解放出来

Tasks 解决的是“工具调用不总是立刻返回”。CI 流水线、批处理、人工审批可能要跑
几分钟甚至更久，一直占着连接不现实。

流程：客户端声明扩展；服务端判断请求会长时间运行，返回 `CreateTaskResult`，
`resultType` 为 `"task"`，带 `taskId`、初始状态、TTL、建议轮询间隔；客户端用
`tasks/get` 轮询；任务进入 `input_required` 时，响应里带 `inputRequests`，客户端
用 `tasks/update` 提交输入；任务完成后 `result` 放原本同步返回的结果，失败则放
JSON-RPC 错误；客户端可以随时 `tasks/cancel`，取消是协作式的。

状态有五种：`working`、`input_required`、`completed`、`failed`、`cancelled`，
后三种是终态。服务端可以通过 `notifications/tasks` 推送状态，客户端通过
`subscriptions/listen` 订阅。2026-07-28 把实验性的 Tasks 从核心协议移到了扩展
（SEP-2663），把阻塞式的 `tasks/result` 换成 `tasks/get` + `tasks/update`，移除
`tasks/list`。Roadmap 说会继续推进 Tasks 最终回到核心。

### 8.5 MCP Apps：对话内的交互界面

MCP Apps 让 server 返回可交互的 HTML，Host 在对话里用沙箱 iframe 渲染。核心组合
是两个原语：工具描述里的 `_meta.ui.resourceUri` 指向一个 `ui://` 资源；该资源
包含 HTML 页面，通常把 JS 和 CSS 一起打包。Host 可以预加载资源，在工具真正调用
前就把界面准备好，从而支持流式输入。

渲染时 Host 通过 postMessage 与 iframe 通信，通信协议本身也是 JSON-RPC 的一个
方言：部分方法复用核心 MCP（如 `tools/call`），部分是新 `ui/` 前缀方法（如
`ui/initialize`）。安全模型建立在 iframe 沙箱上：应用不能访问父页面 DOM、cookie、
localStorage，也不能导航父页面。资源可以通过 `_meta.ui.csp` 声明允许加载的外部
来源，通过 `permissions` 申请麦克风、摄像头等能力，Host 决定实际授予哪些权限。

### 8.6 Skills over MCP：把工作流说明放在服务端

Skills 扩展让 server 通过 MCP 暴露 Agent Skills。一个 skill 是一个目录，里面有
`SKILL.md` 和可选的支持文件，遵循 Agent Skills 规范。`skills/list` 返回 skill
条目，含 URI、YAML frontmatter、完整文件清单；`skills/get` 按 URI 取单个条目；
文件内容通过已有的 `resources/read` 读取，不新造一套读取协议。

清单里每个文件带 SHA-256 摘要和字节大小。Host 加载时必须校验大小、摘要和
frontmatter；摘要只证明内容与清单一致，不证明内容可信。skill 内容要按不可信输入
处理，代码执行和 `allowed-tools` 这类权限需要用户逐项批准。SEP-2640 已经是 Final，
SDK 和 Host 支持仍在推进。

### 8.7 扩展与核心的边界

扩展**不参与协议一致性**，SDK 可以选择实现哪些扩展；扩展默认关闭，必须显式
opt-in；扩展可以独立演进，破坏性变更沿用原标识符，只有新旧行为需要共存时才换新
标识符。核心协议保持小而稳，实验性能力先放
扩展里孵化。实现方不要假设“对方支持 MCP”就等于“对方支持 Tasks / Apps / Skills”，
每次连接都要读能力声明，缺省按不支持处理。

## 九、未来边界与方向

### 9.1 2026-07-28 的无状态化

| 变化 | 内容 |
| --- | --- |
| 移除会话 | 删除 Streamable HTTP 的 `Mcp-Session-Id`，列表端点不再随连接变化 |
| 移除握手 | 删除 `initialize` / `notifications/initialized` |
| 每请求元数据 | 每个请求在 `_meta` 里带协议版本和客户端能力 |
| 新增发现 | 服务端必须实现 `server/discover` |
| 订阅重构 | `subscriptions/listen` 取代 HTTP GET 和 `resources/subscribe` |
| 移除杂项 | 删除 `ping`、`logging/setLevel`、`notifications/roots/list_changed` |

无状态化的直接后果：连接不再等于会话。stdio 进程可以交错处理不相关的请求，远程
server 可以像普通 HTTP 服务一样水平扩展。需要跨请求保存的状态，必须由服务端签发
显式句柄，客户端在每次请求里带上。

`server/discover` 是可选的客户端调用，但服务端必须实现。客户端可以在第一个业务
请求前调用它，一次拿到版本、能力和身份；在 stdio 上，它还承担向后兼容探测。

### 9.2 弃用清单与移除窗口

| 特性 | 弃用 SEP | 弃用版本 | 迁移路径 | 最早移除 |
| --- | --- | --- | --- | --- |
| Roots | SEP-2577 | 2026-07-28 | 通过工具参数、资源 URI 或 server 配置传目录/文件 | 2027-07-28 或之后发布的第一个 revision |
| Sampling | SEP-2577 | 2026-07-28 | 直接接 LLM 提供方 API | 同上 |
| Logging | SEP-2577 | 2026-07-28 | stdio 写 stderr；可观测性用 OpenTelemetry | 同上 |
| 动态客户端注册 | PR #2858 | 2026-07-28 | Client ID Metadata Documents | 同上 |
| `includeContext` 的 `thisServer` / `allServers` | SEP-2596 | 2025-11-25 | 省略该字段或用 `"none"` | 跟随 Sampling |
| HTTP+SSE 传输 | SEP-2596 | 2025-03-26 | Streamable HTTP | SEP-2596 进入 Final 后三个月 |

“最早移除”只表示“有资格被移除”。实际移除由核心维护者在发布准备时决定，可能更晚。
生命周期政策规定弃用窗口至少 12 个月；只有存在已公开的安全风险且没有就地缓解手段
时，才能缩短到不少于 90 天。新代码不要采用 Deprecated 特性，存量代码在窗口前迁移。

### 9.3 Roadmap 上的五个方向

官方 Roadmap 最后更新于 **2026-08-22**，列出未来 6 到 12 个月的优先区：

| 优先区 | 正在做的事 |
| --- | --- |
| Agentic Messaging Primitives | 让 Tasks、`subscriptions/listen`、进度通知共享生命周期、取消模型和错误面；补服务端主动事件与 webhook |
| HTTP-Native Transport Unification | 用 Streamable HTTP 统一远程与本地；探索 HTTP/2 over stdio；补 ETag 缓存 |
| Agent Identity and Enterprise Security | DPoP、工作负载身份联邦、ID-JAG、RFC 8693 token exchange |
| Improved Primitives | 重做 `tools/call` 返回结构；渐进式发现；原语注解 |
| Improved SDK Developer Experience | 从规范生成 Tier 1 SDK 与 quickstart，用一致性测试验证 |

Roadmap 明确说这是“当前想法，随时可能调整”。优先级会变，未列出的工作也可能进入
发布。写架构方案时，不要把 Roadmap 条目当成已交付能力。

### 9.4 治理：AAIF、SEP 与特性生命周期

2025-12-09，Anthropic 把 MCP 捐给 **Agentic AI Foundation（AAIF）**。AAIF 是
Linux Foundation 下的定向基金，由 Anthropic、Block、OpenAI 共同发起，Google、
Microsoft、AWS、Cloudflare、Bloomberg 提供支持。MCP 与 Block 的 goose、OpenAI
的 AGENTS.md 一起成为创始项目；官方博客强调维护者结构不变，AAIF 提供中立托管。

技术变更走 **SEP（Specification Enhancement Proposal）**：任何人可以提 SEP；
需要一位 Maintainer 或 Core Maintainer 赞助；核心维护者按治理流程评审；通过后
进入规范，并在 changelog 记录。

2026-07-28 还正式采用了
[特性生命周期与弃用政策](https://modelcontextprotocol.io/community/feature-lifecycle.md)
（SEP-2596），定义 Active、Deprecated、Removed 三种状态和 12 个月最低弃用窗口。
弃用登记表成为“哪些东西要退场、最晚什么时候”的权威入口。SDK 侧由 SDK 工作组管
Tier 评定、一致性测试和升降级；扩展侧由各扩展仓库的维护者管理。

### 9.5 哪些事不在 MCP 范围内

这部分属于边界分析，依据是 MCP 与 A2A 各自的官方定位。MCP 管的是“模型/Agent
如何连接工具、数据和外部资源”；A2A 管的是“Agent 与 Agent 之间如何协作”。
A2A 官方文档的表述是：

> A2A crosses the boundary between agents; MCP stays within one agent,
> connecting it to APIs and enterprise applications.

| 事项 | 归属 | 原因 |
| --- | --- | --- |
| 多 Agent 任务编排 | Agent 框架或 A2A | MCP 没有任务委派语义 |
| 跨 Agent 任务委派 | A2A | 需要 Agent Card、任务生命周期、产物交换 |
| Agent 之间的协商与澄清 | A2A | MCP 的工具调用是请求/响应，不承载 Agent 对 Agent 的多轮协商 |
| 计费、结算、配额 | 业务系统 | 协议层没有计费原语 |
| 模型推理策略 | Host / 模型提供方 | MCP 只提供上下文与工具接口 |
| UI 交互规范 | Host / MCP Apps | 核心协议不规定界面形态 |

一个常见的反模式是把远程 Agent 包成一个 MCP 工具。这样能跑通，但会丢掉 Agent 的
自主性、多轮协商和任务状态。A2A 官方专门讨论过这个限制：“Wrapping an agent as a
simple tool is limiting”。A2A 在 2026-08-27 也加入了 AAIF；两个协议同属一个基金会，
职责分工没有合并：MCP 连接工具，A2A 连接 Agent。需要同时用两者时，典型结构是一个
A2A Server 内部持有一个 MCP Client，对外接任务，对内调工具。

生态还有三个风险点：Registry 仍在 preview，GA 前可能出现数据重置；扩展不参与
一致性，客户端支持矩阵参差不齐；两代协议的握手、会话、通知机制差异很大。

## 十、小结

- MCP 生态分三层：规范、SDK、服务器与客户端产品。判断 server 能否使用，要分别看
  协议版本、SDK Tier 和产品维护状态。
- 官方 current 参考服务器是 Everything、Fetch、Filesystem、Git、Memory、
  Sequential Thinking、Time，用于教学和演示。servers-archived 保存历史实现，
  GitHub、Slack、Sentry、Brave 等已有接手方；Official Integrations 与 Community
  的区别在维护者身份，收录不构成质量或安全背书。
- MCP Registry 于 2025-09-08 以 preview 上线，2025-10-24 进入 v0.1 API freeze。
  它存元数据，代码仍在 npm / PyPI / Docker；用 DNS 或 GitHub 验证命名空间；不支持
  私有 server；截至写稿仍是 preview。
- 生态规模引用要带日期和口径：Anthropic 2025-12-09 公告称活跃公开 server 超过
  10,000 个、Python 与 TypeScript SDK 月下载 97M+；官方 Registry 不提供全库总数；
  PulseMCP 目录在 2026-10-29 显示 21,627 条，口径为其自建抓取库。
- 远程 server 的代表样本：GitHub（2025-06-12 预览，2025-09-04 GA，OAuth）、
  Cloudflare（2025-03-25，`mcp.cloudflare.com/mcp`）、Linear（2025-05-01 上线，
  端点从 `/sse` 迁到 `/mcp`）、Sentry（`mcp.sentry.dev/mcp`）。
- SDK 有 10 种语言、3 个 Tier。Tier 1 要求 100% 一致性、2 个工作日分诊、7 天修
  关键 bug、必须有稳定版；分级在 2026-02-23 发布。
- 2026-07-28 的官方扩展包括 Tasks、MCP Apps、Skills over MCP，默认关闭、需要双方
  显式声明、不参与核心一致性。未来方向是无状态化、传输统一、Agent 身份、原语改进
  和 SDK 工程化；Roots、Sampling、Logging、HTTP+SSE 已进入弃用清单。MCP 已归入
  AAIF，Agent 编排和跨 Agent 委派属于 A2A 的边界。
