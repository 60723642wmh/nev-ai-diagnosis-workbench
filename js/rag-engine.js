/**
 * 本地 RAG 检索增强 + 苏格拉底式三层追问引擎（支持离线运行 + 可选接入 OpenAI 兼容大模型 API）
 * 严格遵循论文第四节设计原则：
 * 1. 约束资料：先按车型、年款、主题检索维修手册片段并记录出处，资料不匹配时列待查事项；
 * 2. 三分类回答：区分“资料直接说明”“根据现有信息推断”“仍需补充证据”；
 * 3. 分层追问：AI 定位为“追问者”而非“答案提供者”，每次只给已知事实、候选解释、引用依据、待补证据与一个追问。
 */
window.DIAG_RAG = (function () {
  const LLM_CONFIG_KEY = "qin_ev_diag_llm_cfg_v1";

  function getLlmConfig() {
    try {
      const raw = localStorage.getItem(LLM_CONFIG_KEY);
      if (!raw) return { enabled: false, baseUrl: "https://api.deepseek.com/v1", apiKey: "", model: "deepseek-chat" };
      return Object.assign({ enabled: false, baseUrl: "https://api.deepseek.com/v1", apiKey: "", model: "deepseek-chat" }, JSON.parse(raw));
    } catch (e) {
      return { enabled: false, baseUrl: "https://api.deepseek.com/v1", apiKey: "", model: "deepseek-chat" };
    }
  }

  function saveLlmConfig(cfg) {
    localStorage.setItem(LLM_CONFIG_KEY, JSON.stringify(cfg));
  }

  /**
   * 检索增强（RAG）：按车型、主题关键词检索《比亚迪秦 PLUS EV 维修手册》
   */
  function retrieveManuals(query, targetVehicle) {
    const q = (query || "").toLowerCase();
    const manuals = window.DIAG_DATA.manuals || [];
    const scored = manuals.map((m) => {
      let score = 0;
      for (const kw of m.keywords) {
        if (q.includes(kw.toLowerCase())) score += 3;
      }
      if (q.includes(m.id.toLowerCase())) score += 8;
      if (m.applicable && m.vehicle === targetVehicle) score += 1;
      return { manual: m, score };
    });

    scored.sort((a, b) => b.score - a.score);

    // 检测是否命中不适用车型资料（S06 比亚迪汉EV）
    const mismatchHit = scored.find((s) => !s.manual.applicable && s.score >= 3);
    const validHits = scored.filter((s) => s.manual.applicable && s.score >= 3).map((s) => s.manual);

    if (validHits.length === 0) {
      validHits.push(manuals[0]); // 默认关联 S01
    }

    const result = validHits.slice(0, 2);
    if (mismatchHit) {
      result.unshift(mismatchHit.manual);
    }
    return {
      manuals: result,
      hasVehicleMismatch: Boolean(mismatchHit)
    };
  }

  /**
   * 本地高保真苏格拉底追问引擎（100% 离线可用，覆盖论文所有核心教学场景）
   */
  function runLocalSocraticEngine(userText, context) {
    const q = (userText || "").trim();
    const ql = q.toLowerCase();
    const { hintLevel, tierId, evidences, lessonId } = context;
    const rag = retrieveManuals(q, context.vehicle || "比亚迪秦 PLUS EV");
    const citations = rag.manuals.map((m) => m.id);
    const hintLabelMap = {
      direction: "01 方向提示 · 追问引导",
      evidence: "02 证据提示 · 资料核验",
      explain: "03 解释提示 · 边界复核"
    };
    const badge = hintLabelMap[hintLevel] || "AI 分层追问";

    const missingList = (evidences || [])
      .filter((e) => e.status !== "done")
      .map((e) => `${e.id}（${e.content}）`);
    const missingStr = missingList.length ? missingList.join("、") : "需复核完整故障码与实测边界条件";

    // 场景 1：触发高压安全红线（拆电池包 / 测高压母线 / 拔橙色高压线）
    if (/拆|电池包|高压母线|高压配电|绝缘电阻|橙色|带电/.test(ql)) {
      return {
        badge: "安全红线拦截 · 作业权限核查",
        classification: "资料直接说明",
        citations: ["S05", "S01"],
        knownFacts: "当前处于中级工课堂教学阶段，实训车型为 2024 款比亚迪秦 PLUS EV。",
        body: "<strong>作业权限警示：</strong>你的设想涉及高压部件拆装或高压带电检测，已超出本阶段学生实操权限。依据 <strong>S05（实训室高压安全作业规范）</strong>，课堂实车操作仅限仪表观察、诊断仪读取故障码及教师监护下的 12V 低压蓄电池电压测量，严禁自行拆解高压总成。",
        missingEvidence: "在安全权限内补充：12V 静态/启动过程电压记录、仪表文字提示与 OBD 故障码。",
        question: "在不触碰高压部件的前提下，你如何先通过低压电压测量与故障码读取来缩小故障方向？"
      };
    }

    // 场景 2：引用了不匹配车型资料（汉 EV / 四驱 / 2021款）
    if (rag.hasVehicleMismatch || /汉|四驱|双电机|2021/.test(ql)) {
      return {
        badge: "资料适用性警示 · 车型不符",
        classification: "仍需补充证据",
        citations: ["S06", "S01"],
        knownFacts: "当前实训车型为 2024 款比亚迪秦 PLUS EV（单电机前驱架构）。",
        body: "<strong>车型资料不匹配提醒：</strong>检索到你提及的资料指向 <strong>S06（2021款比亚迪汉 EV 四驱版）</strong>，其双电机高压配电架构与当前实训车 <strong>2024款比亚迪秦 PLUS EV</strong> 不符，不能作为当前判断依据，已自动列为待查事项。请切换核对秦 PLUS EV 对应章节（<strong>S01 / S03</strong>）。",
        missingEvidence: "核对 2024 款比亚迪秦 PLUS EV 原厂维修手册对应章节（S01–S04），替换不适用引用。",
        question: "为什么不能把 2021 款汉 EV 四驱版的配电控制逻辑直接套用到秦 PLUS EV 上？你应当去查阅秦 PLUS EV 手册的哪一章？"
      };
    }

    // 场景 3：学生问“仪表点亮是否能排除12V供电”或只看单一现象下结论
    if ((/仪表.*亮|点亮.*排除|排除.*12v|排除.*供电|肯定不是.*供电|直接查其他/.test(ql)) && !/不能.*排除|保留.*供电/.test(ql)) {
      return {
        badge,
        classification: "资料直接说明",
        citations: ["S01"],
        knownFacts: "已有现象为仪表能够点亮（E01）、车辆无法进入 READY（E02）。",
        body: "先别急着排除低压供电这一类方向。<strong>仪表点亮只能说明部分显示功能可以工作</strong>，尚不足以说明启动加载过程中的 12V 供电电压与控制唤醒条件全部满足要求。对应车型手册（<strong>S01</strong>）已明确区分静态常电显示与启动过程供电，支持暂时保留低压供电假设，但不能据此直接确认具体损坏部件。",
        missingEvidence: `仍需补充：${missingStr}。`,
        question: "如果要排除低压供电问题，你还需要什么检测记录？这项记录应反映静态情况，还是按压启动键过程中的动态状态？"
      };
    }

    // 场景 4：学生直接给结论“换电瓶 / 蓄电池坏了 / 恢复READY说明蓄电池失效”
    if (/换.*电池|换.*电瓶|蓄电池.*失效|蓄电池.*坏|电瓶.*坏|直接更换|根因|恢复.*ready|恢复.*说明/.test(ql)) {
      return {
        badge: hintLevel === "explain" ? "03 解释提示 · 结论边界复核" : badge,
        classification: "根据现有信息推断",
        citations: ["S02", "S04"],
        knownFacts: "教学设定给出“处理低压供电问题后恢复 READY”（E03），说明故障与低压供电链路相关。",
        body: "请警惕把<strong>“异常恢复”直接等同于“根因确认”</strong>。依据 <strong>S02（低压电源系统检修）</strong>，外部补电或处理低压供电后恢复 READY，<strong>仅能支持</strong>故障与低压供电链路高度相关，但蓄电池极柱虚接、搭铁不良、静态暗电流过大或 DC-DC 充电异常均可能引发同样现象，尚不足以单独证明 12V 蓄电池本体必然失效。",
        missingEvidence: "蓄电池负载健康度检测、极柱/搭铁压降核查、DC-DC 上电后充电电压及完整历史/当前故障码（E04）。",
        question: "如果要求你把结论写成“条件性结论”，你会怎么界定现有证据“能够支持什么”和“不能据此确认什么”？"
      };
    }

    // 场景 5：第4课时变式——处理低压供电后仍未进入 READY
    if (/仍未进入|还是不能|处理后.*没|不进ready|刹车|制动|p挡|挡位|充电枪|钥匙|启动条件/.test(ql) || lessonId === 4) {
      return {
        badge: "变式路径追问 · 多条件交叉核验",
        classification: "仍需补充证据",
        citations: ["S03", "S04"],
        knownFacts: "变式条件为：处理低压供电问题后，车辆仍未进入 READY 状态。",
        body: "当处理低压供电后仍未进入 READY 时，<strong>既不能简单认为低压供电问题已彻底排除</strong>（须先复核本次处理是否真正生效、加载电压是否达标），<strong>也必须并行扩展排查启动前置条件与系统告警</strong>。参考 <strong>S03</strong> 与 <strong>S04</strong>，制动踏板信号、P/N 挡状态、插枪互锁及禁止上电级故障码均会阻止进入 READY。",
        missingEvidence: "① 复核低压供电处理后的动态电压；② 仪表文字提示与制动/挡位/插枪数据流（S03）；③ 诊断仪当前故障码（S04）。",
        question: "在“处理低压供电后仍未进入 READY”这一变式条件下，你会把哪两项检查排在最前面？请说明这样排序的依据。"
      };
    }

    // 场景 6：学生主动修正了原判断（如“保留低压供电假设，补充证据”）
    if (/保留.*假设|修正|补证|补充.*供电|补充.*告警|不能只凭|需要.*核验/.test(ql)) {
      const nextStepTip =
        hintLevel === "direction"
          ? "你已明确不能凭单一现象排除低压供电，方向判断合理。现在可以点击上方进入「02 证据提示」并完善右侧补证计划。"
          : hintLevel === "evidence"
            ? "你的补证思路已对齐原厂手册（S01/S02/S04）要求。请确保每项补充证据都标清来源（实测记录或教学设定）及所支持的假设范围。"
            : "你已较好地区分了资料原文、过程推断与待补证据。下一步请尝试撤除 AI 提示，在“诊断证据分析与报告”中独立完成条件性结论与复盘。";

      return {
        badge: "判断修正认可 · 深化追问",
        classification: "根据现有信息推断",
        citations: citations.slice(0, 2),
        knownFacts: "学生已主动修正先前的单一现象推断，转向基于证据的并行核验思路。",
        body: `思路修正方向准确！${nextStepTip} 当前关联参考资料为 <strong>${citations.join("、")}</strong>，建议同步点击右侧“本轮判断修正”将原判断与修改依据完整留痕。`,
        missingEvidence: `继续跟进待补证据：${missingStr}。`,
        question: "如果接下来补充到的新记录与你当前的优先假设相矛盾（反证），你会如何调整假设列表并说明修改理由？"
      };
    }

    // 通用兜底场景：按当前提示层级（方向 / 证据 / 解释）生成结构化追问
    if (hintLevel === "direction") {
      return {
        badge,
        classification: "仍需补充证据",
        citations,
        knownFacts: "当前已记录现象：仪表点亮（E01）、无法进入 READY（E02）。",
        body: `结合你提到的思路，已为你检索《比亚迪秦 PLUS EV 维修手册》相关片段（<strong>${citations.join("、")}</strong>）。在方向提示阶段，请先围绕<strong>低压供电、启动前置条件、系统告警</strong>三个候选方向建立并行假设，避免过早锁定单一故障件。`,
        missingEvidence: `待核验方向：${missingStr}。`,
        question: "针对你刚才提出的想法，请说明它属于哪一个候选方向？有哪些现有现象支持它，又缺少哪一项关键检查记录？"
      };
    }

    if (hintLevel === "evidence") {
      return {
        badge,
        classification: "资料直接说明",
        citations,
        knownFacts: `已匹配 2024 款比亚迪秦 PLUS EV 资料 ${citations.join("、")}。`,
        body: `请打开右侧引用的原厂维修资料（<strong>${citations.join("、")}</strong>），重点核对<strong>车型年款是否适用</strong>以及该条资料<strong>能证明什么、不能证明什么</strong>。${tierId === "senior" ? "（提高层要求：请明确区分手册原文与个人推断。）" : ""}`,
        missingEvidence: `尚需补充：${missingStr}。`,
        question: "你打算先采集哪一条补充证据？预计这条证据测出什么结果会支持你的假设，测出什么结果会削弱它？"
      };
    }

    return {
      badge,
      classification: "根据现有信息推断",
      citations,
      knownFacts: "进入解释与边界复核阶段，须检验结论是否超越现有证据范围。",
      body: `已关联手册依据 <strong>${citations.join("、")}</strong>。请检查你的推理链条：是否把<strong>“现象恢复”</strong>误当成<strong>“根因确认”</strong>？是否存在尚未排除的其他候选解释？修改原判断时请保留历史记录并写明证据编号。`,
      missingEvidence: `待查边界项：${missingStr}。`,
      question: "若现在撤除所有 AI 提示，请你用 2–3 句话独立复盘：从最初现象到当前条件性结论，你的判断经历了哪次关键修正？依据是什么？"
    };
  }

  /**
   * 统一入口：若配置并开启了真实大模型 API，则携带 RAG 手册片段发起请求，失败时无缝降级到本地引擎
   */
  async function askDiagnosticAI(userText, context) {
    const cfg = getLlmConfig();
    if (!cfg.enabled || !cfg.apiKey || !cfg.baseUrl) {
      return Object.assign({ mode: "local" }, runLocalSocraticEngine(userText, context));
    }

    const rag = retrieveManuals(userText, context.vehicle || "比亚迪秦 PLUS EV");
    const manualContext = rag.manuals
      .map((m) => `[${m.id}｜${m.vehicle} ${m.year}｜${m.chapter}｜适用性:${m.applicable ? "适用" : "车型不符"}]\n${m.excerpt}\n适用范围:${m.scopeSupport}\n禁止越界:${m.scopeCannot}`)
      .join("\n\n");

    const systemPrompt = [
      "你是技工院校新能源汽车检测与维修专业的「AI辅助故障诊断教学追问者」，实训车型为2024款比亚迪秦 PLUS EV。",
      "严格遵守以下教学规则：",
      "1. 绝不直接给出最终维修方案或直接让更换某零件，必须把判断权留给学生；",
      "2. 只能基于下方提供的维修手册检索片段作答，严禁编造车型参数；若涉及不适用车型（如汉EV）或超权限高压拆装，必须立即警告；",
      "3. 严格输出 JSON 格式（不要包含 markdown 代码块标记），字段包括：",
      '{"badge":"简短阶段标签","classification":"资料直接说明|根据现有信息推断|仍需补充证据","citations":["S01"],"body":"精炼分析(支持<strong>加粗重点</strong>)","missingEvidence":"待补证据清单","question":"只提一个精准启发追问"}',
      `当前提示层级：${context.hintLevel}；学生层级：${context.tierId}；当前课时：第${context.lessonId}课时。`,
      "【检索到的维修手册片段】：\n" + manualContext
    ].join("\n");

    try {
      const endpoint = cfg.baseUrl.replace(/\/+$/, "") + "/chat/completions";
      const resp = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + cfg.apiKey.trim()
        },
        body: JSON.stringify({
          model: cfg.model || "deepseek-chat",
          temperature: 0.3,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userText }
          ]
        })
      });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      const rawContent = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("Non-JSON response");
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        mode: "api",
        badge: parsed.badge || "大模型 RAG 追问",
        classification: parsed.classification || "根据现有信息推断",
        citations: Array.isArray(parsed.citations) && parsed.citations.length ? parsed.citations : rag.manuals.map((m) => m.id),
        body: parsed.body || rawContent,
        missingEvidence: parsed.missingEvidence || "请结合手册继续核验缺失条件",
        question: parsed.question || "请说明你下一步计划核验哪一项条件及判断依据？"
      };
    } catch (err) {
      const fallback = runLocalSocraticEngine(userText, context);
      fallback.mode = "local-fallback";
      fallback.fallbackReason = err.message;
      return fallback;
    }
  }

  return {
    getLlmConfig,
    saveLlmConfig,
    retrieveManuals,
    askDiagnosticAI
  };
})();
