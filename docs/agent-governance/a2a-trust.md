---
description: A2A 跨 Agent 治理：Agent Card 签名与身份验证、内部与合作方与外部三类信任域、任务委派中的权限衰减、任务内授权状态、推送通知安全与责任边界。
---

# 2.5 A2A 跨 Agent 治理：协作互通下的信任与隔离

<ArticleMindMap page="a2a-trust" />

## 1. A2A 的信任模型

A2A 把 Agent 当作标准企业应用：

- 身份在传输层验证，协议载荷本身不携带用户或客户端身份；
- Agent Card 描述技能、接口、认证方式；
- 任务有状态机，客户端可以流式订阅或注册 webhook；
- Agent 之间不共享内存、工具或上下文，协作通过消息与产物完成。

这个模型的好处是边界清楚：每个 Agent 对自己的执行负责，跨边界只交换任务与结果。治理的难点也在这里：一旦任务委派出去，上游看不到下游内部发生了什么，只能依赖对方返回的事件与产物。

## 2. 身份验证与 Agent Card 签名

### 2.1 认证方式

A2A 支持的标准安全方案包括 API Key、HTTP Auth、OAuth 2.0、OpenID Connect、mTLS。Agent 在 Agent Card 的 `securitySchemes` 与 `securityRequirements` 中声明要求，客户端通过带外流程获取凭据，在每个请求的 HTTP 头中携带。

服务端必须：

- 对每个请求做认证；
- 认证失败返回 401，权限不足返回 403；
- 使用绑定对应的错误码与认证挑战信息；
- 记录认证失败与鉴权拒绝。

### 2.2 签名 Agent Card

v1.0.0 支持用 JWS（RFC 7515）对 Agent Card 签名，签名前用 JCS（RFC 8785）规范化 JSON。规范要求：

- 签名前排除 `signatures` 字段；
- 可选字段未设置时省略，显式设置为默认值时保留；
- protected header 至少包含 `alg`、建议包含 `typ` 与 `kid`；
- 客户端验证时用 `kid` 与 `jku` 或可信密钥库取公钥；
- 至少验证一个签名再信任卡片；
- 过期或撤销的密钥不能用于验证。

签名能证明什么，需要说清楚：

- 证明卡片的来源与完整性；
- 证明卡片由持有对应私钥的一方签发；
- 不证明 Agent 的行为可靠；
- 不证明卡片里的自述能力都真实可用；
- 不证明对方会遵守你的数据使用规则。

IETF 的 A2A 治理草案也提醒：传输安全只证明对某个源的控制，不能证明卡片所描述的 Agent 身份；依赖方不应从有效签名推断卡片内容被其他具名身份背书。

## 3. 三类信任域

按信任等级划分域，比“内外网”二分更实用。

| 信任域 | 典型对象 | 允许的任务 | 凭据方式 | 额外控制 |
| --- | --- | --- | --- | --- |
| 内部可信 | 同组织、同租户、受管 Agent | 读写内部数据、执行内部变更 | 工作负载身份、短时令牌 | 审计、配额、变更审批 |
| 半可信合作方 | 合同约束下的伙伴 Agent | 受限查询、特定业务动作 | 双向 TLS 或 OAuth，受众绑定 | 数据最小化、出口白名单、结果复核 |
| 不可信外部 | 公开注册的第三方 Agent | 只读查询、公开信息、沙箱任务 | 短期凭据、匿名或伪匿名 | 网络隔离、内容检查、人工确认、禁止敏感数据 |

信任域要在网关上落地：

- 每个域独立出口；
- 每个域独立凭据；
- 每个域独立策略；
- 每个域独立审计；
- 跨域调用必须显式授权。

不要用“对方有签名卡片”作为放宽策略的理由。签名解决身份，策略解决权限。

## 4. 任务委派中的权限

### 4.1 能传什么

- 任务目标与约束；
- 必要的输入数据，按最小化原则裁剪；
- 产物格式与验收标准；
- 回调地址与认证方式；
- 委托链的标识，便于审计关联。

### 4.2 不能传什么

- 用户的长期令牌；
- 内部服务的广泛 scope 凭据；
- 与任务无关的个人信息；
- 内部网络地址与凭据；
- 可以推断其他租户数据的标识。

### 4.3 授权怎么给

A2A 提供 `TASK_STATE_AUTH_REQUIRED` 状态。Agent 在执行任务过程中需要额外授权时，把任务置为该状态，并说明需要什么。客户端可以：

- 向任务发送消息，协商、纠正或拒绝；
- 联系另一个人、Agent 或服务来完成授权；
- 通过带外或扩展约定的方式直接提供凭据；
- 如果客户端本身也是 Agent，可以把授权请求继续向上游委派，形成授权链。

规范对安全边界写得很明确：

- 凭据应通过 HTTPS 等安全带外通道提供；
- 带内传凭据会让凭据暴露给链路上的每个 Agent；
- 如果必须带内传递，凭据应绑定到发起请求的 Agent，并加密到只有该 Agent 能读；
- `TASK_STATE_AUTH_REQUIRED` 本身不构成对任何具体操作的授权；
- 授权结果不能自动沿用到后续消息，除非实现、签发方或扩展明确这样定义。

### 4.4 权限衰减

NIST 原则第二条要求委派时 scope 逐级收窄。A2A 协议不强制实现这一点，治理层要自己补：

