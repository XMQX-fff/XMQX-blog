export interface MindMapNode {
  no?: string
  title: string
  points: string[]
}

export interface MindMapBranch {
  no?: string
  title: string
  nodes: MindMapNode[]
}

export interface MindMapData {
  title: string
  branches: MindMapBranch[]
}

export const agentGovernanceMindMaps: Record<string, MindMapData> = {
  index: {
    title: 'Agent Governance 专栏结构',
    branches: [
      {
        no: '定位',
        title: '一句话定位',
        nodes: [
          {
            title: 'Agent 治理',
            points: ['围绕自主决策、工具调用、跨 Agent 协作的控制体系', '让每次行动有身份、有权限、有护栏、有证据'],
          },
        ],
      },
      {
        no: '对象',
        title: '三层控制对象',
        nodes: [
          { title: 'LLM 安全', points: ['模型输入与输出', '内容过滤、注入检测、评测'] },
          { title: '应用风控', points: ['业务规则与用户权限', '规则引擎、鉴权、人工审核'] },
          { title: 'Agent 治理', points: ['决策过程、工具权限、协作边界', '全链路追溯'] },
        ],
      },
      {
        no: '主线',
        title: '六大治理维度',
        nodes: [
          { title: '身份与工具', points: ['2.1 身份与权限体系', '2.2 MCP 工具调用网关'] },
          { title: '运行时与审计', points: ['2.3 运行时护栏', '2.4 全链路审计'] },
          { title: '协作与记忆', points: ['2.5 A2A 跨 Agent 治理', '2.6 数据与记忆治理'] },
        ],
      },
      {
        no: '架构',
        title: '架构与选型',
        nodes: [
          { title: '参考架构', points: ['接入、治理、运行、观测四层', '策略决策与执行分离'] },
          { title: '生态与平台', points: ['开源组件边界与组合', '云厂商方案对比'] },
          { title: '实战', points: ['四步给现有系统补治理层'] },
        ],
      },
      {
        no: '实践',
        title: '场景与复盘',
        nodes: [
          { title: '分场景', points: ['辅助、客服、操作执行、多 Agent'] },
          { title: '反模式', points: ['七个高频坑与自查表'] },
          { title: '标准与路线图', points: ['协议、监管、技术前沿', '90 天最小落地路线'] },
        ],
      },
      {
        no: '路线',
        title: '推荐学习路线',
        nodes: [
          { title: '四步走', points: ['问题意识 → 框架与维度', '架构选型 → 场景与复盘'] },
          { title: '读者自检', points: ['五个问题检验协议与治理基础'] },
        ],
      },
    ],
  },

  'why-now': {
    title: '为什么现在必须谈 Agent Governance',
    branches: [
      {
        no: '01',
        title: '能力边界被打开',
        nodes: [
          { title: '纵向：MCP', points: ['Tools 由模型自主发现与调用', '背后可接数据库、文件系统、shell'] },
          { title: '横向：A2A', points: ['Agent Card 声明技能与认证', 'v1.0.0 支持 JWS 签名卡片'] },
          { title: '系统形态改变', points: ['一次请求变成一串自主行动', '治理对象扩展到整条执行链'] },
        ],
      },
      {
        no: '02',
        title: '生产困境',
        nodes: [
          { title: 'Demo 很顺，生产收紧', points: ['能读监控、能回滚、能查库', '上线前逐项收权限'] },
          { title: '常见结局', points: ['Agent 被削成只会查和说', '自主决策的价值没有发挥'] },
          { title: '根源', points: ['治理能力没有和能力同步建设', '身份、权限、护栏、审计缺一整套'] },
        ],
      },
      {
        no: '03',
        title: '为什么是现在',
        nodes: [
          { title: '协议补治理原语', points: ['MCP 2026-07-28 无状态化', '每请求鉴权，显式句柄管理跨调用状态'] },
          { title: '平台产品化', points: ['Foundry、AgentCore、Google Agent Platform', '治理成为平台标准构件'] },
          { title: '风险清单可执行', points: ['OWASP Agentic Top 10 2026', 'NIST Agent 身份十条原则'] },
        ],
      },
      {
        no: '04',
        title: '本文定位',
        nodes: [
          { title: '三类读者', points: ['技术负责人、Agent 开发者、安全合规团队'] },
          { title: '写作依据', points: ['规范条款、官方文档、可运行代码'] },
          { title: '边界处理', points: ['产品能力与协议条款分开写', '版本与预览状态逐项标注'] },
        ],
      },
    ],
  },

  'from-llm-to-agent': {
    title: '从 AI 治理到 Agent 治理',
    branches: [
      {
        no: '01',
        title: 'LLM 治理的边界',
        nodes: [
          { title: '四个控制面', points: ['输入提示词、模型版本、输出内容、RAG 数据'] },
          { title: '控制点集中', points: ['请求前与响应后', '中间是一次或几次模型调用'] },
        ],
      },
      {
        no: '02',
        title: '三大风险特性',
        nodes: [
          { no: '2.1', title: '自主性', points: ['执行路径由模型动态规划', '目标漂移、循环、越权尝试'] },
          { no: '2.2', title: '工具性', points: ['工具能触达真实系统', '描述、参数、返回值都不可全信'] },
          { no: '2.3', title: '协作性', points: ['风险沿委派链传递', 'TASK_STATE_AUTH_REQUIRED 只表示需要授权'] },
        ],
      },
      {
        no: '03',
        title: '三者差在哪',
        nodes: [
          { title: 'LLM 安全', points: ['管模型说了什么', '内容过滤与评测'] },
          { title: '应用风控', points: ['管用户能做什么业务操作', '规则引擎与人工审核'] },
          { title: 'Agent 治理', points: ['管为什么做、能做什么、做了什么', '决策过程、工具权限、协作边界、证据链'] },
        ],
      },
      {
        no: '04',
        title: '风险心智模型',
        nodes: [
          { title: '四个因子', points: ['权限范围 × 可达性 × 自主程度 × 不可逆性'] },
          { title: '对应控制', points: ['最小权限、网关与出口控制', '计划校验、审批与回滚'] },
        ],
      },
      {
        no: '05',
        title: '治理目标',
        nodes: [
          { title: '自主性可控', points: ['计划受执行边界约束', '越界时能停下来'] },
          { title: '调用可授权', points: ['每次调用能回答谁、凭哪条权限、做了什么'] },
          { title: '协作可追溯', points: ['委派有身份、有范围、有证据'] },
        ],
      },
    ],
  },

  framework: {
    title: '六大治理维度',
    branches: [
      {
        no: '01',
        title: '六个维度',
        nodes: [
          { title: '身份与权限', points: ['独立身份，最小权限'] },
          { title: '工具调用', points: ['注册表、网关、策略决策'] },
          { title: '运行时管控', points: ['四类护栏、熔断、人工审批'] },
          { title: '审计与追溯', points: ['统一事件、trace、证据存储'] },
          { title: '多 Agent 协作', points: ['信任域、签名卡片、权限衰减'] },
          { title: '数据与记忆', points: ['作用域、保留、删除链路'] },
        ],
      },
      {
        no: '02',
        title: '维度依赖',
        nodes: [
          { title: '一条治理流水线', points: ['身份是权限的前提', '权限是工具网关的输入'] },
          { title: '反馈回路', points: ['网关产生审计事件', '审计支撑协作与记忆治理'] },
        ],
      },
      {
        no: '03',
        title: 'NIST 十条对照',
        nodes: [
          { title: '身份与权限', points: ['01 独立身份、02 委托衰减', '03 零常驻权限、04 短时授权'] },
          { title: '运行时与工具', points: ['05 人在回路、07 策略与推理分离', '08 确定性访问决策'] },
          { title: '协作与审计', points: ['06 mandate、09 持续监控', '10 不可篡改证据'] },
        ],
      },
      {
        no: '04',
        title: '治理闭环',
        nodes: [
          { title: '五步循环', points: ['策略制定、执行点拦截、证据记录', '指标复核、策略修订'] },
          { title: '闭环价值', points: ['规则随事件与业务变化持续演进'] },
        ],
      },
      {
        no: '05',
        title: '成熟度模型',
        nodes: [
          { title: 'L0 边做边管', points: ['各自写权限与日志'] },
          { title: 'L1 集中审计', points: ['统一日志与 trace'] },
          { title: 'L2 策略驱动', points: ['网关、策略、审批流程'] },
          { title: 'L3 自适应治理', points: ['风险评分驱动权限与复核'] },
        ],
      },
    ],
  },

  'identity-permissions': {
    title: '身份与权限体系',
    branches: [
      {
        no: '01',
        title: '独立身份',
        nodes: [
          { title: 'NIST 第一条', points: ['可加密验证', '能与人类用户、服务账号区分'] },
          { title: '绑定对象', points: ['工作负载、环境、版本', '测试与生产分开'] },
          { title: '平台做法', points: ['Entra Agent ID、Workload Identity、SPIFFE', 'MCP 用 OAuth 2.1 资源服务器'] },
        ],
      },
      {
        no: '02',
        title: '三级权限',
        nodes: [
          { no: '2.1', title: '工具级', points: ['默认拒绝', 'tools/list 过滤与 tools/call 拒绝一起用'] },
          { no: '2.2', title: '参数级', points: ['结构、业务规则、风险标记', 'Schema 来源不可信时按不可信处理'] },
          { no: '2.3', title: '数据级', points: ['行、字段、租户边界下沉到数据层', '应用层过滤只能补充'] },
        ],
      },
      {
        no: '03',
        title: 'Agent RBAC',
        nodes: [
          { title: '角色设计', points: ['按 Agent 职责划分'] },
          { title: '属性与上下文', points: ['租户、任务、数据分类、风险等级'] },
          { title: '判断结果', points: ['允许、拒绝、需要审批', '审批作为独立结果'] },
        ],
      },
      {
        no: '04',
        title: '策略判断',
        nodes: [
          { title: '固定顺序', points: ['身份有效 → 显式拒绝 → 允许 → 审批 → 默认拒绝'] },
          { title: '可复现', points: ['确定性访问决策', '输出可解释、可审计'] },
        ],
      },
      {
        no: '05',
        title: '委托与凭据',
        nodes: [
          { title: '两类身份', points: ['application-only 适合后台任务', 'delegated 需要用户上下文'] },
          { title: '委托链', points: ['可验证、可衰减、不放大'] },
          { title: '凭据底线', points: ['短时、受众绑定、可撤销', '禁止 token passthrough'] },
        ],
      },
    ],
  },

  'mcp-gateway': {
    title: 'MCP 工具调用网关',
    branches: [
      {
        no: '01',
        title: '为什么需要网关',
        nodes: [
          { title: '协议边界', points: ['MCP 负责消息格式与授权框架', '安全原则由实现方执行'] },
          { title: '没有网关', points: ['策略散落在 Host、Agent、Server', '审计难以统一'] },
        ],
      },
      {
        no: '02',
        title: '调用前',
        nodes: [
          { title: '身份与授权', points: ['OAuth 2.1、RFC 8414/9728/8707', '令牌受众必须匹配'] },
          { title: '工具白名单', points: ['基于注册表，不依赖模型看到的列表'] },
          { title: '定义完整性', points: ['哈希 inputSchema、outputSchema、annotations', '定义变更触发复核'] },
          { title: '参数与风险', points: ['结构校验、业务约束、风险标记'] },
        ],
      },
      {
        no: '03',
        title: '调用中',
        nodes: [
          { title: '限流与配额', points: ['按主体与工具两个维度'] },
          { title: '资源隔离', points: ['沙箱与出口限制', '本地 Server 继承客户端权限'] },
          { title: '超时与熔断', points: ['按工具类型设超时', '熔断后冻结线程、撤销凭据'] },
        ],
      },
      {
        no: '04',
        title: '调用后',
        nodes: [
          { title: '结果脱敏', points: ['敏感字段、密钥、跨租户数据'] },
          { title: '风险复核', points: ['高危工具异步复核', '复核结果写回审计'] },
          { title: '审计', points: ['调用、决策、结果都记录', '关联 trace 与计划步骤'] },
        ],
      },
      {
        no: '05',
        title: '会话与传输',
        nodes: [
          { title: '2025 版', points: ['会话 ID 安全随机', '绑定用户标识，不用于身份认证'] },
          { title: '2026 版', points: ['移除协议级会话', '每请求鉴权、受众校验、限流、审计'] },
        ],
      },
      {
        no: '06',
        title: '落地',
        nodes: [
          { title: '最小骨架', points: ['默认拒绝', '定义哈希校验', '决策与结果都写审计'] },
          { title: '选型三问', points: ['策略写在哪、执行点在哪、审计去哪'] },
        ],
      },
    ],
  },

  'runtime-guardrails': {
    title: '运行时护栏',
    branches: [
      {
        no: '01',
        title: '护栏位置',
        nodes: [
          { title: '五个位置', points: ['输入、规划、动作、结果、输出'] },
          { title: '可见范围', points: ['位置决定护栏能看到什么', '高风险场景需要多处配合'] },
        ],
      },
      {
        no: '02',
        title: '四类护栏',
        nodes: [
          { title: '输入护栏', points: ['注入、PII、敏感主题、超长输入', '输出通过、拦截、改写、转人工'] },
          { title: '规划护栏', points: ['工具白名单、组合、步骤、预算、循环'] },
          { title: '动作护栏', points: ['最后一道阻止副作用的关口', '放在模型之外'] },
          { title: '输出护栏', points: ['脱敏、引用、Schema、一致性'] },
        ],
      },
      {
        no: '03',
        title: '熔断',
        nodes: [
          { title: '触发条件', points: ['重复失败、步骤超限、预算耗尽、异常外联', '数据外带模式、风险分数、人工急停'] },
          { title: '动作粒度', points: ['单次调用、单任务、单 Agent、全局'] },
        ],
      },
      {
        no: '04',
        title: '人在回路',
        nodes: [
          { title: '四种决策', points: ['approve、edit、reject、respond'] },
          { title: '避免审批疲劳', points: ['按风险路由、给足上下文', '超时默认拒绝、双人复核'] },
          { title: 'LangGraph 中断', points: ['需要 checkpointer', '同一 thread_id 才能恢复'] },
        ],
      },
      {
        no: '05',
        title: '组合与评测',
        nodes: [
          { title: '推荐顺序', points: ['输入 → 模型 → 规划 → 动作 → 工具', '结果护栏 → 模型 → 输出'] },
          { title: '灰度', points: ['影子、告警、强制、红队复测'] },
          { title: '版本化', points: ['规则与模型版本、提示词版本一起审计'] },
        ],
      },
    ],
  },

  'audit-traceability': {
    title: '全链路审计',
    branches: [
      {
        no: '01',
        title: '审计五问',
        nodes: [
          {
            title: '五个问题',
            points: ['谁发起、代表谁', '看到什么上下文', '为什么选择这个动作', '执行了什么、结果如何', '谁批准或拦截'],
          },
          { title: '最容易缺', points: ['上下文与决策理由', '模型日志与工具日志没有同一 trace'] },
        ],
      },
      {
        no: '02',
        title: '三层日志',
        nodes: [
          { title: '业务审计', points: ['谁对什么资源做了什么', '长期保留，面向合规'] },
          { title: 'Agent trace', points: ['计划、模型调用、工具、委派、审批', '中期保留，可采样'] },
          { title: '安全事件', points: ['鉴权失败、策略拒绝、异常外联', '进入 SIEM'] },
        ],
      },
      {
        no: '03',
        title: '核心字段',
        nodes: [
          { title: '身份与链路', points: ['agent_id、principal、delegation_chain', 'trace_id、span_id、tenant_id'] },
          { title: '决策与证据', points: ['policy_id、policy_version、decision', 'arguments_hash、result_hash'] },
          { title: '思考过程', points: ['保存结构化计划与理由摘要', '原始思维链不长期保存'] },
        ],
      },
      {
        no: '04',
        title: 'OpenTelemetry',
        nodes: [
          { title: 'GenAI 语义约定', points: ['覆盖 Agent 与工具调用', '写作时仍处于 Development 状态'] },
          { title: '关键 span', points: ['invoke_agent、execute_tool、plan'] },
          { title: '跨系统传播', points: ['W3C Trace Context 串起 MCP 与 A2A'] },
        ],
      },
      {
        no: '05',
        title: '工具链',
        nodes: [
          { title: 'LangSmith', points: ['原生 trace、数据集、评测', '支持 OTLP 接入'] },
          { title: 'Langfuse', points: ['开源可自托管', 'trace、评分、成本分析'] },
          { title: 'Collector', points: ['批处理、脱敏、采样、扇出'] },
        ],
      },
      {
        no: '06',
        title: '证据与复盘',
        nodes: [
          { title: '防篡改', points: ['独立存储、追加写入', '运行账号不能改删'] },
          { title: '采样', points: ['按风险分层', '采样决策写入事件'] },
          { title: '事故还原', points: ['按 trace 拉全 span', '定位审批、策略版本与结果'] },
        ],
      },
    ],
  },

  'a2a-trust': {
    title: 'A2A 跨 Agent 治理',
    branches: [
      {
        no: '01',
        title: '信任模型',
        nodes: [
          { title: '标准企业应用', points: ['身份在传输层验证', '载荷不携带用户或客户端身份'] },
          { title: '边界清晰', points: ['Agent 之间不共享内存、工具、上下文', '只交换任务与结果'] },
          { title: '治理难点', points: ['委派后上游看不到下游内部', '只能依赖事件与产物'] },
        ],
      },
      {
        no: '02',
        title: '身份与签名卡片',
        nodes: [
          { title: '认证方式', points: ['API Key、HTTP Auth、OAuth 2.0、OIDC、mTLS'] },
          { title: 'JWS 签名', points: ['JCS 规范化后签名', '验证 kid、jku 或可信密钥库'] },
          { title: '签名边界', points: ['证明卡片来源与完整性', '不证明行为可靠、能力真实、守约'] },
        ],
      },
      {
        no: '03',
        title: '三类信任域',
        nodes: [
          { title: '内部可信', points: ['工作负载身份、短时令牌', '审计、配额、变更审批'] },
          { title: '半可信合作方', points: ['mTLS 或 OAuth，受众绑定', '数据最小化、出口白名单'] },
          { title: '不可信外部', points: ['短期凭据、沙箱任务', '网络隔离、人工确认'] },
        ],
      },
      {
        no: '04',
        title: '任务委派',
        nodes: [
          { title: '能传什么', points: ['目标与约束、最小输入数据', '产物格式、回调地址、委托链标识'] },
          { title: '不能传什么', points: ['用户长期令牌、广泛 scope 凭据', '无关个人信息、内部网络地址'] },
          { title: '任务内授权', points: ['TASK_STATE_AUTH_REQUIRED 只表示需要授权', '授权结果不自动沿用到后续消息'] },
          { title: '权限衰减', points: ['子级 scope 是父级子集', '受众、有效期、可撤销逐跳检查'] },
        ],
      },
      {
        no: '05',
        title: '隔离与推送',
        nodes: [
          { title: '数据与任务隔离', points: ['按调用者授权边界过滤', 'tenant 字段做路由隔离'] },
          { title: '推送通知', points: ['回调地址白名单，防 SSRF', '鉴权、幂等、内容检查'] },
        ],
      },
      {
        no: '06',
        title: '责任现状',
        nodes: [
          { title: '协议边界', points: ['定义通信与任务语义', '不定义法律责任'] },
          { title: '治理扩展', points: ['核心规范缺少统一治理元数据', '社区提案与 IETF 草案要标注状态'] },
          { title: '工程做法', points: ['合同、审计、SLA 一起补'] },
        ],
      },
    ],
  },

  'data-memory': {
    title: '数据与记忆治理',
    branches: [
      {
        no: '01',
        title: '风险时间尺度',
        nodes: [
          { title: '记忆延长风险', points: ['一次写入影响几周后的决策', '控制点延伸到数据的一生'] },
          { title: 'ASI06', points: ['记忆与上下文投毒', '对话、摘要、embedding、RAG 都在范围内'] },
        ],
      },
      {
        no: '02',
        title: '五类载体',
        nodes: [
          { title: '对话上下文', points: ['生命周期：单次请求或会话', '重点：注入、PII、窗口污染'] },
          { title: '线程检查点', points: ['生命周期：一个线程', '重点：归属、访问控制、过期删除'] },
          { title: '长期记忆', points: ['生命周期：跨会话', '重点：作用域、来源、信任、保留'] },
          { title: '知识库与索引', points: ['生命周期：文档', '重点：ACL、租户命名空间、索引删除'] },
          { title: '派生摘要与缓存', points: ['生命周期比源数据更短', '重点：删除传播、TTL、自强化'] },
        ],
      },
      {
        no: '03',
        title: '威胁模型',
        nodes: [
          { title: '串数据', points: ['作用域漏传、前缀匹配过宽'] },
          { title: '记忆投毒', points: ['恶意内容被写成事实', '模型输出回流可信记忆'] },
          { title: '删除不彻底', points: ['embedding、摘要、缓存、图关系残留'] },
        ],
      },
      {
        no: '04',
        title: '作用域',
        nodes: [
          { title: '可信来源', points: ['tenant、user、agent 来自认证上下文', 'run_id、thread_id 由服务端生成'] },
          { title: '三条规则', points: ['作用域来自认证上下文', '空作用域默认拒绝', '通配只留给受控管理操作'] },
          { title: '实现细节', points: ['mem0 未传字段不构成约束', 'LangGraph 命名空间前缀匹配需要二次校验'] },
        ],
      },
      {
        no: '05',
        title: '写入治理',
        nodes: [
          { title: '固定流程', points: ['认证 → 来源分类 → 扫描 → 信任评分', '策略 → 写入 → 审计'] },
          { title: '来源决定信任', points: ['人工维护高、用户陈述中、模型生成低'] },
          { title: '重要记忆', points: ['来源可信与人工审核双因素', '模型摘要先标记未验证'] },
        ],
      },
      {
        no: '06',
        title: '读取与删除',
        nodes: [
          { title: '检索也是授权', points: ['服务端强制过滤', '逐条复核 scope、状态、有效期'] },
          { title: '保留类别', points: ['写入时带到期时间'] },
          { title: '删除链路', points: ['主记录、派生数据、备份与副本', '删除回执与重新查询验证'] },
        ],
      },
      {
        no: '07',
        title: '落地',
        nodes: [
          { title: '记忆网关', points: ['写入、检索、删除的必经点'] },
          { title: '组件边界', points: ['LangGraph Store 管跨线程数据', 'mem0 提供作用域原语与历史'] },
          { title: '运营', points: ['审计、指标、每季度演练'] },
        ],
      },
    ],
  },

  'reference-architecture': {
    title: '四层参考架构',
    branches: [
      {
        no: '01',
        title: '四层架构',
        nodes: [
          { title: '接入层', points: ['统一入口、身份认证、限流', '只确认你是谁，不负责业务授权'] },
          { title: '治理层', points: ['权限引擎、工具策略、护栏、审批、审计', 'PEP 与 PDP 可以分离部署'] },
          { title: '运行层', points: ['编排、模型调用、MCP Client、A2A', '沙箱、超时、检查点'] },
          { title: '观测层', points: ['日志、指标、trace、审计存储', '独立于运行层'] },
        ],
      },
      {
        no: '02',
        title: '决策与执行分离',
        nodes: [
          { title: 'PEP', points: ['请求路径上的策略执行点'] },
          { title: 'PDP', points: ['独立的策略决策服务'] },
          { title: '优化', points: ['Sidecar、短 TTL 缓存、批量决策', '高风险决策不缓存'] },
        ],
      },
      {
        no: '03',
        title: '一次受治理调用',
        nodes: [
          { title: '顺序', points: ['身份与受众 → PDP 决策 → 审批 → 审计 → 转发'] },
          { title: '结果处理', points: ['脱敏与校验后再回模型', '整条链路共享 trace_id'] },
        ],
      },
      {
        no: '04',
        title: '部署与故障',
        nodes: [
          { title: '部署形态', points: ['集中式、Sidecar、服务网格、SDK、平台托管'] },
          { title: '故障策略', points: ['身份与高危授权故障关闭', '低风险读可以降级并记录'] },
        ],
      },
      {
        no: '05',
        title: '多租户与性能',
        nodes: [
          { title: '五项隔离', points: ['身份、策略、数据、凭据、审计'] },
          { title: '缓存 key', points: ['所有缓存、限流、队列都带 tenant_id'] },
          { title: '延迟预算', points: ['认证 10–30ms、策略 5–20ms、参数 1–5ms', '审计异步写'] },
        ],
      },
      {
        no: '06',
        title: '自建与采购',
        nodes: [
          { title: '自建', points: ['策略高度定制、跨云、数据主权'] },
          { title: '采购', points: ['深度使用某云、需要快速上线'] },
          { title: '混合', points: ['云身份 + 自建网关与审计 + 开源策略'] },
        ],
      },
    ],
  },

  'opensource-stack': {
    title: '开源生态选型',
    branches: [
      {
        no: '01',
        title: '先划清边界',
        nodes: [
          { title: '四类能力', points: ['记录、拦截、授权、证据', '每件工具只覆盖一段'] },
          { title: '选型误区', points: ['能记录不等于能拦截', '能过滤不等于能授权'] },
        ],
      },
      {
        no: '02',
        title: '编排与框架',
        nodes: [
          { title: 'LangGraph', points: ['checkpointer 保存超步状态', 'interrupt 支持高危操作暂停'] },
          { title: 'LangGraph Auth', points: ['平台资源级授权', '不覆盖节点级工具权限'] },
          { title: 'LangChain 中间件', points: ['HITL、PII、调用上限、重试', '@wrap_tool_call 是通用挂载点'] },
        ],
      },
      {
        no: '03',
        title: '结构化输出',
        nodes: [
          { title: 'Trustcall', points: ['JSON Patch 补丁式修复'] },
          { title: '适用位置', points: ['提高结构化数据可靠性', '不放在安全边界上'] },
        ],
      },
      {
        no: '04',
        title: '网关与策略',
        nodes: [
          { title: 'ContextForge', points: ['MCP、A2A、REST/gRPC 统一入口', 'RBAC、限流、插件、OTel'] },
          { title: 'Docker MCP Gateway', points: ['容器隔离、密钥管理、调用追踪'] },
          { title: '策略引擎', points: ['OPA 通用、Cedar 授权、OpenFGA 关系授权'] },
          { title: '自研底线', points: ['注册与定义哈希、受众校验', '白名单、熔断、审计'] },
        ],
      },
      {
        no: '05',
        title: '观测与记忆',
        nodes: [
          { title: '观测', points: ['OTel 统一埋点', 'LangSmith 与 Langfuse 做视图'] },
          { title: 'mem0', points: ['作用域、history、删除', '角色映射留在应用层'] },
        ],
      },
      {
        no: '06',
        title: '护栏与最小栈',
        nodes: [
          { title: 'NeMo Guardrails', points: ['工具调用校验与工具结果校验', 'IORails 本地检查，失败关闭'] },
          { title: '最小开源栈', points: ['LangGraph + LangChain + 网关 + OPA', 'OTel + 审计存储 + mem0 + NeMo'] },
          { title: '仍需自补', points: ['身份提供方、业务权限、审批流', '跨组织信任与合同'] },
        ],
      },
    ],
  },

  'enterprise-platforms': {
    title: '企业级方案对比',
    branches: [
      {
        no: '01',
        title: '对比维度',
        nodes: [
          { title: '六个维度', points: ['身份、工具治理、运行时护栏', '审计观测、多 Agent、可迁移性'] },
        ],
      },
      {
        no: '02',
        title: 'Microsoft Foundry',
        nodes: [
          { title: '身份', points: ['Entra Agent ID + blueprint', '新身份默认没有下游权限'] },
          { title: '工具与运行时', points: ['Azure Policy 管配置', '项目 toolControls 管运行时'] },
          { title: '边界', points: ['保存通过不等于运行时允许', 'hosted agent 代码不由 Policy 检查'] },
        ],
      },
      {
        no: '03',
        title: 'AWS AgentCore',
        nodes: [
          { title: '组成', points: ['Runtime、Gateway、Identity、Memory 等服务'] },
          { title: 'Policy', points: ['在 Gateway 边界执行', 'Cedar 表达，默认拒绝'] },
          { title: '边界', points: ['只覆盖经过 Gateway 的流量', '直连互联网不受管'] },
          { title: 'Guardrails', points: ['内容过滤、PII、grounding', 'Automated Reasoning 校验输出'] },
        ],
      },
      {
        no: '04',
        title: 'Google Agent Platform',
        nodes: [
          { title: '身份与注册表', points: ['SPIFFE + IAM + Principal Access Boundary', 'Agent Registry 管理已批准资产'] },
          { title: 'Agent Gateway', points: ['入口与出口治理', '解析 MCP JSON-RPC 做工具级策略'] },
        ],
      },
      {
        no: '05',
        title: '怎么选',
        nodes: [
          { title: '四个问题', points: ['主云在哪、策略写在哪', '流量是否都过网关、审计交给谁'] },
          { title: '常见组合', points: ['云身份 + 云或自建网关', '云策略 + OPA 兜底 + OTel'] },
        ],
      },
      {
        no: '06',
        title: '可迁移性',
        nodes: [
          { title: '策略', points: ['源文件进 Git，平台策略由源文件生成'] },
          { title: '证据', points: ['统一审计 schema，保留字段映射'] },
          { title: '身份', points: ['OIDC、OAuth、SPIFFE、mTLS', '避免只在厂商 SDK 里可用'] },
        ],
      },
    ],
  },

  'hands-on-governance-layer': {
    title: '实战：四步加治理层',
    branches: [
      {
        no: '00',
        title: '起点',
        nodes: [
          { title: '已有系统', points: ['LangGraph 编排 + MCP 工具', '目标：不重写 Agent，分四步补治理'] },
          { title: '原则', points: ['每步可独立上线', '每步可回滚'] },
        ],
      },
      {
        no: '01',
        title: '第一步：补审计',
        nodes: [
          { title: '为什么先做', points: ['没有审计，权限收紧没有依据', '先记录两到四周'] },
          { title: '最小事件', points: ['统一函数写结构化事件', '生产写本地队列，由 Collector 转发'] },
          { title: '埋点', points: ['@wrap_tool_call 包住工具调用', '记录 trace_id、参数哈希、耗时、错误'] },
          { title: '验收', points: ['模型与工具调用都有事件', '能按 trace_id 还原链路', '审计存储与运行账号分离'] },
        ],
      },
      {
        no: '02',
        title: '第二步：收敛权限',
        nodes: [
          { title: '工具清单', points: ['Server、工具、风险、副作用、数据分类、负责人'] },
          { title: '流量走网关', points: ['不直连 MCP Server', '网关验证受众、过滤工具、校验参数'] },
          { title: '白名单', points: ['默认拒绝未列出的工具', 'tools/list 与 tools/call 同时收口'] },
          { title: '参数约束', points: ['网关与工具实现双重校验'] },
        ],
      },
      {
        no: '03',
        title: '第三步：人工介入',
        nodes: [
          { title: 'HITL 中间件', points: ['按环境、参数、路径触发审批', '使用持久化 checkpointer'] },
          { title: '审批界面', points: ['工具、参数、影响范围、历史、策略命中原因'] },
          { title: '风险', points: ['when 谓词恢复时必须稳定', '超时默认拒绝'] },
        ],
      },
      {
        no: '04',
        title: '第四步：统一平台',
        nodes: [
          { title: '策略即代码', points: ['agents.yaml、tools.yaml、approvals.yaml', 'PR、测试、影响分析、版本入审计'] },
          { title: '回归评测', points: ['用历史 trace 建评测集', '观察允许率、拒绝率、误拦率、审批量'] },
          { title: '复制到全量', points: ['公共中间件包、注册表接入 CI', '统一 OTel 与审计 schema'] },
        ],
      },
      {
        no: '05',
        title: '顺序与坑',
        nodes: [
          { title: '顺序理由', points: ['审计先行、权限其次', '审批第三、平台最后'] },
          { title: '常见坑', points: ['只包 Agent 层，MCP 直连绕过网关', '审计写在 Agent 进程里', 'InMemorySaver 丢审批状态'] },
        ],
      },
    ],
  },

  scenarios: {
    title: '分场景治理实践',
    branches: [
      {
        no: '01',
        title: '先分级',
        nodes: [
          { title: '分级目的', points: ['控制强度与风险匹配', '治理过度与缺位都会造成损失'] },
          { title: '持续维护', points: ['拿到写权限就升级并重新评估'] },
        ],
      },
      {
        no: '02',
        title: '内部辅助类',
        nodes: [
          { title: '风险', points: ['主要读数据，容易给全库读权限', '输出可能被复制外泄'] },
          { title: '控制', points: ['审计留痕、数据权限隔离', '只读工具，写操作走独立 Agent'] },
        ],
      },
      {
        no: '03',
        title: '客户侧 Agent',
        nodes: [
          { title: '风险', points: ['代表企业对外输出', '被诱导承诺、泄露其他客户数据'] },
          { title: '控制', points: ['内容合规、敏感信息拦截', '动作确认、会话隔离'] },
        ],
      },
      {
        no: '04',
        title: '操作执行类',
        nodes: [
          { title: '风险', points: ['直接产生副作用，可能不可逆', '权限大，误操作影响面广'] },
          { title: '控制', points: ['权限极致收敛，默认拒绝', '高危审批、可回滚、熔断急停'] },
        ],
      },
      {
        no: '05',
        title: '多 Agent 协作',
        nodes: [
          { title: '风险', points: ['信任域混乱', '权限继承放大、责任不清'] },
          { title: '控制', points: ['信任域划分、权责边界', '委派审计、权限衰减、出口控制'] },
        ],
      },
      {
        no: '06',
        title: '控制强度表',
        nodes: [
          { title: '先做必须项', points: ['按场景列出必须与建议控制', '资源有限时先做必须'] },
          { title: '升级信号', points: ['写权限、跨域、敏感数据、不可逆动作'] },
        ],
      },
    ],
  },

  antipatterns: {
    title: '七个反模式',
    branches: [
      {
        no: '01',
        title: '治理过度',
        nodes: [
          { title: '症状', points: ['每次调用都审批', '所有 Agent 按最高风险配置'] },
          { title: '后果', points: ['Agent 退化成昂贵表单', '审批疲劳、影子 Agent 出现'] },
          { title: '修法', points: ['按场景分级', '只审批高危、不可逆、跨域动作'] },
        ],
      },
      {
        no: '02',
        title: '治理缺位',
        nodes: [
          { title: '症状', points: ['只做内容过滤', '共用服务账号、参数不校验'] },
          { title: '修法', points: ['工具走网关，默认拒绝', '独立身份、三级权限、审计'] },
        ],
      },
      {
        no: '03',
        title: '权责模糊',
        nodes: [
          { title: '症状', points: ['委派链没有记录', '合同没写数据用途与事件通知'] },
          { title: '修法', points: ['每个 Agent 有所有者、SLA', '按环节定责'] },
        ],
      },
      {
        no: '04',
        title: '人机介入失效',
        nodes: [
          { title: '症状', points: ['审批太多，不看就点通过', '只显示是否允许，不显示参数与影响'] },
          { title: '修法', points: ['按风险路由、展示上下文', '超时默认拒绝、记录理由'] },
        ],
      },
      {
        no: '05',
        title: '记忆失控',
        nodes: [
          { title: '症状', points: ['敏感数据无法按用户删除', '跨租户检索到别人的记忆'] },
          { title: '修法', points: ['作用域、来源、保留、删除', '派生数据一起处理'] },
        ],
      },
      {
        no: '06',
        title: '标准不一',
        nodes: [
          { title: '症状', points: ['各团队一套权限逻辑与日志格式', '同一工具风险等级不同'] },
          { title: '修法', points: ['统一身份、注册表、审计 schema', '策略即代码'] },
        ],
      },
      {
        no: '07',
        title: '第三方信任泛滥',
        nodes: [
          { title: '症状', points: ['外部 Agent 放开内部权限', '外部结果直接进内部上下文'] },
          { title: '修法', points: ['按信任域最小权限', '签名与授权分开、出口白名单'] },
        ],
      },
      {
        no: '08',
        title: '共同根源',
        nodes: [
          { title: '五个缺口', points: ['没有风险分级、责任模型、证据链', '没有统一标准、把提示词当控制'] },
          { title: '治理抓手', points: ['确定性执行点、统一证据、明确责任'] },
        ],
      },
    ],
  },

  'standards-trends': {
    title: '标准与未来趋势',
    branches: [
      {
        no: '01',
        title: 'MCP 演进',
        nodes: [
          { title: '无状态化', points: ['移除 initialize、协议级会话、ping', '每个请求携带协议版本与能力'] },
          { title: '身份方向', points: ['DPoP、Workload Identity Federation', 'ID-JAG、RFC 8693 token exchange'] },
          { title: '工具注解', points: ['注解只提供风险提示', '未来可能结构化为风险词汇'] },
        ],
      },
      {
        no: '02',
        title: 'A2A 演进',
        nodes: [
          { title: 'v1.0.0', points: ['PascalCase 方法名、proto 权威定义', 'JWS 签名卡片、多租户 tenant'] },
          { title: '治理能力', points: ['任务内授权、按调用者过滤', '推送通知安全要求'] },
          { title: '缺口', points: ['没有统一治理元数据标准', '社区提案与 IETF 草案要标注状态'] },
        ],
      },
      {
        no: '03',
        title: '协议分工',
        nodes: [
          { title: 'MCP', points: ['Agent 连工具与数据', '授权粒度：工具、scope、资源'] },
          { title: 'A2A', points: ['Agent 连 Agent', '授权粒度：任务、技能、租户'] },
          { title: '统一治理', points: ['身份、策略、审计不能各建一套'] },
        ],
      },
      {
        no: '04',
        title: '监管与标准',
        nodes: [
          { title: 'NIST', points: ['AI RMF、AI 600-1', 'Agent 身份十条原则'] },
          { title: 'ISO/IEC 42001', points: ['AI 管理体系，关注组织与流程'] },
          { title: '欧盟 AI Act', points: ['高风险义务与时间线', '日志与人类监督成为法定义务'] },
          { title: 'OWASP', points: ['Agentic Top 10 2026', '十类风险作为威胁建模起点'] },
        ],
      },
      {
        no: '05',
        title: '技术前沿',
        nodes: [
          { title: '自治治理', points: ['风险评分驱动审批与降级', '动态调整受确定性策略约束'] },
          { title: '形式化验证', points: ['LeanGuard、Soteria、VEPA', '先用于资金、权限、出口等高风险规则'] },
          { title: '数字孪生审计', points: ['历史 trace 回放、影子模式', '孪生是证据来源'] },
          { title: '供应链', points: ['工具定义哈希与签名、SBOM', '运行时行为基线'] },
        ],
      },
      {
        no: '06',
        title: '组织与观察点',
        nodes: [
          { title: '职责划分', points: ['委员会、平台、开发、安全、合规', '治理团队做平台与标准提供者'] },
          { title: '未来 12 个月', points: ['MCP 身份与委托、A2A 治理扩展', '策略语言、证据格式、形式化验证'] },
          { title: '基本盘', points: ['独立身份、最小权限、确定性执行点', '全链路证据、人在回路'] },
        ],
      },
    ],
  },

  roadmap: {
    title: '最小落地路线图',
    branches: [
      {
        no: '01',
        title: '路线图总览',
        nodes: [
          { title: '四步', points: ['全链路审计 2–4 周', '权限收敛 4–6 周', '人工介入 3–4 周', '统一平台 8–12 周'] },
          { title: '依赖关系', points: ['审计给权限依据', '权限给审批减负', '平台让单点方案规模化'] },
        ],
      },
      {
        no: '02',
        title: '第一步：审计',
        nodes: [
          { title: '交付物', points: ['统一 schema、身份与版本、埋点、trace、独立存储'] },
          { title: '验收', points: ['10 分钟还原一次任务', '敏感字段脱敏'] },
          { title: '指标', points: ['审计覆盖率、trace 完整率、复盘时长'] },
        ],
      },
      {
        no: '03',
        title: '第二步：权限',
        nodes: [
          { title: '交付物', points: ['工具注册表、白名单、参数约束、数据边界、网关'] },
          { title: '验收', points: ['未注册工具无法调用', 'Agent 无法直连 Server', '跨租户查询被拒绝'] },
          { title: '指标', points: ['白名单覆盖率、未登记调用数、过期权限数'] },
        ],
      },
      {
        no: '04',
        title: '第三步：人工介入',
        nodes: [
          { title: '交付物', points: ['高风险动作清单、审批策略、审批界面、持久化检查点'] },
          { title: '验收', points: ['生产删除、回滚、权限变更必须审批', '超时默认拒绝', '急停一分钟生效'] },
          { title: '指标', points: ['审批覆盖率、时长、通过率、超时拒绝数'] },
        ],
      },
      {
        no: '05',
        title: '第四步：统一平台',
        nodes: [
          { title: '交付物', points: ['统一身份、策略仓库、网关、审计、看板'] },
          { title: '验收', points: ['新 Agent 有标准接入流程', '策略变更走 PR 与测试'] },
          { title: '指标', points: ['接入周期、变更回滚率、事件闭环率'] },
        ],
      },
      {
        no: '06',
        title: '90 天排期',
        nodes: [
          { title: '前 4 周', points: ['盘点资产与风险', '审计 schema、埋点、trace'] },
          { title: '中 4 周', points: ['工具注册表、白名单、网关试点', '参数与数据约束、凭据改造'] },
          { title: '后 4 周', points: ['高危审批与持久化检查点', '策略仓库、评测集、看板'] },
        ],
      },
      {
        no: '07',
        title: '组织与原则',
        nodes: [
          { title: '最小配置', points: ['负责人、平台、安全、业务、合规'] },
          { title: '三条原则', points: ['先有证据再收紧权限', '硬控制放在模型之外', '用指标与演练证明有效'] },
        ],
      },
    ],
  },
}
