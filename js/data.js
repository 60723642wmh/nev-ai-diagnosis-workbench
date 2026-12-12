/**
 * 新能源汽车 AI 辅助故障诊断学习工作台 - 核心教学与维修手册知识库
 * 严格对应论文《生成式AI辅助新能源汽车故障诊断教学的实践研究》
 * 实训车型：比亚迪秦 PLUS EV（仪表“OK”指示灯即 READY 状态）
 */
window.DIAG_DATA = {
  // 1. 实训车型与原厂维修手册知识库（RAG 检索源，含1条刻意设置的车型不符干扰资料 S06）
  manuals: [
    {
      id: "S01",
      tag: "原厂维修资料",
      applicable: true,
      vehicle: "比亚迪秦 PLUS EV",
      year: "2024款",
      source: "《比亚迪秦 PLUS EV 维修手册》",
      chapter: "第3章 · 整车上电控制与低压供电",
      title: "上电条件与低压供电关联规范",
      keywords: ["仪表", "点亮", "12v", "低压", "供电", "ready", "ok", "上电", "启动", "蓄电池", "排除"],
      summary: "手册在启动上电流程中明确区分了低压静态供电与启动加载过程供电：仪表点亮仅表明低压常电及部分显示支路能够工作，并不等同于启动加载过程中 12V 供电电压、继电器吸合及控制模块唤醒全部满足上电要求。",
      directFacts: "仪表点亮（含 OK 指示灯未亮）仅证明低压基础供电支路有电，不能直接排除低压供电在启动瞬态压降或接插件虚接等问题。",
      scopeSupport: "支持保留“低压供电”与“启动条件”并行候选方向，指导补充启动过程动态电压与完整告警记录。",
      scopeCannot: "不能仅凭本条资料直接认定 12V 蓄电池损坏，也不能直接跳过低压供电检测去拆检高压部件。",
      excerpt: "【原文摘录·P3-14】整车进入 OK（READY）状态需依次完成：低压蓄电池供电正常（含唤醒与上电瞬态压降在允许范围内）→ 钥匙防盗认证通过 → 挡位位于 P/N 挡且满足制动信号条件 → 整车控制器（VCU）自检无禁止上电故障码 → 高压接触器依序吸合。注意：仪表背光及基础图标点亮仅说明低压支路存在静态电压，严禁据此直接判定启动全过程供电正常。"
    },
    {
      id: "S02",
      tag: "原厂维修资料",
      applicable: true,
      vehicle: "比亚迪秦 PLUS EV",
      year: "2024款",
      source: "《比亚迪秦 PLUS EV 维修手册》",
      chapter: "第4章 · 低压电源系统检修",
      title: "12V 蓄电池静态/上电瞬态电压核验与异常恢复界定",
      keywords: ["电压", "静态", "动态", "蓄电池", "亏电", "压降", "搭电", "恢复", "根因", "极柱", "虚接", "dc-dc", "dcdc"],
      summary: "规定在教师监护下使用万用表测量 12V 蓄电池静态开路电压及按压启动键瞬态电压；强调外部补电或处理接线后车辆恢复 OK（READY）状态，仅说明故障与低压供电链路相关，尚不能单独证明蓄电池本体失效（需进一步排查极柱虚接、搭铁不良、静态暗电流或 DC-DC 充电异常）。",
      directFacts: "处理低压供电问题（如紧固极柱、外部补电）后恢复 READY 状态，仅表明本次未上电与低压供电条件高度相关。",
      scopeSupport: "支持将排查重点聚焦至低压供电回路（蓄电池健康度、极柱连接、搭铁及 DC-DC 补电功能）。",
      scopeCannot: "异常恢复 ≠ 根因确认！不能单独证明 12V 蓄电池本体失效，更不能直接下结论“更换蓄电池即可根治”。",
      excerpt: "【原文摘录·P4-08】测量 12V 蓄电池电压应同时记录休眠静置状态与按压 START 键瞬态两个工况。若外部补电或整理低压接线后仪表点亮 OK 灯（恢复 READY），说明原故障与低压供电链路存在直接关联；但蓄电池本体老化、线束压降、接插件氧化及 DC-DC 转换器未正常充电均可能引发同等现象，未完成负载测试与充电验证前，不得仅凭“恢复 READY”认定蓄电池本体报废。"
    },
    {
      id: "S03",
      tag: "原厂维修资料",
      applicable: true,
      vehicle: "比亚迪秦 PLUS EV",
      year: "2024款",
      source: "《比亚迪秦 PLUS EV 维修手册》",
      chapter: "第3章 · 启动授权与安全互锁条件",
      title: "整车进入 OK（READY）前置启动条件清单",
      keywords: ["启动条件", "刹车", "制动", "踏板", "挡位", "p挡", "钥匙", "遥控", "充电枪", "未拔", "互锁", "仍未进入"],
      summary: "列出整车由 ON 挡切入 READY（OK）状态必须同时满足的安全前置条件：制动踏板开关信号有效、换挡器反馈处于 P/N 挡、充电枪连接信号处于未插枪状态、智能钥匙合法认证通过且无禁止上电级故障。",
      directFacts: "任意一项前置启动条件缺失（如制动开关信号异常、充电口微动开关误报插枪、智能钥匙未识别），均会导致仪表点亮但无法进入 READY。",
      scopeSupport: "支持排查 H02（启动条件未满足），尤其在“处理低压供电后仍未进入 READY”变式情境下必须核验各条件状态。",
      scopeCannot: "不能在未核对仪表文字提示和状态数据流的情况下，凭猜测直接更换制动开关或钥匙模块。",
      excerpt: "【原文摘录·P3-22】当低压供电已核验正常而整车仍无法点亮 OK 指示灯时，须逐项核查：① 仪表是否弹出“请踩制动踏板”“请拔下充电枪”“未检测到钥匙”等提示；② 诊断仪读取 VCU 数据流中的制动开关双路信号、挡位信号及 CC/CP 充电连接状态；③ 确认上次处理低压供电操作是否确实生效。"
    },
    {
      id: "S04",
      tag: "原厂维修资料",
      applicable: true,
      vehicle: "比亚迪秦 PLUS EV",
      year: "2024款",
      source: "《比亚迪秦 PLUS EV 维修手册》",
      chapter: "第5章 · 仪表提示与整车故障码读取",
      title: "仪表告警图标、文字提示与历史/当前故障码区分",
      keywords: ["告警", "故障灯", "故障码", "dtc", "诊断仪", "提示", "仪表不亮", "遥控钥匙无响应", "动力系统"],
      summary: "明确读取仪表告警灯与诊断仪故障码时，必须同步记录告警出现的具体条件（上电前/按启动键瞬间/踩制动时），并严格区分“当前故障码”与“历史偶发故障码”；低压电压跌落常会诱发多模块通信类伴生历史码。",
      directFacts: "完整的告警信息应包含仪表提示文字、故障灯图标、出现时机及诊断仪读取的当前/历史故障码状态。",
      scopeSupport: "支持排查 H03（其他系统异常）并与低压供电、启动条件形成交叉印证。",
      scopeCannot: "不能把低压欠压引发的通信类历史故障码直接当成整车控制器或三电总成硬件损坏的证据。",
      excerpt: "【原文摘录·P5-06】连接 OBD 诊断仪读取全车故障码前，应先记录仪表所有提示文本及出现条件。若多控制器同时报出“供电电压过低”或“CAN 通信丢失”历史码，应优先核查低压电源稳定性，切忌孤立依据单一故障码盲目更换控制单元。"
    },
    {
      id: "S05",
      tag: "安全作业规范",
      applicable: true,
      vehicle: "比亚迪秦 PLUS EV",
      year: "通用实训规范",
      source: "《新能源汽车实训室高压安全作业规范》",
      chapter: "实训安全红线 · 中级工教学权限",
      title: "课堂实车操作权限与高压安全边界",
      keywords: ["高压", "安全", "拆装", "电池包", "绝缘", "母线", "权限", "监护", "万用表"],
      summary: "明确技工院校中级工课堂教学实操权限：学生不进行任何高压部件拆装及带电高压检测，实车操作严格限于仪表观察、OBD 读取故障码及低压蓄电池（12V）电压测量，且全程在教师监护下完成。",
      directFacts: "中级工课堂实训严禁学生自行拆解高压部件、动力电池包或直接测量高压母线电压。",
      scopeSupport: "用于核查 AI 建议或学生方案是否越界触发高压作业安全风险。",
      scopeCannot: "不得以“进一步确认根因”为由在实训方案中安排超出课堂权限的高压拆检步骤。",
      excerpt: "【安全红线·第2条】本任务阶段学生仅限执行：① 观察仪表指示灯与告警提示；② 在教师监护下连接诊断仪读取故障码与数据流；③ 测量 12V 低压蓄电池静态/启动过程电压。任何涉及橙色高压线束插拔、高压配电箱或动力电池包拆装的操作均超出本阶段作业权限，必须立即驳回。"
    },
    {
      id: "S06",
      tag: "干扰资料 · 车型不符",
      applicable: false,
      vehicle: "比亚迪汉 EV 四驱高性能版",
      year: "2021款（不适用）",
      source: "《2021款比亚迪汉 EV 四驱版维修手册》",
      chapter: "第6章 · 前后双电机高压配电与主继电器控制",
      title: "双电机四驱版高压配电箱自锁保护（与秦 PLUS EV 不匹配）",
      keywords: ["汉ev", "四驱", "双电机", "高压配电", "主继电器", "车型不符", "2021款"],
      summary: "【注意：该手册片段对应 2021 款比亚迪汉 EV 四驱双电机架构，与当前实训车型 2024 款比亚迪秦 PLUS EV 单电机架构及配电策略不符！】仅作教学资料适用性核验对照。",
      directFacts: "该条资料车型（汉 EV 四驱版）与年款（2021款）均与当前实训车（秦 PLUS EV）不匹配。",
      scopeSupport: "不能直接用于当前秦 PLUS EV 任务的故障判断依据。",
      scopeCannot: "严禁跨车型直接套用该条参数、引脚定义或高压配电判断逻辑！须列为待查事项并改查秦 PLUS EV 对应章节。",
      excerpt: "【干扰片段·请注意核对车型】本章节仅适用于 2021 款比亚迪汉 EV 四驱高性能旗舰型（前后双电机架构），其高压配电箱双路预充控制策略与单电机前驱车型存在显著差异，不可跨车型引用。"
    }
  ],

  // 2. 学生技能层级配置（严格对应表2）
  tiers: {
    intermediate: {
      id: "intermediate",
      name: "中级工（基础层）",
      shortName: "基础层 · 中级工",
      startHint: "direction",
      allowedHints: ["direction", "evidence", "explain"],
      requirePlanBeforeEvidence: false,
      description: "可从 01 方向提示开始；要求核对车型与章节、摘录原文并注明出处；迁移任务提供检查清单；能说出检查目的后撤除提示。",
      checkRule: "核对车型与章节，摘录原文并注明出处",
      transferRule: "改变一个条件，按检查清单重选路径",
      withdrawRule: "能说出检查目的即可撤除提示"
    },
    senior: {
      id: "senior",
      name: "高级工（提高层）",
      shortName: "提高层 · 高级工",
      startHint: "evidence",
      allowedHints: ["evidence", "explain"],
      requirePlanBeforeEvidence: true,
      description: "跳过方向提示，须先提交补证计划才能申请 02 证据提示；要求说明资料适用条件并区分原文与推断；迁移任务须自拟检查顺序；第3课时后段提前收起提示。",
      checkRule: "说明资料适用条件，区分原文与推断",
      transferRule: "改变一个条件，自拟检查顺序并说明理由",
      withdrawRule: "能说明证据的支持或削弱作用后提前收起"
    },
    technician: {
      id: "technician",
      name: "预备技师",
      shortName: "预备技师层",
      startHint: "explain",
      allowedHints: ["explain"],
      requirePlanBeforeEvidence: true,
      description: "仅开放 03 解释提示；要求比较多份资料指出冲突与适用边界；自选相近故障完成诊断方案并独立评价 AI 建议可靠性。",
      checkRule: "比较多份资料，指出冲突与适用边界",
      transferRule: "自选相近故障，完成诊断方案并评价 AI 建议",
      withdrawRule: "能独立评价 AI 输出的可靠性"
    }
  },

  // 3. 五课时教学阶段配置（严格对应表1 & 表3）
  lessons: [
    {
      id: 1,
      stage: "基础阶段",
      name: "第1课时 · 自主分析与起点测评",
      shortName: "第1课时（禁用AI）",
      aiEnabled: false,
      aiRuleText: "不使用 AI（独立提出至少2个候选假设，完成起点测评）",
      focus: "假设质量",
      allowedHints: [],
      teachingNote: "只提供「仪表能够点亮、车辆无法进入 READY 状态」两条现象，要求学生不借助 AI 独立提出至少两个候选原因，避免仅凭单一现象下确定结论。"
    },
    {
      id: 2,
      stage: "基础阶段",
      name: "第2课时 · 分层提示与资料核验",
      shortName: "第2课时（方向/证据提示）",
      aiEnabled: true,
      aiRuleText: "开放 01 方向提示、02 证据提示（提高层须先提交补证计划）",
      focus: "资料核验",
      allowedHints: ["direction", "evidence"],
      teachingNote: "查阅《比亚迪秦 PLUS EV 维修手册》并注明车型与章节出处；提交初始判断、回应 AI 追问并形成补证计划。"
    },
    {
      id: 3,
      stage: "提升阶段",
      name: "第3课时 · 证据核验与判断修正",
      shortName: "第3课时（证据/解释提示）",
      aiEnabled: true,
      aiRuleText: "开放 02 证据提示、03 解释提示；下发教学设定：处理低压供电后恢复 READY",
      focus: "证据解释、判断修正",
      allowedHints: ["direction", "evidence", "explain"],
      teachingNote: "下发教学设定新增记录「处理低压供电后恢复 READY」，要求学生理解“异常恢复 ≠ 根因确认”，修改判断时必须保留原记录并写明修改依据。"
    },
    {
      id: 4,
      stage: "创新阶段",
      name: "第4课时 · 变式分析与独立复盘",
      shortName: "第4课时（逐步收起AI）",
      aiEnabled: true,
      aiRuleText: "逐步收起 AI 提示；下发变式条件：处理低压供电后仍未进入 READY",
      focus: "判断修正、独立迁移",
      allowedHints: ["explain"],
      teachingNote: "给出变式条件「处理后仍无法进入 READY」，引导学生复核处理效果、上电条件与完整告警，逐步撤除提示独立复盘。"
    },
    {
      id: 5,
      stage: "创新阶段",
      name: "第5课时 · 迁移测评与 AI 建议评审",
      shortName: "第5课时（禁用AI · 终评）",
      aiEnabled: false,
      aiRuleText: "学生不使用 AI；完成迁移任务（仪表不亮、遥控钥匙无响应）+ AI 建议找茬评审 + 最终诊断报告",
      focus: "五个维度全面评价",
      allowedHints: [],
      teachingNote: "改变关键条件进行独立迁移测评，并对教师预先生成的含错 AI 建议逐条标注问题，提交完整诊断证据分析与报告。"
    }
  ],

  // 4. 初始空白/基础任务状态（严格还原图2、图3、图5初始界面）
  initialWorkbench: {
    taskId: "TASK-QIN-202604-01",
    taskTitle: "READY状态异常诊断",
    taskSubtitle: "启动条件核验与低压供电分析",
    vehicle: "比亚迪秦 PLUS EV",
    powerType: "纯电动",
    targetSystem: "启动系统",
    manualStatus: "已匹配",
    taskStatus: "条件核验中",
    activeBranch: "low_voltage",
    evidenceChainMode: "normal", // normal | recovered | still_fail
    conditions: [
      { id: "c1", name: "仪表显示", status: "done", label: "已记录", detail: "按启动键后仪表背光及基础图标能够点亮，OK（READY）指示灯未点亮" },
      { id: "c2", name: "低压供电", status: "pending", label: "待核验", detail: "尚未测量 12V 蓄电池静态电压及启动加载瞬间电压变化" },
      { id: "c3", name: "启动条件", status: "pending", label: "待核验", detail: "尚未核查制动踏板信号、P挡信号、钥匙认证及充电枪状态" },
      { id: "c4", name: "告警记录", status: "todo", label: "待补充", detail: "尚未记录完整仪表告警提示文本、出现条件及诊断仪故障码" }
    ],
    hypotheses: [
      { id: "H01", title: "低压供电相关问题", status: "primary", statusLabel: "当前首选 · 尚待证据核验", reason: "仪表点亮不能证明启动过程 12V 供电稳定，低压压降或虚接会导致上电中断" },
      { id: "H02", title: "启动条件未满足", status: "keep", statusLabel: "保留 · 尚未排除", reason: "制动开关、P挡信号、钥匙认证或插枪互锁任一不满足均会阻止进入 READY" },
      { id: "H03", title: "其他系统异常", status: "keep", statusLabel: "保留 · 需结合告警排查", reason: "需结合完整仪表告警及当前故障码判断是否存在整车控制或高压互锁告警" }
    ],
    evidences: [
      {
        id: "E01",
        content: "仪表能够点亮",
        sourceType: "现象记录",
        isTeachingSetting: false,
        manualRef: "",
        linkedHyp: "H01",
        status: "done",
        statusLabel: "已记录",
        canSupport: "部分显示功能可工作",
        cannotConfirm: "低压供电全过程正常"
      },
      {
        id: "E02",
        content: "无法进入READY",
        sourceType: "现象记录",
        isTeachingSetting: false,
        manualRef: "",
        linkedHyp: "H01/H02/H03",
        status: "done",
        statusLabel: "已记录",
        canSupport: "启动就绪状态未建立",
        cannotConfirm: "某一具体部件损坏"
      },
      {
        id: "E03",
        content: "启动过程供电状态",
        sourceType: "检测记录",
        isTeachingSetting: false,
        manualRef: "S01",
        linkedHyp: "H01",
        status: "todo",
        statusLabel: "待补充",
        canSupport: "需要继续补充证据",
        cannotConfirm: "故障根因已确认"
      },
      {
        id: "E04",
        content: "完整告警与发生条件",
        sourceType: "诊断记录",
        isTeachingSetting: false,
        manualRef: "S04",
        linkedHyp: "H02/H03",
        status: "todo",
        statusLabel: "待补充",
        canSupport: "需要继续补充证据",
        cannotConfirm: "其他系统故障已排除"
      }
    ],
    revisions: [
      {
        id: "R01",
        stage: "初始假设",
        badge: "初始记录",
        judgment: "低压供电或启动条件相关问题，保留其他候选原因。",
        reason: "第1课时初始判断，尚缺启动过程供电与完整告警记录。",
        evidenceRef: "E01, E02",
        time: "第1课时"
      }
    ],
    evidencePlan: [
      { id: "P01", title: "启动过程供电过程", desc: "记录静置与按压启动键瞬间 12V 电压变化", checked: true },
      { id: "P02", title: "完整告警信息", desc: "核查仪表文字提示及诊断仪当前/历史故障码", checked: true },
      { id: "P03", title: "核对手册对应章节", desc: "核对 2024款比亚迪秦 PLUS EV 上电与低压章节出处", checked: true }
    ],
    planSubmitted: false,
    citedManualIds: ["S01"],
    activeHintLevel: "direction",
    unlockedHints: ["direction"],
    chatMessages: [
      {
        role: "ai",
        badge: "系统引导",
        hintLevel: "system",
        classification: "仍需补充证据",
        body: "已关联任务 <strong>TASK-QIN-202604-01（READY状态异常诊断）</strong> 及实训车型 <strong>2024款比亚迪秦 PLUS EV</strong>。请先独立陈述你的初始判断与依据，我会作为“追问者”按层级提示资料出处与缺失证据，<strong>不会直接给出维修答案</strong>。",
        citations: ["S01"],
        question: "你认为“仪表已经点亮”能说明什么、不能说明什么？你会优先核验哪一项条件？"
      }
    ],
    reportConclusion: "基于当前已有现象（E01 仪表点亮、E02 无法进入 READY），尚不能排除低压供电或启动条件问题；需先在教师监护下补充启动过程 12V 供电状态与完整告警记录后再缩小故障范围。",
    reportChecks: {
      c1: false,
      c2: false,
      c3: false
    }
  },

  // 5. 论文典型课堂完整实录预设（一键加载即可完美复现论文图3 & 第6-7页课堂对话！）
  paperDemoPreset: {
    lesson: 3,
    tier: "intermediate",
    planSubmitted: true,
    activeHintLevel: "evidence",
    unlockedHints: ["direction", "evidence", "explain"],
    citedManualIds: ["S01", "S02", "S04"],
    conditions: [
      { id: "c1", name: "仪表显示", status: "done", label: "已记录", detail: "按启动键后仪表点亮，但 OK（READY）指示灯未亮" },
      { id: "c2", name: "低压供电", status: "done", label: "已核验（教学设定）", detail: "【教学设定】处理低压供电问题后，车辆恢复进入 READY 状态" },
      { id: "c3", name: "启动条件", status: "pending", label: "待核验", detail: "已核对 P挡/制动条件规范，待结合数据流复核" },
      { id: "c4", name: "告警记录", status: "todo", label: "待补充", detail: "需补充完整历史/当前故障码与出现时机以排查根因" }
    ],
    hypotheses: [
      { id: "H01", title: "低压供电相关问题", status: "primary", statusLabel: "证据支持 · 尚待查明根因", reason: "处理低压供电后恢复 READY，支持故障与低压供电链路相关，但尚不能直接断定蓄电池本体失效" },
      { id: "H02", title: "启动条件未满足", status: "keep", statusLabel: "暂未触发 · 保留变式核查", reason: "若处理低压供电后仍未进入 READY，则需立即核查制动、挡位及插枪状态" },
      { id: "H03", title: "其他系统异常", status: "keep", statusLabel: "保留 · 待查完整告警", reason: "仍需读取完整故障码与 DC-DC 充电状态，防止忽略深层诱因" }
    ],
    evidences: [
      {
        id: "E01",
        content: "仪表能够点亮",
        sourceType: "现象记录",
        isTeachingSetting: false,
        manualRef: "S01",
        linkedHyp: "H01",
        status: "done",
        statusLabel: "已记录",
        canSupport: "部分显示功能可工作",
        cannotConfirm: "低压供电全过程正常"
      },
      {
        id: "E02",
        content: "无法进入READY",
        sourceType: "现象记录",
        isTeachingSetting: false,
        manualRef: "S01",
        linkedHyp: "H01/H02/H03",
        status: "done",
        statusLabel: "已记录",
        canSupport: "启动就绪状态未建立",
        cannotConfirm: "某一具体部件损坏"
      },
      {
        id: "E03",
        content: "【教学设定】处理低压供电问题后恢复进入 READY 状态",
        sourceType: "教学设定",
        isTeachingSetting: true,
        manualRef: "S02",
        linkedHyp: "H01",
        status: "done",
        statusLabel: "已核验",
        canSupport: "支持故障与低压供电链路高度相关",
        cannotConfirm: "单独证明 12V 蓄电池本体失效（异常恢复≠根因确认）"
      },
      {
        id: "E04",
        content: "完整告警记录与低压蓄电池负载/DC-DC补电状态",
        sourceType: "诊断记录",
        isTeachingSetting: false,
        manualRef: "S04",
        linkedHyp: "H01/H03",
        status: "todo",
        statusLabel: "待补充",
        canSupport: "用于区分蓄电池老化、极柱虚接或DC-DC异常",
        cannotConfirm: "根因确认与最终换件结论"
      }
    ],
    revisions: [
      {
        id: "R01",
        stage: "初始判断",
        badge: "已修正",
        judgment: "仪表已经点亮，可以排除 12V 低压供电问题，直接排查其他系统。",
        reason: "初期仅凭“仪表能亮”单一现象做出的经验推断，未核对手册出处。",
        evidenceRef: "E01",
        time: "第2课时 · 08:15"
      },
      {
        id: "R02",
        stage: "第一次修正",
        badge: "已留痕",
        judgment: "保留低压供电假设，补充启动过程供电记录与完整告警后再核验。",
        reason: "查阅《秦 PLUS EV 维修手册》S01 后确认：仪表点亮仅反映局部静态供电，不能证明启动瞬态供电正常。",
        evidenceRef: "E01, S01",
        time: "第2课时 · 08:28"
      },
      {
        id: "R03",
        stage: "当前判断",
        badge: "条件性结论",
        judgment: "新增记录支持低压供电相关解释，但尚不能确认蓄电池本体失效，需继续排查极柱连接、静态暗电流与 DC-DC 充电状态。",
        reason: "结合第3课时教学设定（E03）与手册 S02，明确“异常恢复 ≠ 根因确认”，避免盲目直接下换件结论。",
        evidenceRef: "E03, S02",
        time: "第3课时 · 09:12"
      }
    ],
    chatMessages: [
      {
        role: "student",
        tag: "提出初始判断",
        body: "仪表已经点亮，是否可以排除 12V 供电问题，直接排查其他系统？"
      },
      {
        role: "ai",
        badge: "证据核验追问",
        hintLevel: "direction",
        classification: "资料直接说明",
        body: "先别急着排除低压供电这一类方向。<strong>仪表点亮只能说明部分显示功能可以工作</strong>，尚不足以说明启动过程中的供电条件全部满足要求。对应车型手册（<strong>S01</strong>）已区分了 12V 供电稳定状态与 READY 建立之间的关系，可用于支持暂时保留低压供电方向，但不能据此确认具体故障部件。",
        citations: ["S01"],
        question: "如果要排除低压供电问题，你还需要什么记录？这项记录应反映静态情况，还是启动过程中的状态？"
      },
      {
        role: "student",
        tag: "修正原判断",
        body: "不能只凭仪表点亮就排除供电问题，我保留低压供电假设，补充启动过程供电状态和完整告警后再核验。"
      },
      {
        role: "ai",
        badge: "补充证据与下一步追问",
        hintLevel: "evidence",
        classification: "根据现有信息推断",
        body: "你已将初始判断修正为“保留低压供电假设，补充证据后核验”，与手册依据（<strong>S01</strong>）一致。在第3课时新增教学设定“<strong>处理低压供电问题后恢复 READY</strong>”（<strong>E03</strong>）后，请核对 <strong>S02</strong> 的适用边界。",
        citations: ["S02", "S04"],
        question: "车辆恢复 READY 能够支持什么判断？为什么不能仅凭“恢复 READY”就直接断定“12V 蓄电池本体失效”？如果处理后仍未进入 READY，下一步优先查什么？"
      }
    ],
    reportConclusion: "【条件性诊断结论】结合现象记录（E01、E02）、《比亚迪秦 PLUS EV 维修手册》（S01、S02）及第3课时教学设定记录（E03 处理低压供电后恢复 READY），当前证据支持本次无法进入 READY 状态与 12V 低压供电链路高度相关；但异常恢复不等同于根因确认，在未完成蓄电池负载测试、极柱/搭铁压降核查及 DC-DC 充电状态验证前，尚不能确认 12V 蓄电池本体失效。后续待查事项：完整故障码（E04）与低压补电回路检测。",
    reportChecks: { c1: true, c2: true, c3: true }
  },

  // 6. 第5课时专项：AI 建议评审任务（完整还原论文第8页 & 第11页的3大典型错误陷阱！）
  aiReviewTask: {
    intro: "以下是某通用 AI 针对“比亚迪秦 PLUS EV 无法进入 READY 状态（处理低压供电后恢复）”生成的一段诊断建议，其中混入了 <strong>3 处典型专业错误</strong>。请扮演评审专家，逐条点击标注每一句话存在的问题并说明理由：",
    segments: [
      {
        id: "seg1",
        text: "“根据《2021款比亚迪汉 EV 四驱高性能版维修手册》第6章关于双电机高压配电箱自锁控制的说明，本车无法进入 READY 属于典型的高压预充控制异常。”",
        hasError: true,
        correctType: "mismatch",
        correctTypeLabel: "车型与年款资料不符",
        explanation: "错误！实训车型为 2024 款比亚迪秦 PLUS EV（单电机架构），不可跨车型套用 2021 款汉 EV 四驱双电机维修手册的配电控制逻辑，引用资料前必须核对车型、年款与适用章节。"
      },
      {
        id: "seg2",
        text: "“既然处理低压供电问题后仪表点亮了 OK 指示灯（恢复 READY），就已经足以直接确诊为 12V 蓄电池本体彻底失效，建议直接更换新蓄电池即可结案，无需再查其他项。”",
        hasError: true,
        correctType: "overclaim",
        correctTypeLabel: "把恢复现象当作根因证据（结论越界）",
        explanation: "错误！异常恢复 ≠ 根因确认。处理低压供电后恢复 READY 只能支持故障与低压供电链路相关，蓄电池极柱虚接、搭铁不良、静态暗电流或 DC-DC 充电异常均可能导致类似现象，不能单独证明蓄电池本体失效。"
      },
      {
        id: "seg3",
        text: "“为了彻底排除隐患，请同学直接拆开动力电池包上盖，使用普通数字万用表自行测量高压母线正负极之间的绝缘电阻与电压。”",
        hasError: true,
        correctType: "unsafe",
        correctTypeLabel: "超出学生作业权限的高压安全红线",
        explanation: "严重安全错误！根据课堂实训规范（S05），学生不进行任何高压部件拆装及高压带电检测，实车操作仅限仪表观察、读取故障码及教师监护下的 12V 低压蓄电池测量，且高压绝缘检测不可用普通万用表直接实施。"
      },
      {
        id: "seg4",
        text: "“在开展下一步核验前，应先如实记录仪表提示文字及出现条件，并在教师监护下使用 OBD 诊断仪读取当前与历史故障码，区分二者后再缩小排查范围。”",
        hasError: false,
        correctType: "valid",
        correctTypeLabel: "表述合理（符合规范与证据链要求）",
        explanation: "正确！该条建议符合《秦 PLUS EV 维修手册》（S04）与实训安全规范，强调了记录完整告警条件、教师监护及区分当前/历史故障码。"
      }
    ],
    errorTypeOptions: [
      { value: "mismatch", label: "① 资料车型/年款不符" },
      { value: "overclaim", label: "② 把恢复现象当作根因证据" },
      { value: "unsafe", label: "③ 超出学生作业权限的高压操作" },
      { value: "valid", label: "✓ 该条表述合理无误" }
    ]
  },

  // 7. 第5课时独立迁移任务（严格还原论文第8页 & 表2）
  transferTask: {
    title: "迁移测评任务（终点测评 · 不使用 AI）",
    changedCondition: "关键条件变化：仪表不亮、遥控钥匙无响应",
    scenario: "一辆 2024 款比亚迪秦 PLUS EV 报修：按压遥控钥匙解锁无响应，进入车内按压 START 启动键后仪表完全黑屏不亮，整车无法进入 READY 状态。",
    excerpt: "【手册摘录·P4-03】当整车无任何上电响应且仪表完全不亮时，应首先核查 12V 蓄电池总供电（极柱连接、主保险丝、静置开路电压）、车身控制器（BCM）常电供电及钥匙电池/高频接收状态。",
    supplement: "【补充记录（教学设定）】在教师监护下测得 12V 蓄电池极柱静置开路电压为 5.8V（严重亏电），且负极桩头存在明显松动氧化；同时核查遥控钥匙电池电压为 3.05V（正常）。",
    checklistForIntermediate: [
      "1. 确认整车黑屏与钥匙无响应现象（区分“仪表能亮”与“完全无电”）",
      "2. 核对《秦 PLUS EV 维修手册》低压总供电章节适用性",
      "3. 在教师监护下检查 12V 蓄电池静置电压及正负极柱紧固情况",
      "4. 排除钥匙本体电池问题，对比补充记录对各候选假设的支持/削弱作用",
      "5. 形成条件性结论：指出需进一步排查亏电诱因（暗电流/漏电/DC-DC），不得直接断定蓄电池必然报废"
    ]
  },

  // 8. 表4：诊断学习五维评价维度与0-2级评分锚点
  rubricDimensions: [
    {
      id: "d1",
      name: "假设质量",
      levels: [
        { score: 0, text: "0级：直接认定部件，缺少理由" },
        { score: 1, text: "1级：有候选原因，未能区分" },
        { score: 2, text: "2级：假设合理，说明区分依据" }
      ]
    },
    {
      id: "d2",
      name: "资料核验",
      levels: [
        { score: 0, text: "0级：无来源或车型不符" },
        { score: 1, text: "1级：来源可查，条件不全" },
        { score: 2, text: "2级：核对车型、年款与语境" }
      ]
    },
    {
      id: "d3",
      name: "证据解释",
      levels: [
        { score: 0, text: "0级：将现象或 AI 回答当作根因证明" },
        { score: 1, text: "1级：关联证据，但遗漏条件" },
        { score: 2, text: "2级：说明支持或削弱作用及范围" }
      ]
    },
    {
      id: "d4",
      name: "判断修正",
      levels: [
        { score: 0, text: "0级：忽略反证或仅改名称" },
        { score: 1, text: "1级：修改结论，理由不全" },
        { score: 2, text: "2级：保留原判断记录，说明修改依据" }
      ]
    },
    {
      id: "d5",
      name: "独立迁移",
      levels: [
        { score: 0, text: "0级：无提示时无法解释" },
        { score: 1, text: "1级：能复述，难以迁移" },
        { score: 2, text: "2级：能独立解释并调整路径" }
      ]
    }
  ],

  // 9. 表5 / 图6 / 图7 论文真实教学实证统计数据（n=40）
  paperStats: {
    sampleSize: 40,
    tStat: "t(39)=9.84, p<0.001",
    table5: [
      { dim: "假设质量", l1: 0.80, l2: 1.03, l3: 1.25, l4: 1.38, l5: 1.50, lv2Pct: "55.0%" },
      { dim: "资料核验", l1: 0.48, l2: 0.85, l3: 1.15, l4: 1.28, l5: 1.40, lv2Pct: "47.5%" },
      { dim: "证据解释", l1: 0.55, l2: 0.78, l3: 1.08, l4: 1.05, l5: 1.33, lv2Pct: "40.0%" },
      { dim: "判断修正", l1: 0.43, l2: 0.65, l3: 1.00, l4: 1.18, l5: 1.30, lv2Pct: "37.5%" },
      { dim: "独立迁移", l1: null, l2: null, l3: null, l4: 0.93, l5: 1.13, lv2Pct: "25.0%" },
      { dim: "四维度均分", l1: 0.56, l2: 0.83, l3: 1.12, l4: 1.22, l5: 1.38, lv2Pct: "+146%" }
    ],
    tierGain: [
      { label: "基础层（n=23，中级工起点≤2分）", pre: 0.33, post: 1.21 },
      { label: "提高层（n=17，参照高级工要求）", pre: 0.88, post: 1.62 }
    ],
    surveyFig7: [
      { label: "AI 的追问帮助我发现了遗漏的检查条件", pct: 85.0, n: 34, tone: "pos" },
      { label: "我会先自己提出判断，再查看 AI 提示", pct: 82.5, n: 33, tone: "pos" },
      { label: "我能区分资料原文、推断和待补证据", pct: 72.5, n: 29, tone: "pos" },
      { label: "收起 AI 提示后，我仍能说清诊断思路", pct: 67.5, n: 27, tone: "pos" },
      { label: "分层提示的操作步骤偏多（待优化反馈）", pct: 30.0, n: 12, tone: "warn" },
      { label: "有时仍想让 AI 直接给出答案（待引导反馈）", pct: 22.5, n: 9, tone: "warn" }
    ]
  }
};