```text
父 Agent scope:   orders:read, orders:refund, customers:read
子 Agent scope:   orders:read, orders:refund（去掉 customers:read）
下游 Agent scope: orders:read（只读，去掉退款）
```

每一跳都要检查：

- 子级请求的 scope 是否是父级 scope 的子集；
- 凭据受众是否是下一跳的目标；
- 有效期是否不超过父级；
- 是否绑定了任务 ID 或会话 ID；
- 是否可撤销。

### 4.5 谁负责

A2A 协议定义通信与任务语义，不定义法律责任。工程上可以用下面的划分：

| 环节 | 责任主体 | 应留下的证据 |
| --- | --- | --- |
| 发起任务 | 上游 Agent 的所有者 | 任务目标、授权范围、委托链 |
| 执行任务 | 下游 Agent 的所有者 | 计划、工具调用、策略决策、结果 |
| 提供凭据 | 用户或凭据签发方 | 同意记录、scope、有效期 |
| 跨域传输 | 双方网关 | 出口策略、数据分类、接收确认 |
| 事故定责 | 合同与治理流程 | 完整审计链、SLA、责任条款 |

协议不替你做定责。跨组织协作要在合同与技术上同时写清楚：数据用途、保留期限、子处理方、事件通知、审计配合。

## 5. 数据访问与任务隔离

A2A 规范 13.1 要求实现按调用者的授权边界限制所有任务与资源操作：

- 每次 A2A 操作都要做授权检查；
- 即使请求没有带 `contextId` 等过滤参数，也要按调用者边界过滤；
- `ListTasks` 只返回调用者可见的任务；
- `GetTask`、`CancelTask`、`SubscribeToTask`、推送通知配置都要验证访问权；
- 授权检查要在数据库查询之前完成，避免通过错误信息泄露资源是否存在。

多租户场景使用 `tenant` 字段做路由隔离。`tenant` 是不透明标识，必须与 Agent Card 中选定接口的 `tenant` 一致。

## 6. 推送通知安全

A2A 支持 webhook 推送。规范对双方都提了要求：

Agent 作为 webhook 调用方：

- 在请求中携带 `PushNotificationConfig.authentication` 指定的凭据；
- 设置合理超时，建议 10–30 秒；
- 失败重试采用指数退避；
- 验证 webhook URL，防止 SSRF：拒绝私有地址段、localhost、链路本地地址，必要时使用允许列表。

客户端作为接收方：

- 验证 webhook 真实性；
- 校验任务 ID 是自己创建的；
- 返回 2xx 确认；
- 幂等处理重复投递；
- 限流，使用 HTTPS；
- 推送令牌按配置独立、定期轮换。

推送通道是常被忽略的攻击面。一个允许任意 URL 的推送配置，可以把内部数据引到攻击者控制的地址。

## 7. A2A 治理扩展的现状

A2A 核心规范提供身份、认证、任务状态、签名卡片、多租户与安全建议。它没有定义统一的“治理元数据”标准，例如信任分、策略合规声明、审计回执。

社区有提案希望在 Agent Card 中增加治理元数据，也有 IETF 草案讨论端到端加密与目的绑定治理。这些属于提案或草案，落地时要标注状态，不能当成已发布标准。

工程上可用的做法：

- 用扩展机制声明治理能力，扩展默认关闭、显式协商；
- 在 Agent Card 中放可验证的注册表引用，不存放动态信任分；
- 用带签名的审计回执或内容寻址记录做跨组织证据；
- 把策略版本、评估结果、审计入口写进合同与注册表，不依赖卡片自述。

## 8. 检查清单

- [ ] 每个外部 Agent 有信任域与负责人
- [ ] Agent Card 签名验证，密钥来源可信
- [ ] 卡片自述能力与实际授权分离
- [ ] 跨域凭据受众绑定、短时、可撤销
- [ ] 委派链 scope 逐级衰减
- [ ] 不把用户令牌原样传给下游
- [ ] 任务内授权走 `TASK_STATE_AUTH_REQUIRED`，授权结果不自动沿用
- [ ] 任务列表与详情按调用者边界过滤
- [ ] 推送 webhook 防 SSRF、鉴权、幂等、限流
- [ ] 跨组织合同写清数据用途、保留、通知、审计配合
- [ ] 委派链完整记录，能定位责任段

下一站：[2.6 数据与记忆治理](/agent-governance/data-memory)，把跨 Agent 交换的数据纳入同一条记忆边界。

## 参考资料

- A2A 规范：
  [Specification v1.0.0](https://a2a-protocol.org/latest/specification/)
- A2A 企业安全：
  [Enterprise-Ready Features](https://a2a-protocol.org/latest/topics/enterprise-ready/)
- A2A v1.0 签名卡片：
  [What's New in v1.0](https://a2a-protocol.org/latest/whats-new-v1/)
- A2A 扩展治理：
  [Extension & Binding Governance](https://a2a-protocol.org/latest/topics/extension-and-binding-governance/)
- NIST Agent 身份设计原则（委托衰减、mandate）：
  [Design Tenets](https://www.nist.gov/blogs/cybersecurity-insights/design-tenets-agent-identity-management-systems)
- IETF A2A 治理草案（状态：Internet-Draft）：
  [draft-chapman-a2a-mls](https://datatracker.ietf.org/doc/html/draft-chapman-a2a-mls-01)
- OWASP Agentic Top 10 2026（ASI07、ASI08）：
  [项目页面](https://genai.owasp.org/resource/owasp-top-10-for-agentic-applications-for-2026/)
