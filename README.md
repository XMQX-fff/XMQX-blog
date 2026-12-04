# XMQX-blog

基于 [VitePress](https://vitepress.dev) 搭建的个人博客，用于存放学习笔记与资料整理。

## 栏目

- **LangChain 学习**：依据 [langchain-doc.cn](https://langchain-doc.cn/) 整理的 v1 笔记（`docs/langchain/`）
  - 概览与学习路线 — `docs/langchain/index.md`
  - 概览与设计理念 / 快速入门 / 智能体与运行框架 / 模型·消息·工具 /
    记忆·流式·结构化输出 / 中间件与运行时 / 上下文工程与高级能力
- **LangGraph 学习**：跟着 [langgraph.com.cn](https://langgraph.com.cn/) 啃下来的笔记（`docs/langgraph/`）
  - 概览与学习路线 — `docs/langgraph/index.md`
  - 开篇 / 快速上手 / 图 API / 智能体架构 / 持久化与记忆 / 人机协作与流式输出
- **GraphRAG 学习**：围绕 [nano-graphrag](https://github.com/gusye1234/nano-graphrag) 的系列资料
  - 从入门到理解（初学者教程）— `docs/graphrag/nano-graphrag-tutorial.md`
  - 从入门到理解 · 思维脑图 — `docs/graphrag/nano-graphrag-tutorial-mindmap.md`
  - 源码深度解析（参考手册）— `docs/graphrag/nano-graphrag-source-analysis.md`
  - 源码深度解析 · 思维脑图 — `docs/graphrag/nano-graphrag-source-analysis-mindmap.md`
- **A2A 协议**：[Agent2Agent 协议](https://a2a-protocol.org/) 的系统学习笔记，
  以规范 v1.0.0 为基准（`docs/a2a/`）
  - 概览与学习路线 — `docs/a2a/index.md`
  - 开篇：为什么需要 A2A / 前置知识准备 / 核心认知
  - 核心模型详解 / 标准接口全解析 / 通信模型
  - 成熟系统架构拆解 / 全流程调用时序
  - 动手实战 1（最小 A2A Demo）/ 动手实战 2（对接 RAG 与工具调用）
  - 生产落地 / 避坑专题 / 对比选型 / 收尾与资源清单 / 附录（JSON Schema）
- **MCP 协议**：[Model Context Protocol](https://modelcontextprotocol.io/) 从入门到落地的系统笔记，
  以规范 2025-11-25 为基准并覆盖 2026-07-28 无状态化改版（`docs/mcp/`）
  - 概览与学习路线 — `docs/mcp/index.md`
  - 开篇前言 / 核心定位 / 核心角色 / 与 A2A 的区别与配合
  - 底层协议 JSON-RPC 2.0 / 传输层速览
  - Tools / Resources / Prompts 三原语 / 生命周期与通知、心跳、错误机制
  - 协议报文抓包解析 / 快速上手 / 传输模式深度对比
  - Agent 接入（LangGraph、AgentScope）/ A2A Agent 内部调用 MCP
  - 安全与沙箱 / 生产化与多实例部署 / 排错手册 / 生态与扩展 / 总结与附录
- **Agent Governance**：面向生产的智能体治理专栏，以 MCP 2025-11-25 / 2026-07-28、
  A2A v1.0.0、NIST Agent 身份原则与 OWASP Agentic Top 10 2026 为依据
  （`docs/agent-governance/`）
  - 概览与学习路线 — `docs/agent-governance/index.md`
  - 开篇 / 从 AI 治理到 Agent 治理
  - 二、六大治理维度：总览 + 2.1 身份与权限 / 2.2 MCP 工具调用网关 /
    2.3 运行时护栏 / 2.4 全链路审计 / 2.5 A2A 跨 Agent 治理 / 2.6 数据与记忆治理
  - 三、架构与选型：四层参考架构 / 开源生态选型 / 企业级方案对比 / 四步实战
  - 四、五、六：分场景实践 / 七个反模式 / 标准与趋势 / 最小落地路线图
- **AgentNovel 设计文档**：NovelCraft（AI 小说创作系统）的设计文档（`docs/agentnovel/`，
  整页 HTML 由 `deploy/html2vp.py` 转换，样式在 `docs/.vitepress/theme/agentnovel.css`）
  - 总览：把「跟 LLM 聊天写小说」变成一条可控的创作流水线 — `docs/agentnovel/index.md`
  - LangGraph 编排设计 — `docs/agentnovel/graph.md`
  - 检索系统（RAG）设计详解 — `docs/agentnovel/rag.md`
  - 护栏工程实现报告 — `docs/agentnovel/guardrails-report.md`
  - 人在回路（HITL）详细设计 — `docs/agentnovel/hitl.md`
  - 去 AI 味提示词工程详细设计 — `docs/agentnovel/deai.md`
  - 实体归一化（角色别名）详细设计 — `docs/agentnovel/entity.md`
- 更多栏目持续扩展中…

## 本地开发

```bash
npm install
npm run dev        # 本地预览 http://localhost:5173
npm run build      # 先校验 mermaid 图，再把产物构建到 docs/.vitepress/dist
npm run preview    # 预览构建结果
```

> 注意：生产 nginx 直接以 `docs/.vitepress/dist` 为站点根目录，所以本地 `npm run build`
> 会立即改动线上文件；而 CSP 里内联脚本的哈希只有跑 `./deploy/install.sh` 时才会重算，
> 哈希对不上新构建时 VitePress 的启动脚本会被 CSP 拦截，表现为页面点链接没反应。
> 构建后请务必跑一次 `./deploy/install.sh` 再算收工。

> mermaid 的图是浏览器里运行时渲染的：源码写错，构建不会报错，页面却只显示一张
> "Syntax error in text" 的报错图。`npm run build` 现在会先跑
> `deploy/check-mermaid.mjs`，用 mermaid 自己的解析器把 `docs/` 下所有
> ` ```mermaid ` 代码块过一遍，有语法错误就让构建失败（错误信息里带文件名和行号）。
> 单独跑：`node deploy/check-mermaid.mjs docs`。

## 新增栏目 / 页面

1. 在 `docs/` 下新建栏目目录（如 `docs/golang/`），添加 `index.md` 作为栏目首页；
2. 内容页一律写成 `.md` 放在栏目目录下（长文档也可整篇用 HTML 写进 `.md`，
   由 `deploy/markdown-it-html-headings` 插件补目录；早期"整页 HTML 放
   `docs/public/`"的方案已废弃）；
3. 在 `docs/.vitepress/config.mts` 中：
   - `nav` 添加顶栏入口；
   - `sidebar` 添加对应路径前缀的侧边栏分组（父目录 + 子页面）。

`docs/public/` 现在只放站点级的静态资源：`robots.txt`、`og.png`（社交分享封面）、
`favicon.svg`。内容页不要往这里放。

## SEO / 搜索引擎收录

站点是纯静态的，收录这件事分两半：**站内**要做的是让搜索引擎能抓到、能理解、
能把每页当成不同页面；**站外**要做的是把站点登记到各家的站长平台并提交 sitemap。

### 站内已经做好的

| 项 | 位置 | 说明 |
| --- | --- | --- |
| 可抓取 | `X-Robots-Tag: index, follow`（nginx） | 所有页面都允许收录 |
| 抓取入口 | `docs/public/robots.txt` | `User-agent: *` + `Allow: /`，并指向 sitemap |
| 站点地图 | `config.mts` 的 `sitemap.hostname` | 构建时自动生成 `sitemap.xml`，带 `lastmod` |
| 无后缀 URL | `config.mts` 的 `cleanUrls: true` | 站内链接、canonical、sitemap 同一套地址 |
| 唯一地址 | nginx 的 `www` → 主域名 301 | 同一份内容只留一个地址，权重不分散 |
| 每页描述 | `config.mts` 的 `transformPageData` | frontmatter 写了 `description` 的照用；没写的从正文第一段自动抽 |
| 社交卡片 | `config.mts` 的 `transformHead` | `og:*` / `twitter:*`，封面是 `docs/public/og.png` |
| 结构化数据 | 同上 | 每页一段 `application/ld+json`：`BlogPosting` + `BreadcrumbList` |
| canonical | 同上 | 每页 `<link rel="canonical">`，一律指向主域名 |

自动抽描述的逻辑在 `deploy/seo.ts`（`deriveDescription`）：取正文第一段，
去掉「上一篇讲……」这类只在栏内有意义的开头，中文换行不塞空格。

想让某一页的搜索结果摘要更准，就在该页 frontmatter 里写 `description`，
自动抽取会让位给它。

> JSON-LD 是数据块，不是可执行脚本，CSP 的 `script-src` 不管它。
> `deploy/gen-csp.py` 因此跳过 `type` 不是 JavaScript MIME 类型的 `<script>`，
> 否则每页一段的 JSON-LD 会把 CSP 头撑成几十条哈希。

### 站外：提交给搜索引擎

这部分要拿各家的账号手动做一次，做完就不用管了（sitemap 会自动更新）。

**Google Search Console**（<https://search.google.com/search-console>）

1. 添加网址类型选「域名」，填 `xmqx.online`；
2. 选 DNS 验证，把它给的 TXT 记录加到域名的 DNS 里（或者用「网址前缀」+ 放一个
   `google*.html` 验证文件到 `docs/public/`）；
3. 验证通过后进「站点地图」，填 `sitemap.xml`，提交；
4. 「网址检查」里对 `https://xmqx.online/` 请求编入索引；
5. 站点连上 Google 账号后，核心网页指标（Core Web Vitals）会在「网页体验」里出现。

**Bing Webmaster Tools**（<https://www.bing.com/webmasters>）

1. 添加站点填 `xmqx.online`；
2. 验证方式选「Import from GSC」（最省事）或 DNS；
3. 站点地图页面填 `https://xmqx.online/sitemap.xml`；
4. 顺带打开「URL 检查」提交几个重点页面。

**百度搜索资源平台**（<https://ziyuan.baidu.com>）

1. 添加并验证站点（推荐用 DNS TXT）；
2. 「普通收录」→ 手动提交 `https://xmqx.online/sitemap.xml`；
3. 「链接提交」里填站点首页；
4. 百度对 JS 渲染的页面抓取相对弱，本站所有正文都在首屏 HTML 里（VitePress 是
   SSG），不用依赖 JS，这一条影响不大。

**其它**：DuckDuckGo 用 Bing 的索引；Yandex / Brave 用各自的站长平台提交同一份
sitemap 即可。

### 提交完怎么确认收录

```bash
# 看站点被收录了多少页（site: 查询只反映索引规模，不精确）
curl -s "https://www.google.com/search?q=site:xmqx.online" -A "Mozilla/5.0" | grep -o 'xmqx.online/[^&]*' | sort -u | head

# 直接看搜索引擎有没有抓到 sitemap
curl -s https://xmqx.online/sitemap.xml | grep -o "<loc>" | wc -l
```

刚提交的一两天内看不到结果是正常的，收录通常要几天到几周。

## 部署

静态产物在 `docs/.vitepress/dist`，可直接托管到 GitHub Pages / Nginx / 任意静态服务器。

### 本机部署（nginx）

```bash
./deploy/install.sh          # 构建 + 安装 nginx 配置 + 重载 + 冒烟测试
./deploy/install.sh --check  # 只生成配置预览，不动系统
```

脚本做的事：

1. `npm ci` → `npm run build`；
2. 确认产物里没有 `.map` / `.env` / 私钥之类的东西；
3. `deploy/gen-csp.py` 扫出所有内联脚本的 SHA-256，填进 CSP 的 `script-src`；
4. 写 `/etc/nginx/sites-available/xmqx-blog` + `sites-enabled` 软链，
   以及 `/etc/nginx/conf.d/xmqx-blog-limits.conf`（限流共享内存区）；
5. `nginx -t` 校验（**失败会自动回滚到上一版配置**，不会把线上 nginx 搞挂）；
6. `systemctl reload nginx`；
7. 冒烟测试：状态码、穿越/隐藏文件/非 GET 方法、安全响应头、CSP 哈希覆盖，
   以及 robots.txt / sitemap.xml / canonical / www 跳转这几项 SEO 相关检查。

配置本身在 `deploy/nginx-xmqx-blog.conf.template`，装好后**不要手改**
`/etc/nginx/sites-available/xmqx-blog`，改模板然后重跑 `install.sh`。

### 访问地址

| 环境 | 地址 |
| --- | --- |
| 公网 | **https://xmqx.online** |
| www | https://www.xmqx.online （同一张证书，301 到主域名） |
| 本机 | `curl -H "Host: xmqx.online" http://127.0.0.1/` |

站点只在 80 / 443 上按域名提供。80 一律 301 到 HTTPS（`/.well-known/acme-challenge/`
除外，那是续签用的），不再有裸 IP 端口。80/443 在 AWS 安全组里都是放行的。

裸 IP（`http://54.206.104.234/`）和伪造 Host 会被 `conf.d/00-default-deny.conf`
直接掐断连接，不落到任何应用上。那个兜底块由 NovelCraft 的
`deploy/enable-domain.sh` 统一管理。

### HTTPS / 证书

- 证书：`/etc/letsencrypt/live/xmqx.online/`，SAN 覆盖 `xmqx.online` + `www.xmqx.online`，
  Let's Encrypt 签发，有效期 90 天（当前到 2027-01-10）。
- 自动续签：`certbot.timer`（每 12 小时检查一次，剩 30 天以内才续），
  续签走 HTTP-01，路径 `/.well-known/acme-challenge/`。
- **已演练过续签**：`sudo certbot renew --cert-name xmqx.online --dry-run` 通过。
  改 nginx 配置时别把这个 location 删了，否则续签会失败。
- TLS 只开 1.2 / 1.3（1.0/1.1 实测被服务端以 `alert protocol version` 拒绝），
  关闭 session ticket，只留 ECDHE+GCM/ChaCha20 套件。
- **没开 OCSP stapling**：Let's Encrypt 新证书的 AIA 里已经不带 OCSP 地址了，
  stapling 无从谈起。吊销状态靠 CT + 短有效期兜底。

重新签发（比如换域名）：

```bash
sudo certbot certonly --webroot -w /var/www/letsencrypt \
  -d xmqx.online -d www.xmqx.online \
  --agree-tos --register-unsafely-without-email --non-interactive
```

改完 `deploy/nginx-xmqx-blog.conf.template` 里的域名后，重跑 `./deploy/install.sh`。

### 自动部署（git 仓库更新后自动上线）

`xmqx-blog-deploy.timer` 每 2 分钟拉一次远端 `main`，有实质更新就自动
`npm ci` → 构建 → 重载 nginx → 冒烟测试。

```bash
sudo ./deploy/install-timer.sh             # 安装并启动定时器
sudo ./deploy/install-timer.sh --status    # 看状态
./deploy/auto-deploy.sh --status           # 看已部署的提交、上次结果
./deploy/auto-deploy.sh                    # 手动跑一次
./deploy/auto-deploy.sh --force            # 不管有没有更新都重新部署
sudo ./deploy/install-timer.sh --uninstall # 停掉自动部署（站点继续运行）
journalctl -u xmqx-blog-deploy -f         # 实时日志
```

行为约定：

- **没有实质更新就秒退**（约 0.1 秒），不碰线上。
- **锁冲突视为跳过，不是失败**：`install.sh` 抢不到部署锁时以退出码 75 退出
  （另有部署在并行），`auto-deploy.sh` 直接跳过，**不会**触发回滚。
  曾因把它误判为失败而 `git reset --hard`，把并发手动部署的工作区重置回了旧提交。
- **只接受快进**（`git merge --ff-only`）。远端被 rebase/force-push 改写历史时
  直接拒绝并要求人工介入，不在服务器上自动生成 merge commit。
- **工作区有未提交改动就拒绝部署**，不会自动 reset 掉你正在写的东西。
- **构建先落在暂存目录**，校验全部通过才切换到 `dist`。
  构建失败（OOM / markdown 报错 / 磁盘满）时线上站点一个字节都不会被动过。
- **部署失败自动回滚**到上一个已验证可用的提交并重新构建；
  如果回滚期间发现工作区出现了新改动，会把改动 stash 起来并停下，绝不硬删。
- 全程 `flock`，和手动 `install.sh` 互斥。
- 定时器以 `admin` 身份跑，并设了 `Nice=10` / `IOSchedulingClass=idle`，
  不和同机的 novelcraft、bandgream 抢资源。

### 安全策略

站点是纯静态产物，没有后端接口、没有上传、没有动态内容，所以能收得很紧：

- **只读**：非 `GET`/`HEAD` 一律 403（`limit_except`）。
- **不可穿越**：`../`（明文 / `%2f` / `%2e%2e` 各种编码组合）全部挡掉；
  隐藏文件、`.map`、备份稿、脚本、密钥、压缩包一律 403；`autoindex off`。
- **DoS 防护**：`client_max_body_size 1m`、读/写/发送超时、
  `reset_timedout_connection`、限流 20r/s（burst 100，超了 429）。
- **HTTPS**：80 全量 301 到 443，`Strict-Transport-Security: max-age=31536000;
  includeSubDomains`，TLS 1.2/1.3 only，session ticket 关闭。
- **CSP**：`script-src 'self' + 逐条内联脚本哈希`，**没有** `'unsafe-inline'` /
  `'unsafe-eval'`。哈希在构建时算，`verify-csp.py` 会在部署后从运行中的站点
  把 CSP 头取回来重算一遍对账——哈希对不上时浏览器会静默拦掉脚本，
  页面看着正常但功能是坏的，不对账很难发现。
- **其余响应头**：`X-Content-Type-Options`、`X-Frame-Options: DENY`、
  `Referrer-Policy`、`Permissions-Policy`、`Cross-Origin-*-Policy`、
  `COOP`/`CORP`，以及 `server_tokens off`（`Server: nginx`，不泄露版本）。
- **缓存**：`/assets/` 下带内容哈希的文件 `immutable` 一年，入口页和 404 不缓存；
  `og.png` / `favicon.svg` 缓存一周。

### 已知限制 / 后续

- **信任边界**：`admin` 有免密 sudo，且 `npm ci` 会执行仓库里的生命周期脚本。
  也就是说——**任何能往这个仓库推提交的人，都等于能在这台机器上拿到 root**。
  这是自动部署的固有代价（本机 `/data/agentNovel` 已经是同样的格局）。
  要收敛的话，正确的做法是把构建挪到独立的非特权用户 / 独立构建机上，
  服务器只接收构建好的产物；那样代价是本机不再能自己构建。
- **`npm audit` 会报 3 个漏洞**（`vite` / `esbuild`），但都只影响
  **vitepress dev 开发服务器**（跨站读取 dev server 响应、`.map` 路径穿越）。
  线上只提供 `vitepress build` 的静态产物，不跑 dev server，因此不受影响。
  若要消除，`vitepress` 2.x 仍是 alpha，不建议为此升级。
