/**
 * 新能源汽车 AI 辅助故障诊断学习工作台 - 主交互应用控制器
 * 完整贯通：诊断工作台（图2） ↔ AI辅助分析（图3） ↔ 诊断证据分析与报告（图5） ↔ 迁移测评/AI评审/五维评价看板（图4/表1-5/图6-7）
 */
window.app = (function () {
  const STATE_KEY = "qin_ev_diag_workbench_state_v1";
  const DATA = window.DIAG_DATA;
  const RAG = window.DIAG_RAG;

  let state = null;
  let activeModule = "m1";
  let activeRmapTab = "path";
  let activeMatrixTab = "compare";
  let activeM4Tab = "review";
  let activeManualId = "S01";

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function createFreshState() {
    const base = deepClone(DATA.initialWorkbench);
    base.lessonId = 2; // 默认第2课时（可直接体验分层提示 + 工作台完整交互）
    base.tierId = "intermediate";
    base.aiReviewAnswers = {};
    base.aiReviewGraded = false;
    base.transferAnswer = "";
    base.rubricScores = { d1: null, d2: null, d3: null, d4: null, d5: null };
    return base;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) {
        state = createFreshState();
        return;
      }
      state = Object.assign(createFreshState(), JSON.parse(raw));
    } catch (e) {
      state = createFreshState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function saveStateWithToast() {
    saveState();
    showToast("当前诊断任务记录与分析草稿已保存（任务号：" + state.taskId + "）");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
  }

  /* ================= NAVIGATION & CONTEXT ================= */
  function switchModule(modId) {
    activeModule = modId;
    document.querySelectorAll(".nav-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.module === modId);
    });
    document.querySelectorAll(".module-view").forEach((v) => {
      v.classList.toggle("active", v.id === "view-" + modId);
    });
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function initContextSelectors() {
    const lSel = document.getElementById("lessonSelect");
    lSel.innerHTML = DATA.lessons
      .map((l) => `<option value="${l.id}">${esc(l.name)}</option>`)
      .join("");
    lSel.value = String(state.lessonId);
    lSel.addEventListener("change", () => {
      state.lessonId = parseInt(lSel.value, 10);
      syncHintAvailabilityForContext();
      saveState();
      renderAll();
      const lObj = getCurrentLesson();
      showToast(`已切换至：${lObj.name}`);
    });

    const tSel = document.getElementById("tierSelect");
    tSel.innerHTML = Object.values(DATA.tiers)
      .map((t) => `<option value="${t.id}">${esc(t.name)}</option>`)
      .join("");
    tSel.value = state.tierId;
    tSel.addEventListener("change", () => {
      state.tierId = tSel.value;
      syncHintAvailabilityForContext();
      saveState();
      renderAll();
      const tObj = getCurrentTier();
      showToast(`已切换学生层级：${tObj.name}`);
    });
  }

  function getCurrentLesson() {
    return DATA.lessons.find((l) => l.id === state.lessonId) || DATA.lessons[1];
  }

  function getCurrentTier() {
    return DATA.tiers[state.tierId] || DATA.tiers.intermediate;
  }

  function getAllowedHintLevels() {
    const lesson = getCurrentLesson();
    const tier = getCurrentTier();
    if (!lesson.aiEnabled) return [];
    return lesson.allowedHints.filter((h) => {
      if (!tier.allowedHints.includes(h)) return false;
      // 提高层（高级工）未提交补证计划前锁定证据提示
      if (tier.requirePlanBeforeEvidence && h === "evidence" && !state.planSubmitted) {
        return false;
      }
      return true;
    });
  }

  function syncHintAvailabilityForContext() {
    const allowed = getAllowedHintLevels();
    if (allowed.length && !allowed.includes(state.activeHintLevel)) {
      state.activeHintLevel = allowed[0];
    }
  }

  function renderContextBar() {
    document.getElementById("ctxTaskId").textContent = state.taskId;
    document.getElementById("m2TaskId").textContent = state.taskId;
    document.getElementById("m3TaskId").textContent = state.taskId;
    document.getElementById("lessonSelect").value = String(state.lessonId);
    document.getElementById("tierSelect").value = state.tierId;

    const lesson = getCurrentLesson();
    const banner = document.getElementById("ctxRuleBanner");
    banner.textContent = lesson.aiRuleText;
    banner.classList.toggle("locked", !lesson.aiEnabled);
    document.getElementById("m1LessonHint").textContent = `${lesson.stage} · 评价重点：${lesson.focus}`;
  }

  /* ================= MODULE 1: DIAGNOSTIC WORKBENCH (FIG 2) ================= */
  function renderModule1() {
    const doneConds = state.conditions.filter((c) => c.status === "done").length;
    const doneEvs = state.evidences.filter((e) => e.status === "done").length;
    const hasRevision = state.revisions.length > 1;
    const allChecked = state.reportChecks.c1 && state.reportChecks.c2 && state.reportChecks.c3;

    // 4-step progress stepper (exact Fig 2)
    const steps = [
      { num: "01", name: "现象记录", state: "已记录", cls: "done" },
      { num: "02", name: "条件核验", state: doneConds >= 2 ? "已核验" : "进行中", cls: doneConds >= 3 ? "done" : "active" },
      { num: "03", name: "证据分析", state: doneEvs >= 3 ? "进行中" : "待开展", cls: hasRevision ? "done" : (doneEvs >= 3 ? "active" : "") },
      { num: "04", name: "结论复核", state: allChecked ? "已完成" : "待开展", cls: allChecked ? "done" : (hasRevision ? "active" : "") }
    ];

    document.getElementById("m1Stepper").innerHTML = steps
      .map((s) => `
        <div class="step-item ${s.cls}">
          <span class="step-circle">${s.cls === "done" ? "✓" : s.num}</span>
          <div class="step-info">
            <span class="step-name">${s.name}</span>
            <span class="step-state">${s.state}</span>
          </div>
        </div>`)
      .join("");

    // Task status pill
    const statusEl = document.getElementById("m1TaskStatus");
    if (allChecked) {
      statusEl.className = "badge badge-done";
      statusEl.textContent = "结论已复核";
    } else if (hasRevision) {
      statusEl.className = "badge badge-blue";
      statusEl.textContent = "证据分析与修正中";
    } else {
      statusEl.className = "badge badge-pending";
      statusEl.textContent = "条件核验中";
    }

    // Condition list
    document.getElementById("m1ConditionList").innerHTML = state.conditions
      .map((c) => {
        const badgeCls = c.status === "done" ? "badge-done" : (c.status === "pending" ? "badge-pending" : "badge-todo");
        return `
          <div class="cond-item" onclick="app.cycleCondition('${c.id}')" title="${esc(c.detail)}（点击切换核验状态）">
            <div class="cond-left">
              <span class="cond-dot ${c.status}">${c.status === "done" ? "✓" : "!"}</span>
              <span>${esc(c.name)}</span>
            </div>
            <span class="badge ${badgeCls}">${esc(c.label)}</span>
          </div>`;
      })
      .join("");

    // Hypotheses list
    document.getElementById("m1HypList").innerHTML = state.hypotheses
      .map((h) => `
        <div class="hyp-item ${h.status === "primary" ? "primary" : ""}">
          <div class="hyp-top">
            <div><span class="hyp-id">${esc(h.id)}</span><span class="hyp-title">${esc(h.title)}</span></div>
            <span class="badge ${h.status === "primary" ? "badge-done" : "badge-todo"}">${h.status === "primary" ? "优先核验" : "并行保留"}</span>
          </div>
          <div class="hyp-meta">${esc(h.statusLabel)}</div>
          <div class="hyp-reason">${esc(h.reason)}</div>
          <div class="hyp-ops">
            ${h.status !== "primary" ? `<button class="btn btn-sm" type="button" onclick="app.setPrimaryHyp('${h.id}')">设为当前优先</button>` : ""}
            <button class="btn btn-sm" type="button" onclick="app.openRevisionModal('${esc(h.id)} ${esc(h.title)}')">修正并留痕</button>
          </div>
        </div>`)
      .join("");

    // Reasoning Map (3 subtabs)
    renderReasoningMap();

    // Evidence Table
    document.getElementById("m1EvidenceTbody").innerHTML = state.evidences
      .map((e) => {
        const stCls = e.status === "done" ? "badge-done" : "badge-pending";
        const srcBadge = e.isTeachingSetting
          ? `<span class="badge badge-setting">教学设定</span>`
          : `<span class="badge badge-todo">${esc(e.sourceType)}</span>`;
        const refBtn = e.manualRef
          ? `<button class="cite-chip" type="button" onclick="app.jumpToManual('${esc(e.manualRef)}')">${esc(e.manualRef)}</button>`
          : `<span style="color:#94A3B8;font-size:12px;">—</span>`;
        return `
          <tr>
            <td class="mono-id">${esc(e.id)}</td>
            <td style="font-weight:500;">${esc(e.content)}</td>
            <td>${srcBadge}</td>
            <td>${refBtn}</td>
            <td><span class="badge ${stCls}">${esc(e.statusLabel)}</span></td>
            <td>
              <button class="btn btn-sm" type="button" onclick="app.openEvidenceModal('${e.id}')">${e.status === "done" ? "编辑" : "补充记录"}</button>
            </td>
          </tr>`;
      })
      .join("");

    // Bottom dark summary strip
    const primaryHyp = state.hypotheses.find((h) => h.status === "primary") || state.hypotheses[0];
    const nextTodo = state.evidences.filter((e) => e.status !== "done").map((e) => e.content).slice(0, 2).join("、") || "在报告页完成条件性结论复核";
    document.getElementById("m1BottomSummary").innerHTML =
      `当前排查：<strong>${esc(primaryHyp ? primaryHyp.title : "低压供电相关假设")}</strong> &nbsp;/&nbsp; 下一步：<strong>补充 ${esc(nextTodo)}</strong>`;
  }

  function renderReasoningMap() {
    const container = document.getElementById("rmapContainer");
    document.querySelectorAll("[data-rmap-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.rmapTab === activeRmapTab);
    });

    if (activeRmapTab === "path") {
      const b = state.activeBranch;
      container.innerHTML = `
        <div class="rmap-canvas">
          <div class="rmap-root">READY状态异常（仪表点亮 · OK灯未亮）</div>
          <svg class="rmap-connector-svg" viewBox="0 0 600 36" preserveAspectRatio="none">
            <path d="M300 0 L300 18 M100 18 L500 18 M100 18 L100 36 M300 18 L300 36 M500 18 L500 36" fill="none" stroke="#94A3B8" stroke-width="1.6" stroke-dasharray="4 3"/>
            <path d="M300 0 L300 18 L${b === "low_voltage" ? 100 : b === "start_cond" ? 300 : 500} 18 L${b === "low_voltage" ? 100 : b === "start_cond" ? 300 : 500} 36" fill="none" stroke="#10B981" stroke-width="2.4"/>
          </svg>
          <div class="rmap-branches">
            <div class="rmap-node ${b === "low_voltage" ? "active" : ""}" onclick="app.selectBranch('low_voltage')">
              <div class="rmap-node-title">低压供电</div>
              <div class="rmap-node-desc">启动过程 12V 供电状态<br/>极柱连接与动态压降</div>
            </div>
            <div class="rmap-node ${b === "start_cond" ? "active" : ""}" onclick="app.selectBranch('start_cond')">
              <div class="rmap-node-title">启动条件</div>
              <div class="rmap-node-desc">制动踏板 / P挡 / 钥匙认证<br/>车型插枪安全互锁条件</div>
            </div>
            <div class="rmap-node ${b === "alarm" ? "active" : ""}" onclick="app.selectBranch('alarm')">
              <div class="rmap-node-title">系统告警</div>
              <div class="rmap-node-desc">仪表文字提示与告警灯<br/>当前 / 历史故障码出现条件</div>
            </div>
          </div>
          <svg class="rmap-connector-svg" viewBox="0 0 600 32" preserveAspectRatio="none">
            <path d="M100 0 L100 16 L500 16 L500 0 M300 0 L300 32" fill="none" stroke="#10B981" stroke-width="1.8" stroke-dasharray="4 3"/>
          </svg>
          <div class="rmap-converge">
            <strong>补充证据并交叉核验</strong>
            <span>再决定缩小排查范围或撤回候选假设（异常恢复 ≠ 根因确认）</span>
          </div>
          <div class="rmap-legend">
            <div class="legend-items">
              <span><i class="legend-swatch" style="background:#10B981;"></i>当前排查方向（点击节点可切换）</span>
              <span><i class="legend-swatch" style="background:#FFFFFF;border:1.5px dashed #94A3B8;"></i>并行候选方向</span>
            </div>
            <span>实训车型：2024款 比亚迪秦 PLUS EV</span>
          </div>
        </div>`;
    } else if (activeRmapTab === "chain") {
      // 完整复现图4：READY状态异常的诊断证据链（双分支对比）
      container.innerHTML = `
        <div class="rmap-canvas" style="padding:16px;">
          <div class="rmap-root" style="font-size:13px;padding:8px 28px;">教学设定对比：处理低压供电问题后的双分支证据链（图4）</div>
          <div class="chain-dual">
            <div class="chain-branch recovered">
              <h4 style="color:var(--teal);">分支 A：恢复 READY 状态（第3课时设定）</h4>
              <p><strong>能够支持：</strong>支持故障与 12V 低压供电链路相关，方向判断获得正向证据支持。</p>
              <div class="chain-warn">注意：尚不能确认 12V 蓄电池本体失效（异常恢复 ≠ 根因确认），须继续核查极柱虚接、静态暗电流与 DC-DC 充电状态。</div>
              <div style="margin-top:8px;">
                <button class="btn btn-sm" type="button" onclick="app.injectTeachingSetting('recovered')">写入该教学设定到证据表</button>
              </div>
            </div>
            <div class="chain-branch still-fail">
              <h4 style="color:var(--amber);">分支 B：仍未进入 READY 状态（第4课时变式）</h4>
              <p><strong>应对路径：</strong>先复核本次低压供电处理是否真正生效，再并行排查启动前置条件（制动/P挡/插枪）与系统告警故障码。</p>
              <div class="chain-warn">注意：尚不能直接排除低压供电问题；若证据不足，必须返回证据核验环节补充检测记录。</div>
              <div style="margin-top:8px;">
                <button class="btn btn-sm" type="button" onclick="app.injectTeachingSetting('still_fail')">写入该变式设定到证据表</button>
              </div>
            </div>
          </div>
        </div>`;
    } else {
      container.innerHTML = `
        <div class="trace-list">
          ${state.revisions.map((r, i) => `
            <div class="trace-item ${i === state.revisions.length - 1 ? "latest" : ""}">
              <div class="trace-head">
                <span class="trace-stage">${esc(r.stage)}</span>
                <span class="badge ${i === state.revisions.length - 1 ? "badge-done" : "badge-todo"}">${esc(r.badge)}</span>
                <span style="font-size:11px;color:var(--text-muted);">${esc(r.time)} · 依据：${esc(r.evidenceRef)}</span>
              </div>
              <div class="trace-body">${esc(r.judgment)}</div>
              <div class="trace-reason">修改理由：${esc(r.reason)}</div>
            </div>`).join("")}
        </div>`;
    }
  }

  function selectBranch(branchId) {
    state.activeBranch = branchId;
    const map = { low_voltage: "H01", start_cond: "H02", alarm: "H03" };
    setPrimaryHyp(map[branchId], true);
    saveState();
    renderAll();
  }

  function setPrimaryHyp(hypId, silent) {
    state.hypotheses.forEach((h) => {
      if (h.id === hypId) {
        h.status = "primary";
        if (!h.statusLabel.includes("优先") && !h.statusLabel.includes("首选") && !h.statusLabel.includes("支持")) {
          h.statusLabel = "当前首选 · 尚待证据核验";
        }
      } else {
        h.status = "keep";
      }
    });
    if (!silent) {
      saveState();
      renderAll();
      showToast(`已将 ${hypId} 设为当前优先排查方向`);
    }
  }

  function cycleCondition(condId) {
    const c = state.conditions.find((x) => x.id === condId);
    if (!c) return;
    if (c.status === "done") {
      c.status = "pending";
      c.label = "待核验";
    } else {
      c.status = "done";
      c.label = "已核验";
    }
    saveState();
    renderAll();
    showToast(`核验项「${c.name}」状态已更新为：${c.label}`);
  }

  function injectTeachingSetting(mode) {
    const existing = state.evidences.find((e) => e.id === "E03");
    if (mode === "recovered") {
      state.lessonId = Math.max(state.lessonId, 3);
      state.evidenceChainMode = "recovered";
      const evData = {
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
      };
      if (existing) Object.assign(existing, evData);
      else state.evidences.push(evData);

      const c2 = state.conditions.find((c) => c.id === "c2");
      if (c2) { c2.status = "done"; c2.label = "已核验（教学设定）"; }
      if (!state.citedManualIds.includes("S02")) state.citedManualIds.push("S02");
      activeManualId = "S02";
      showToast("已下发第3课时教学设定：处理低压供电后恢复 READY（已单独标注教学设定）");
    } else {
      state.lessonId = 4;
      state.evidenceChainMode = "still_fail";
      const evData = {
        id: "E03",
        content: "【教学设定·第4课时变式】处理低压供电问题后，车辆仍未进入 READY 状态",
        sourceType: "教学设定",
        isTeachingSetting: true,
        manualRef: "S03",
        linkedHyp: "H01/H02/H03",
        status: "done",
        statusLabel: "变式核验中",
        canSupport: "需复核处理效果并并行排查启动前置条件与告警",
        cannotConfirm: "低压供电已完全排除或某一单一部件必然损坏"
      };
      if (existing) Object.assign(existing, evData);
      else state.evidences.push(evData);

      if (!state.citedManualIds.includes("S03")) state.citedManualIds.push("S03");
      activeManualId = "S03";
      showToast("已下发第4课时变式设定：处理后仍未进入 READY，请重新规划核验路径");
    }
    syncHintAvailabilityForContext();
    saveState();
    renderAll();
  }

  /* ================= MODULE 2: AI ASSISTED ANALYSIS (FIG 3) ================= */
  function renderModule2() {
    const lesson = getCurrentLesson();
    const tier = getCurrentTier();
    const allowedHints = getAllowedHintLevels();

    const llmCfg = RAG.getLlmConfig();
    const engBadge = document.getElementById("m2EngineBadge");
    if (llmCfg.enabled && llmCfg.apiKey) {
      engBadge.textContent = `在线大模型接口（${llmCfg.model}）`;
    } else {
      engBadge.textContent = "本地手册检索模式（离线可用）";
    }

    // Hint Pills
    const hintDefs = [
      { id: "direction", label: "01 方向提示" },
      { id: "evidence", label: "02 证据提示" },
      { id: "explain", label: "03 解释提示" }
    ];
    document.getElementById("m2HintPills").innerHTML = hintDefs
      .map((hd) => {
        const isAllowed = allowedHints.includes(hd.id);
        const isActive = isAllowed && state.activeHintLevel === hd.id;
        return `<button class="hint-pill ${isActive ? "active" : ""} ${!isAllowed ? "locked" : ""}" type="button" onclick="app.selectHintLevel('${hd.id}')">${hd.label}${!isAllowed ? "（未开放）" : ""}</button>`;
      })
      .join("");

    document.getElementById("m2TierHintRule").textContent = `${tier.shortName}：${tier.checkRule}`;

    const stageBadge = document.getElementById("m2StageBadge");
    const lockedBanner = document.getElementById("m2LockedBanner");
    const sendBtn = document.getElementById("m2SendBtn");
    const inputEl = document.getElementById("m2ChatInput");

    if (!lesson.aiEnabled) {
      stageBadge.className = "badge badge-pending";
      stageBadge.textContent = "AI 提示已收起（独立测评）";
      lockedBanner.style.display = "block";
      lockedBanner.innerHTML = `当前为 <strong>${esc(lesson.name)}</strong>，依据教学设计本阶段<strong>不使用 AI 辅助</strong>，请独立完成假设分析、迁移测评或 AI 建议评审。如需体验分层追问，请在顶部切换至第 2–4 课时。`;
      sendBtn.disabled = true;
      sendBtn.style.opacity = "0.5";
      inputEl.disabled = true;
    } else if (tier.requirePlanBeforeEvidence && !state.planSubmitted && allowedHints.length === 0) {
      stageBadge.className = "badge badge-pending";
      stageBadge.textContent = "待提交补证计划解锁";
      lockedBanner.style.display = "block";
      lockedBanner.innerHTML = `当前学生层级为 <strong>${esc(tier.name)}</strong>：须先勾选并点击右侧<strong>「提交补证计划」</strong>，才能解锁 02 证据提示与追问对话。`;
      sendBtn.disabled = true;
      sendBtn.style.opacity = "0.5";
      inputEl.disabled = true;
    } else {
      const stageMap = { direction: "方向提示阶段", evidence: "证据提示阶段", explain: "解释复核阶段" };
      stageBadge.className = "badge badge-done";
      stageBadge.textContent = stageMap[state.activeHintLevel] || "证据提示阶段";
      lockedBanner.style.display = "none";
      sendBtn.disabled = false;
      sendBtn.style.opacity = "1";
      inputEl.disabled = false;
    }

    // Chat stream
    const streamEl = document.getElementById("m2ChatStream");
    streamEl.innerHTML = state.chatMessages
      .map((msg) => {
        if (msg.role === "student") {
          return `
            <div class="msg-row student">
              <div class="msg-avatar student">学</div>
              <div class="msg-bubble">
                <div class="msg-meta">
                  <span class="msg-sender">学生</span>
                  <span class="badge badge-todo">${esc(msg.tag || "提交分析")}</span>
                </div>
                <div class="msg-body">${esc(msg.body)}</div>
              </div>
            </div>`;
        }
        const clsType =
          msg.classification === "资料直接说明" ? "direct" :
          msg.classification === "根据现有信息推断" ? "infer" : "need";
        const citeHtml = (msg.citations || [])
          .map((cid) => `<button class="cite-chip" type="button" onclick="app.selectManualTab('${esc(cid)}')">依据 ${esc(cid)}</button>`)
          .join("");
        return `
          <div class="msg-row ai">
            <div class="msg-avatar ai">AI</div>
            <div class="msg-bubble">
              <div class="msg-meta">
                <span class="msg-sender">AI 诊断助教（追问者）</span>
                <span class="badge badge-blue">${esc(msg.badge || "分层追问")}</span>
                <span class="msg-class-tag ${clsType}">${esc(msg.classification || "仍需补充证据")}</span>
                ${citeHtml}
              </div>
              <div class="msg-body">${msg.body}</div>
              ${msg.question ? `
                <div class="followup-box">
                  <div class="followup-title">追问思考（请先独立思考并回应，不直接照抄结论）</div>
                  <div class="followup-text">${esc(msg.question)}</div>
                </div>` : ""}
              ${msg.missingEvidence ? `<div class="missing-mini">待补证据提示：${esc(msg.missingEvidence)}</div>` : ""}
            </div>
          </div>`;
      })
      .join("");
    streamEl.scrollTop = streamEl.scrollHeight;

    // Right Column: Cited Manuals Tabs & Detail
    renderManualCardInM2();

    // Right Column: Revision Trace
    document.getElementById("m2RevisionTrace").innerHTML = state.revisions
      .map((r, idx) => `
        <div class="trace-item ${idx === state.revisions.length - 1 ? "latest" : ""}">
          <div class="trace-head">
            <span class="trace-stage">${esc(r.stage)}</span>
            <span class="badge ${idx === state.revisions.length - 1 ? "badge-done" : "badge-todo"}">${esc(r.badge)}</span>
          </div>
          <div class="trace-body">${esc(r.judgment)}</div>
          <div class="trace-reason">依据：${esc(r.reason)}（${esc(r.evidenceRef)}）</div>
        </div>`)
      .join("");

    // Right Column: Evidence Plan
    const pBadge = document.getElementById("m2PlanBadge");
    pBadge.className = state.planSubmitted ? "badge badge-done" : "badge badge-pending";
    pBadge.textContent = state.planSubmitted ? "已提交计划" : "未提交计划";

    document.getElementById("m2EvidencePlan").innerHTML = state.evidencePlan
      .map((p) => `
        <label class="plan-item">
          <input type="checkbox" ${p.checked ? "checked" : ""} onchange="app.togglePlanItem('${p.id}', this.checked)" />
          <div>
            <strong>${esc(p.title)}</strong>
            <span>${esc(p.desc)}</span>
          </div>
        </label>`)
      .join("");
  }

  function renderManualCardInM2() {
    const manuals = DATA.manuals;
    document.getElementById("m2ManualTabs").innerHTML = manuals
      .map((m) => `
        <button class="manual-tab-btn ${m.id === activeManualId ? "active" : ""} ${!m.applicable ? "mismatch" : ""}" type="button" onclick="app.selectManualTab('${m.id}')">
          ${esc(m.id)}${!m.applicable ? "（不符）" : ""}
        </button>`)
      .join("");

    const m = manuals.find((x) => x.id === activeManualId) || manuals[0];
    document.getElementById("m2ManualDetail").innerHTML = `
      <div class="manual-box ${!m.applicable ? "mismatch" : ""}">
        <div class="manual-head-row">
          <strong style="color:var(--navy);font-size:13.2px;">${esc(m.id)} · ${esc(m.title)}</strong>
          <span class="badge ${m.applicable ? "badge-done" : "badge-danger"}">${esc(m.tag)}</span>
        </div>
        <div class="manual-meta">${esc(m.source)} ｜ ${esc(m.vehicle)}（${esc(m.year)}）｜ ${esc(m.chapter)}</div>
        <div class="manual-kv"><strong>资料要点：</strong>${esc(m.summary)}</div>
        <div class="manual-kv"><strong>适用范围：</strong>${esc(m.scopeSupport)}</div>
        <div class="manual-kv"><strong>边界提醒：</strong>${esc(m.scopeCannot)}</div>
        <div class="manual-excerpt">${esc(m.excerpt)}</div>
        <div style="margin-top:9px;display:flex;justify-content:flex-end;gap:8px;">
          <button class="btn btn-sm" type="button" onclick="app.citeManualToEvidence('${m.id}')">
            ${m.applicable ? "+ 摘录并注明出处到证据表" : "标记为车型不符待查项"}
          </button>
        </div>
      </div>`;
  }

  function selectManualTab(manualId) {
    activeManualId = manualId;
    renderManualCardInM2();
  }

  function jumpToManual(manualId) {
    activeManualId = manualId;
    switchModule("m2");
    showToast(`已定位原厂手册依据 ${manualId}`);
  }

  function citeManualToEvidence(manualId) {
    const m = DATA.manuals.find((x) => x.id === manualId);
    if (!m) return;
    if (!m.applicable) {
      showToast(`已警示：${m.id}（${m.vehicle} ${m.year}）与实训车秦 PLUS EV 不匹配，禁止直接作为依据！`);
      return;
    }
    const nextNum = "E" + String(state.evidences.length + 1).padStart(2, "0");
    state.evidences.push({
      id: nextNum,
      content: `【手册摘录·${m.id}】${m.vehicle} ${m.chapter}：${m.directFacts}`,
      sourceType: "手册摘录",
      isTeachingSetting: false,
      manualRef: m.id,
      linkedHyp: "H01",
      status: "done",
      statusLabel: "已核验",
      canSupport: m.scopeSupport,
      cannotConfirm: m.scopeCannot
    });
    if (!state.citedManualIds.includes(m.id)) state.citedManualIds.push(m.id);
    saveState();
    renderAll();
    showToast(`已将 ${m.id}（注明车型与章节出处）摘录至证据记录 ${nextNum}`);
  }

  function selectHintLevel(levelId) {
    const allowed = getAllowedHintLevels();
    if (!allowed.includes(levelId)) {
      const lesson = getCurrentLesson();
      const tier = getCurrentTier();
      if (!lesson.aiEnabled) {
        showToast("当前课时已收起 AI 提示，请独立完成分析");
      } else if (tier.requirePlanBeforeEvidence && !state.planSubmitted) {
        showToast("提高层须先点击右侧「提交补证计划」才能解锁证据提示");
      } else {
        showToast(`当前课时/层级暂不开放该提示层级（表1/表2规则）`);
      }
      return;
    }
    state.activeHintLevel = levelId;
    saveState();
    renderModule2();
  }

  function togglePlanItem(planId, checked) {
    const item = state.evidencePlan.find((p) => p.id === planId);
    if (item) item.checked = checked;
    saveState();
  }

  function submitEvidencePlan() {
    const selected = state.evidencePlan.filter((p) => p.checked);
    if (!selected.length) {
      showToast("请至少勾选 1 项待补证据再提交补证计划");
      return;
    }
    state.planSubmitted = true;
    const allowed = getAllowedHintLevels();
    if (allowed.includes("evidence")) state.activeHintLevel = "evidence";
    saveState();
    renderAll();
    showToast("补证计划已提交！已解锁 02 证据提示，并同步更新报告");
  }

  async function sendChatMessage() {
    const input = document.getElementById("m2ChatInput");
    const text = input.value.trim();
    if (!text) {
      showToast("请先输入你的判断或对 AI 追问的回应");
      return;
    }
    const lesson = getCurrentLesson();
    if (!lesson.aiEnabled) {
      showToast("当前课时已收起 AI 提示，请独立完成任务");
      return;
    }

    state.chatMessages.push({
      role: "student",
      tag: state.chatMessages.length <= 1 ? "提出初始判断" : "回应追问 / 修正判断",
      body: text
    });
    input.value = "";
    renderModule2();

    const btn = document.getElementById("m2SendBtn");
    btn.disabled = true;
    btn.textContent = "检索手册中...";

    try {
      const reply = await RAG.askDiagnosticAI(text, {
        hintLevel: state.activeHintLevel,
        tierId: state.tierId,
        lessonId: state.lessonId,
        vehicle: state.vehicle,
        evidences: state.evidences
      });

      state.chatMessages.push({
        role: "ai",
        badge: reply.badge,
        hintLevel: state.activeHintLevel,
        classification: reply.classification,
        body: reply.body,
        citations: reply.citations,
        missingEvidence: reply.missingEvidence,
        question: reply.question
      });

      if (reply.citations && reply.citations.length) {
        activeManualId = reply.citations[0];
        reply.citations.forEach((cid) => {
          if (!state.citedManualIds.includes(cid)) state.citedManualIds.push(cid);
        });
      }

      if (reply.mode === "local-fallback") {
        showToast("在线 API 请求失败（" + reply.fallbackReason + "），已无缝切回本地 RAG 引擎");
      }
    } finally {
      btn.disabled = false;
      btn.textContent = "↑ 提交信息";
      saveState();
      renderAll();
    }
  }

  /* ================= MODULE 3: LEARNING REPORT (FIG 5) ================= */
  function renderModule3() {
    const primaryHyp = state.hypotheses.find((h) => h.status === "primary");
    const keepHyps = state.hypotheses.filter((h) => h.status === "keep").slice(0, 1);
    const dirLabel = [primaryHyp, ...keepHyps].filter(Boolean).map((h) => h.title.replace(/相关问题|未满足/, "")).join(" · ");
    const missingItems = state.evidences
      .filter((e) => e.status !== "done")
      .map((e) => (e.content.length > 14 ? e.content.slice(0, 13) + "…" : e.content));
    const missingSummary = missingItems.length ? missingItems.join(" · ") : "关键证据已补齐（可复核）";

    document.getElementById("m3KpiRow").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-icon blue">现象</div>
        <div>
          <div class="kpi-label">已记录现象</div>
          <div class="kpi-val">仪表点亮，未进入READY</div>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon teal">方向</div>
        <div>
          <div class="kpi-label">当前候选方向</div>
          <div class="kpi-val">${esc(dirLabel || "低压供电 · 启动条件")}</div>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-icon amber">待补</div>
        <div>
          <div class="kpi-label">尚缺关键材料</div>
          <div class="kpi-val">${esc(missingSummary)}</div>
        </div>
      </div>`;

    // Matrix subtabs
    document.querySelectorAll("[data-matrix-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.matrixTab === activeMatrixTab);
    });

    const mBox = document.getElementById("m3MatrixContent");
    if (activeMatrixTab === "compare") {
      mBox.innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:64px;">编号</th>
              <th style="width:28%;">已有信息</th>
              <th style="width:31%;">能够支持（适用范围）</th>
              <th>不能据此确认（边界警示）</th>
            </tr>
          </thead>
          <tbody>
            ${state.evidences.map((e) => `
              <tr>
                <td class="mono-id">${esc(e.id)}</td>
                <td>${esc(e.content)} ${e.isTeachingSetting ? '<span class="badge badge-setting" style="margin-left:4px;">教学设定</span>' : ""}</td>
                <td style="color:var(--teal);font-weight:500;">${esc(e.canSupport)}</td>
                <td style="color:var(--amber);font-weight:500;">${esc(e.cannotConfirm)}</td>
              </tr>`).join("")}
          </tbody>
        </table>`;
    } else if (activeMatrixTab === "index") {
      mBox.innerHTML = `
        <table class="data-table">
          <thead>
            <tr><th>编号</th><th>手册出处与车型年款</th><th>适用性</th><th>核心作用</th></tr>
          </thead>
          <tbody>
            ${DATA.manuals.map((m) => `
              <tr>
                <td class="mono-id">${esc(m.id)}</td>
                <td><strong>${esc(m.vehicle)}（${esc(m.year)}）</strong><br/><span style="font-size:11.5px;color:var(--text-muted);">${esc(m.chapter)}</span></td>
                <td><span class="badge ${m.applicable ? "badge-done" : "badge-danger"}">${m.applicable ? "适用" : "不适用"}</span></td>
                <td style="font-size:12px;">${esc(m.scopeSupport)}</td>
              </tr>`).join("")}
          </tbody>
        </table>`;
    } else {
      const cited = DATA.manuals.filter((m) => state.citedManualIds.includes(m.id));
      mBox.innerHTML = cited.length
        ? cited.map((m) => `
            <div class="manual-box" style="margin-bottom:8px;">
              <div class="manual-head-row">
                <strong>${esc(m.id)} · ${esc(m.source)}（${esc(m.year)}）</strong>
                <span class="badge ${m.applicable ? "badge-done" : "badge-danger"}">${m.applicable ? "已核对适用" : "车型不符"}</span>
              </div>
              <div class="manual-meta">${esc(m.chapter)}</div>
              <div style="font-size:12.3px;color:var(--text-sub);">${esc(m.excerpt)}</div>
            </div>`).join("")
        : `<div style="font-size:13px;color:var(--text-muted);">暂未引用手册记录，请在“AI辅助分析”中核对并摘录原厂维修资料。</div>`;
    }

    // Reasoning Trace
    document.getElementById("m3TraceList").innerHTML = state.revisions
      .map((r, idx) => `
        <div class="trace-item ${idx === state.revisions.length - 1 ? "latest" : ""}">
          <div class="trace-head">
            <span class="trace-stage">${esc(r.stage)}</span>
            <span class="badge ${idx === state.revisions.length - 1 ? "badge-done" : "badge-todo"}">${esc(r.badge)}</span>
            <span style="font-size:11px;color:var(--text-muted);">${esc(r.time)} ｜ 证据：${esc(r.evidenceRef)}</span>
          </div>
          <div class="trace-body">${esc(r.judgment)}</div>
          <div class="trace-reason">修改依据：${esc(r.reason)}</div>
        </div>`)
      .join("");

    const concInput = document.getElementById("m3ConclusionInput");
    if (concInput.value !== state.reportConclusion) concInput.value = state.reportConclusion;
    renderConclusionLint(state.reportConclusion);

    // Completeness List (Fig 5 right-top)
    const compItems = [
      { name: "故障现象", done: true, label: "已记录" },
      { name: "供电检测", done: state.evidences.some((e) => e.id === "E03" && e.status === "done"), label: state.evidences.some((e) => e.id === "E03" && e.status === "done") ? "已核验" : "待补充" },
      { name: "完整告警", done: state.evidences.some((e) => e.id === "E04" && e.status === "done"), label: state.evidences.some((e) => e.id === "E04" && e.status === "done") ? "已记录" : "待补充" },
      { name: "车型资料", done: state.citedManualIds.some((id) => id !== "S06"), label: state.citedManualIds.some((id) => id !== "S06") ? "已匹配秦PLUS EV" : "待核验" }
    ];
    document.getElementById("m3CompletenessList").innerHTML = compItems
      .map((ci) => `
        <div class="cond-item" style="cursor:default;">
          <div class="cond-left">
            <span class="cond-dot ${ci.done ? "done" : "todo"}">${ci.done ? "✓" : "○"}</span>
            <span>${ci.name}</span>
          </div>
          <span class="badge ${ci.done ? "badge-done" : "badge-pending"}">${ci.label}</span>
        </div>`)
      .join("");

    // Dynamic AI Review Alert (Fig 5 right-mid)
    const alertEl = document.getElementById("m3ReviewAlert");
    if (state.evidenceChainMode === "recovered") {
      alertEl.textContent = "已记录教学设定「处理低压供电后恢复 READY」：请注意区分“恢复现象”与“根因确认”，尚不能仅凭恢复就断言 12V 蓄电池本体失效。";
    } else if (state.evidenceChainMode === "still_fail") {
      alertEl.textContent = "当前处于变式情境「处理后仍未进入 READY」：请先确认处理效果，再补充启动前置条件与完整告警记录。";
    } else {
      alertEl.textContent = "仪表点亮不能证明启动过程中的供电条件正常，请补充启动过程供电记录与完整告警后再下条件性结论。";
    }

    document.querySelectorAll("[data-rcheck]").forEach((cb) => {
      cb.checked = Boolean(state.reportChecks[cb.dataset.rcheck]);
    });

    // Next Needs
    const pendingEvs = state.evidences.filter((e) => e.status !== "done");
    document.getElementById("m3NextNeeds").innerHTML = pendingEvs.length
      ? pendingEvs.map((e) => `<div>• <strong>${esc(e.id)}</strong>：${esc(e.content)}（核验参考 ${esc(e.manualRef || "原厂手册")}）</div>`).join("")
      : `<div style="color:var(--teal);font-weight:600;">✓ 当前主任务主要证据项均已记录，建议核查蓄电池负载测试与 DC-DC 充电状态作为延伸待查项。</div>`;
  }

  function renderConclusionLint(text) {
    const box = document.getElementById("m3ConclusionLint");
    const t = (text || "").trim();
    if (!t) {
      box.innerHTML = "";
      return;
    }
    const warns = [];
    if (/直接换|直接更换|蓄电池.*失效|电瓶.*坏了|确诊.*电池/.test(t) && !/尚不能|不能单独|不等同|并非/.test(t)) {
      warns.push("提示：检测到可能越界的根因结论，请勿把“恢复 READY”直接等同于“蓄电池本体失效”，建议补充限定条件。");
    }
    if (/拆.*电池包|测.*高压母线/.test(t)) {
      warns.push("安全提示：结论或建议中包含超出中级工实操权限的高压拆检描述。");
    }
    if (warns.length) {
      box.innerHTML = `<div class="review-alert" style="margin:0;background:var(--red-soft);border-color:var(--red-border);color:var(--red);">${warns.join("<br/>")}</div>`;
    } else if (/尚不能|待查|需要|补充|支持/.test(t)) {
      box.innerHTML = `<div style="font-size:12px;color:var(--teal);background:var(--teal-soft);border:1px solid var(--teal-border);padding:7px 10px;border-radius:6px;">表述核查通过：已限定证据支持范围并列出待查事项，未越界下根因结论。</div>`;
    } else {
      box.innerHTML = "";
    }
  }

  function printLearningReport() {
    switchModule("m3");
    setTimeout(() => window.print(), 120);
  }

  function exportReportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      taskId: state.taskId,
      vehicle: state.vehicle,
      lessonId: state.lessonId,
      tierId: state.tierId,
      hypotheses: state.hypotheses,
      evidences: state.evidences,
      revisions: state.revisions,
      reportConclusion: state.reportConclusion,
      rubricScores: state.rubricScores
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.taskId}_诊断学习报告记录.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("已导出完整过程留痕记录 (.json)");
  }

  /* ================= MODULE 4: REVIEW, TRANSFER, RUBRIC & STATS ================= */
  function renderModule4() {
    document.querySelectorAll("[data-m4-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.m4Tab === activeM4Tab);
    });
    document.querySelectorAll(".m4-pane").forEach((p) => {
      p.classList.toggle("active", p.id === "m4-pane-" + activeM4Tab);
    });

    renderM4AiReview();
    renderM4Transfer();
    renderM4Rubric();
    renderM4Stats();
  }

  function renderM4AiReview() {
    const task = DATA.aiReviewTask;
    document.getElementById("m4ReviewIntro").innerHTML = task.intro;
    document.getElementById("m4ReviewSegments").innerHTML = task.segments
      .map((seg, idx) => {
        const chosen = state.aiReviewAnswers[seg.id] || "";
        const graded = state.aiReviewGraded;
        const isRight = graded && chosen === seg.correctType;
        const cls = graded ? (isRight ? "graded-ok" : "graded-err") : "";
        return `
          <div class="review-seg ${cls}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="color:var(--navy);font-size:13px;">AI 建议片段 ${idx + 1}</strong>
              ${graded ? `<span class="badge ${isRight ? "badge-done" : "badge-danger"}">${isRight ? "✓ 识别准确" : "× 需复核：" + seg.correctTypeLabel}</span>` : ""}
            </div>
            <div class="review-quote">${esc(seg.text)}</div>
            <div class="review-controls">
              <span style="font-size:12px;font-weight:700;color:var(--text-sub);">你的评审标注：</span>
              <select class="ctx-select" onchange="app.setAiReviewAnswer('${seg.id}', this.value)">
                <option value="">-- 请选择该片段的问题类型 --</option>
                ${task.errorTypeOptions.map((op) => `<option value="${op.value}" ${chosen === op.value ? "selected" : ""}>${esc(op.label)}</option>`).join("")}
              </select>
            </div>
            ${graded ? `<div class="review-explain"><strong>标准教学解析：</strong>${esc(seg.explanation)}</div>` : ""}
          </div>`;
      })
      .join("");

    const sBox = document.getElementById("m4ReviewScoreBox");
    if (state.aiReviewGraded) {
      let okCount = 0;
      task.segments.forEach((s) => { if (state.aiReviewAnswers[s.id] === s.correctType) okCount++; });
      sBox.innerHTML = `
        <div class="dark-summary-bar">
          <div class="dark-bar-left">
            <span class="dark-bar-tag">AI 建议评审结果</span>
            <span class="dark-bar-text">本次识别正确 <strong>${okCount} / ${task.segments.length}</strong> 条（论文课堂对照：77.5% 学生指出“恢复当根因”，45.0% 同时指出“车型不符”）</span>
          </div>
        </div>`;
    } else {
      sBox.innerHTML = "";
    }
  }

  function setAiReviewAnswer(segId, val) {
    state.aiReviewAnswers[segId] = val;
    saveState();
  }

  function gradeAiReview() {
    const answered = Object.values(state.aiReviewAnswers).filter(Boolean).length;
    if (answered < DATA.aiReviewTask.segments.length) {
      showToast("请先完成全部 4 段 AI 建议的标注再提交评审");
      return;
    }
    state.aiReviewGraded = true;
    saveState();
    renderM4AiReview();
    showToast("AI 建议评审已批改，请对照标准解析复盘");
  }

  function resetAiReview() {
    state.aiReviewAnswers = {};
    state.aiReviewGraded = false;
    saveState();
    renderM4AiReview();
  }

  function renderM4Transfer() {
    const t = DATA.transferTask;
    const tier = getCurrentTier();
    document.getElementById("m4TransferTierTag").textContent = `${tier.name} · ${tier.transferRule}`;
    document.getElementById("m4TransferScenario").innerHTML =
      `<span class="badge badge-danger" style="margin-bottom:6px;">${esc(t.changedCondition)}</span><br/>${esc(t.scenario)}`;
    document.getElementById("m4TransferMaterials").innerHTML =
      `${esc(t.excerpt)}<br/><br/><strong style="color:var(--purple);">${esc(t.supplement)}</strong>`;

    const scBox = document.getElementById("m4TransferScaffold");
    if (state.tierId === "intermediate") {
      scBox.innerHTML = `
        <div class="manual-box" style="background:#F4FBF8;border-color:var(--teal-border);">
          <strong style="color:var(--teal);font-size:12.5px;">基础层辅助检查清单（中级工迁移支持）</strong>
          <div style="margin-top:6px;font-size:12.3px;color:var(--text-sub);line-height:1.7;">
            ${t.checklistForIntermediate.map((x) => `<div>${esc(x)}</div>`).join("")}
          </div>
        </div>`;
    } else {
      scBox.innerHTML = `
        <div class="review-alert" style="margin:0;">
          当前为 <strong>${esc(tier.name)}</strong>：不提供固定检查清单，请按要求<strong>自主拟定检查顺序、说明理由并界定结论范围</strong>。
        </div>`;
    }

    const ansEl = document.getElementById("m4TransferAnswer");
    if (ansEl.value !== state.transferAnswer) ansEl.value = state.transferAnswer;
  }

  function evaluateTransferAnswer() {
    const txt = (document.getElementById("m4TransferAnswer").value || "").trim();
    state.transferAnswer = txt;
    saveState();
    const fb = document.getElementById("m4TransferFeedback");
    if (txt.length < 20) {
      fb.innerHTML = `<div class="review-alert">作答内容过短，请写明你的检查顺序、对 5.8V/3.05V 补充记录的解释及条件性结论。</div>`;
      return;
    }
    const checks = [
      { ok: /12v|蓄电池|总供电|极柱|电压|黑屏/.test(txt.toLowerCase()), label: "抓住了“仪表不亮”与原任务差异，优先核查 12V 总供电与极柱连接" },
      { ok: /3\.05|钥匙.*正常|削弱|排除.*钥匙/.test(txt), label: "正确利用钥匙电池 3.05V 正常记录削弱“钥匙亏电”候选假设" },
      { ok: /5\.8|亏电|松动|氧化|支持.*低压|支持.*供电/.test(txt), label: "正确关联 5.8V 与负极松动氧化支持“低压总供电异常”解释" },
      { ok: /暗电流|漏电|dc-dc|dcdc|不能.*报废|尚不能|进一步|条件/.test(txt.toLowerCase()), label: "形成条件性结论，避免直接断定蓄电池报废，列出后续排查诱因" }
    ];
    const hit = checks.filter((c) => c.ok).length;
    fb.innerHTML = `
      <div class="manual-box" style="background:#FAFBFD;">
        <strong style="color:var(--navy);">独立迁移要点核验结果（命中 ${hit} / 4 项核心得分点）：</strong>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:5px;font-size:12.5px;">
          ${checks.map((c) => `<div style="color:${c.ok ? "var(--teal)" : "var(--amber)"};">${c.ok ? "✓" : "○ 待补充："} ${esc(c.label)}</div>`).join("")}
        </div>
      </div>`;
  }

  function renderM4Rubric() {
    const grid = document.getElementById("m4RubricGrid");
    grid.innerHTML = DATA.rubricDimensions
      .map((dim) => {
        const cur = state.rubricScores[dim.id];
        return `
          <div class="rubric-row">
            <div class="rubric-dim">
              <span>${esc(dim.name)}</span>
              <span style="font-size:11px;font-weight:600;color:var(--text-muted);margin-top:3px;">${cur === null ? "未评分" : cur + " 级"}</span>
            </div>
            ${dim.levels.map((lv) => `
              <button class="rubric-cell ${cur === lv.score ? "selected" : ""}" type="button" onclick="app.setRubricScore('${dim.id}', ${lv.score})">
                ${esc(lv.text)}
              </button>`).join("")}
          </div>`;
      })
      .join("");

    const four = ["d1", "d2", "d3", "d4"].map((k) => state.rubricScores[k]).filter((v) => v !== null);
    const sum4 = four.reduce((a, b) => a + b, 0);
    const avg4 = four.length === 4 ? (sum4 / 4).toFixed(2) : "—";
    const tierHint = four.length === 4
      ? (sum4 <= 2 ? "建议划归：基础层（起点≤2分，从方向提示开始）" : "建议划归：提高层（起点>2分，须先交补证计划）")
      : "完成前四个维度评分后自动判定分层起点";

    document.getElementById("m4RubricSummary").innerHTML = `
      <div class="dark-bar-left">
        <span class="dark-bar-tag">实时评分汇总</span>
        <span class="dark-bar-text">四维度总分：<strong>${four.length === 4 ? sum4 + " / 8 分" : "待评完"}</strong> ｜ 四维度均分：<strong>${avg4} / 2.00</strong> ｜ ${tierHint}</span>
      </div>`;
  }

  function setRubricScore(dimId, score) {
    state.rubricScores[dimId] = score;
    saveState();
    renderM4Rubric();
  }

  function autoSuggestRubric() {
    const hypCount = state.hypotheses.filter((h) => (h.reason || "").length >= 8).length;
    const d1 = hypCount >= 2 ? 2 : (hypCount === 1 ? 1 : 0);

    const hasValidCite = state.citedManualIds.some((id) => id !== "S06");
    const hasExcerptEv = state.evidences.some((e) => e.manualRef && e.status === "done");
    const d2 = (hasValidCite && hasExcerptEv) ? 2 : (hasValidCite ? 1 : 0);

    const hasGoodConc = /尚不能|不能|支持|待查|范围/.test(state.reportConclusion || "");
    const d3 = (hasGoodConc && state.evidences.filter((e) => e.status === "done").length >= 3) ? 2 : 1;

    const d4 = state.revisions.length >= 3 ? 2 : (state.revisions.length === 2 ? 1 : 0);
    const d5 = (state.transferAnswer || "").length >= 50 ? 2 : ((state.transferAnswer || "").length >= 15 ? 1 : 0);

    state.rubricScores = { d1, d2, d3, d4, d5 };
    saveState();
    renderM4Rubric();
    showToast("已基于当前工作台留痕自动给出五维参考评分，教师仍可手动复核调整");
  }

  function resetRubric() {
    state.rubricScores = { d1: null, d2: null, d3: null, d4: null, d5: null };
    saveState();
    renderM4Rubric();
  }

  function renderM4Stats() {
    const stats = DATA.paperStats;
    // Table 5
    document.getElementById("m4Table5Body").innerHTML = stats.table5
      .map((r) => `
        <tr style="${r.dim === "四维度均分" ? "background:#F0F7FF;font-weight:700;" : ""}">
          <td>${esc(r.dim)}</td>
          <td>${r.l1 === null ? "—" : r.l1.toFixed(2)}</td>
          <td>${r.l2 === null ? "—" : r.l2.toFixed(2)}</td>
          <td>${r.l3 === null ? "—" : r.l3.toFixed(2)}</td>
          <td>${r.l4.toFixed(2)}</td>
          <td style="color:var(--teal);font-weight:700;">${r.l5.toFixed(2)}</td>
          <td><span class="badge badge-done">${esc(r.lv2Pct)}</span></td>
        </tr>`)
      .join("");

    // SVG Trend Chart for Table 5
    const W = 540, H = 190, padL = 42, padR = 24, padT = 18, padB = 30;
    const xs = [0, 1, 2, 3, 4].map((i) => padL + (i * (W - padL - padR)) / 4);
    const yOf = (val) => padT + ((2.0 - val) / 2.0) * (H - padT - padB);
    const avgRow = stats.table5[5];
    const ptsAvg = [avgRow.l1, avgRow.l2, avgRow.l3, avgRow.l4, avgRow.l5];
    const polyAvg = ptsAvg.map((v, i) => `${xs[i].toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");
    const areaAvg = `${xs[0]},${yOf(0)} ${polyAvg} ${xs[4]},${yOf(0)}`;

    const hRow = stats.table5[0];
    const polyH = [hRow.l1, hRow.l2, hRow.l3, hRow.l4, hRow.l5].map((v, i) => `${xs[i].toFixed(1)},${yOf(v).toFixed(1)}`).join(" ");

    document.getElementById("m4TrendSvg").innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;background:#FAFBFD;border:1px solid #EDF2F7;border-radius:8px;">
        <defs>
          <linearGradient id="avgGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0F766E" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#0F766E" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        ${[0, 0.5, 1.0, 1.5, 2.0].map((tick) => `
          <line x1="${padL}" y1="${yOf(tick)}" x2="${W - padR}" y2="${yOf(tick)}" stroke="#E2E8F0" stroke-width="1" stroke-dasharray="${tick === 0 ? "" : "3 3"}"/>
          <text x="${padL - 7}" y="${yOf(tick) + 4}" text-anchor="end" font-size="10.5" fill="#64748B">${tick.toFixed(1)}</text>
        `).join("")}
        ${["第1课时", "第2课时", "第3课时", "第4课时", "第5课时"].map((lbl, i) => `
          <text x="${xs[i]}" y="${H - 9}" text-anchor="middle" font-size="11" font-weight="600" fill="#475569">${lbl}</text>
        `).join("")}
        <polygon points="${areaAvg}" fill="url(#avgGrad)"/>
        <polyline points="${polyH}" fill="none" stroke="#94A3B8" stroke-width="1.6" stroke-dasharray="4 3"/>
        <polyline points="${polyAvg}" fill="none" stroke="#0F766E" stroke-width="2.8"/>
        ${ptsAvg.map((v, i) => `
          <circle cx="${xs[i]}" cy="${yOf(v)}" r="4.2" fill="#0F766E" stroke="#FFFFFF" stroke-width="1.8"/>
          <text x="${xs[i]}" y="${yOf(v) + 17}" text-anchor="middle" font-size="11" font-weight="700" fill="#1B365D" style="paint-order:stroke;stroke:#FAFBFD;stroke-width:4px;">${v.toFixed(2)}</text>
        `).join("")}
        <text x="${W - padR}" y="14" text-anchor="end" font-size="10.5" font-weight="700" fill="#0F766E">实线：四维度均分（0.56→1.38） ｜ 虚线：假设质量（0.80→1.50）</text>
      </svg>`;

    // Fig 7 Survey Bars
    document.getElementById("m4SurveyBars").innerHTML = stats.surveyFig7
      .map((s) => `
        <div class="bar-row">
          <div class="bar-top">
            <span>${esc(s.label)}</span>
            <strong>${s.pct.toFixed(1)}%（${s.n}人）</strong>
          </div>
          <div class="bar-track">
            <div class="bar-fill ${s.tone === "warn" ? "warn" : ""}" style="width:${s.pct}%;"></div>
          </div>
        </div>`)
      .join("");

    // Tier comparison
    document.getElementById("m4TierCompare").innerHTML = stats.tierGain
      .map((tg) => `
        <div style="margin-bottom:10px;padding:10px 12px;border:1px solid var(--border);border-radius:8px;background:#FAFBFD;">
          <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px;">
            <strong style="color:var(--navy);">${esc(tg.label)}</strong>
            <span style="color:var(--teal);font-weight:700;">${tg.pre.toFixed(2)} → ${tg.post.toFixed(2)}（+${(tg.post - tg.pre).toFixed(2)}）</span>
          </div>
          <div class="bar-track" style="height:8px;">
            <div class="bar-fill" style="width:${(tg.post / 2) * 100}%;"></div>
          </div>
        </div>`).join("") +
      `<div style="font-size:11.8px;color:var(--text-muted);">基础层增幅更大（+0.88），印证按起点分层设置提示起点与撤除时机的有效性。</div>`;
  }

  /* ================= MODALS ================= */
  function openModal(id) {
    document.getElementById(id).classList.add("open");
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove("open");
  }

  function openVideoModal() {
    openModal("videoModal");
    const v = document.getElementById("demoVideoPlayer");
    if (v) {
      v.currentTime = 0;
      v.play().catch(() => {});
    }
  }

  function closeVideoModal() {
    const v = document.getElementById("demoVideoPlayer");
    if (v) v.pause();
    closeModal("videoModal");
  }

  function openEvidenceModal(editId) {
    const ev = editId ? state.evidences.find((e) => e.id === editId) : null;
    document.getElementById("evModalTitle").textContent = ev ? `补充 / 编辑证据 ${ev.id}` : "新增证据记录";
    document.getElementById("evEditId").value = ev ? ev.id : "";
    document.getElementById("evContent").value = ev ? ev.content : "";
    document.getElementById("evSourceType").value = ev ? ev.sourceType : "检测记录";
    document.getElementById("evManualRef").value = ev ? (ev.manualRef || "") : "S01";
    document.getElementById("evCanSupport").value = ev ? (ev.canSupport || "") : "";
    document.getElementById("evCannotConfirm").value = ev ? (ev.cannotConfirm || "") : "";
    openModal("evidenceModal");
  }

  function saveEvidenceFromModal() {
    const editId = document.getElementById("evEditId").value;
    const content = document.getElementById("evContent").value.trim();
    const sourceType = document.getElementById("evSourceType").value;
    const manualRef = document.getElementById("evManualRef").value;
    const canSupport = document.getElementById("evCanSupport").value.trim() || "支持进一步缩小排查范围";
    const cannotConfirm = document.getElementById("evCannotConfirm").value.trim() || "尚不能直接确认单一根因部件";
    if (!content) {
      showToast("请填写证据内容");
      return;
    }

    if (editId) {
      const ev = state.evidences.find((e) => e.id === editId);
      if (ev) {
        ev.content = content;
        ev.sourceType = sourceType;
        ev.isTeachingSetting = sourceType === "教学设定";
        ev.manualRef = manualRef;
        ev.status = "done";
        ev.statusLabel = "已核验";
        ev.canSupport = canSupport;
        ev.cannotConfirm = cannotConfirm;
      }
    } else {
      const nextId = "E" + String(state.evidences.length + 1).padStart(2, "0");
      state.evidences.push({
        id: nextId,
        content,
        sourceType,
        isTeachingSetting: sourceType === "教学设定",
        manualRef,
        linkedHyp: "H01",
        status: "done",
        statusLabel: "已核验",
        canSupport,
        cannotConfirm
      });
    }
    if (manualRef && !state.citedManualIds.includes(manualRef)) {
      state.citedManualIds.push(manualRef);
    }
    closeModal("evidenceModal");
    saveState();
    renderAll();
    showToast("证据已保存，并同步更新至证据对照表与报告");
  }

  function openHypothesisModal() {
    document.getElementById("hypTitleInput").value = "";
    document.getElementById("hypReasonInput").value = "";
    openModal("hypModal");
  }

  function saveNewHypothesis() {
    const title = document.getElementById("hypTitleInput").value.trim();
    const reason = document.getElementById("hypReasonInput").value.trim();
    if (!title || !reason) {
      showToast("请同时填写假设名称与区分理由（严禁无理由盲猜）");
      return;
    }
    const nextId = "H" + String(state.hypotheses.length + 1).padStart(2, "0");
    state.hypotheses.push({
      id: nextId,
      title,
      status: "keep",
      statusLabel: "新增候选 · 尚待核验",
      reason
    });
    closeModal("hypModal");
    saveState();
    renderAll();
    showToast(`已新增候选假设 ${nextId}`);
  }

  function openRevisionModal(prefill) {
    document.getElementById("revJudgmentInput").value = prefill ? `调整方向「${prefill}」的判断：` : "";
    document.getElementById("revReasonInput").value = "";
    document.getElementById("revRefInput").value = state.citedManualIds.join(", ") || "E01, S01";
    openModal("revModal");
  }

  function saveNewRevision() {
    const judgment = document.getElementById("revJudgmentInput").value.trim();
    const reason = document.getElementById("revReasonInput").value.trim();
    const ref = document.getElementById("revRefInput").value.trim() || "未注明";
    if (!judgment || !reason) {
      showToast("修改判断时必须同时填写新判断和修改依据！");
      return;
    }
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    state.revisions.forEach((r) => { if (r.badge === "条件性结论" || r.badge === "当前判断") r.badge = "已留痕"; });
    state.revisions.push({
      id: "R" + String(state.revisions.length + 1).padStart(2, "0"),
      stage: `第${state.revisions.length}次修正`,
      badge: "当前判断",
      judgment,
      reason,
      evidenceRef: ref,
      time: `第${state.lessonId}课时 · ${pad(now.getHours())}:${pad(now.getMinutes())}`
    });
    closeModal("revModal");
    saveState();
    renderAll();
    showToast("判断修正已写入留痕（原记录已完整保留）");
  }

  function openManualLibrary() {
    document.getElementById("manualLibraryBody").innerHTML = DATA.manuals
      .map((m) => `
        <div class="manual-box ${!m.applicable ? "mismatch" : ""}">
          <div class="manual-head-row">
            <strong>${esc(m.id)} · ${esc(m.title)}</strong>
            <span class="badge ${m.applicable ? "badge-done" : "badge-danger"}">${esc(m.tag)}</span>
          </div>
          <div class="manual-meta">${esc(m.source)} ｜ ${esc(m.vehicle)}（${esc(m.year)}）｜ ${esc(m.chapter)}</div>
          <div class="manual-kv"><strong>资料要点：</strong>${esc(m.summary)}</div>
          <div class="manual-excerpt">${esc(m.excerpt)}</div>
          <div style="margin-top:8px;display:flex;justify-content:flex-end;">
            <button class="btn btn-sm" type="button" onclick="app.citeManualToEvidence('${m.id}'); app.closeModal('manualModal');">
              ${m.applicable ? "+ 摘录至证据记录表" : "测试引用该不适用资料"}
            </button>
          </div>
        </div>`)
      .join("");
    openModal("manualModal");
  }

  function openLlmModal() {
    const cfg = RAG.getLlmConfig();
    document.getElementById("llmEnabled").checked = Boolean(cfg.enabled);
    document.getElementById("llmBaseUrl").value = cfg.baseUrl || "";
    document.getElementById("llmModel").value = cfg.model || "";
    document.getElementById("llmApiKey").value = cfg.apiKey || "";
    openModal("llmModal");
  }

  function saveLlmSettings() {
    const cfg = {
      enabled: document.getElementById("llmEnabled").checked,
      baseUrl: document.getElementById("llmBaseUrl").value.trim(),
      model: document.getElementById("llmModel").value.trim(),
      apiKey: document.getElementById("llmApiKey").value.trim()
    };
    RAG.saveLlmConfig(cfg);
    closeModal("llmModal");
    renderModule2();
    showToast(cfg.enabled && cfg.apiKey ? "已启用在线大模型 RAG 追问模式" : "已保存为本地离线 RAG 追问模式");
  }

  /* ================= DEMO PRESET & RESET ================= */
  function loadPaperDemo() {
    const p = deepClone(DATA.paperDemoPreset);
    state.lessonId = p.lesson;
    state.tierId = p.tier;
    state.planSubmitted = p.planSubmitted;
    state.activeHintLevel = p.activeHintLevel;
    state.unlockedHints = p.unlockedHints;
    state.citedManualIds = p.citedManualIds;
    state.conditions = p.conditions;
    state.hypotheses = p.hypotheses;
    state.evidences = p.evidences;
    state.revisions = p.revisions;
    state.chatMessages = p.chatMessages;
    state.reportConclusion = p.reportConclusion;
    state.reportChecks = p.reportChecks;
    state.evidenceChainMode = "recovered";
    activeManualId = "S02";
    saveState();
    renderAll();
    showToast("已加载论文第3课时完整示范实录！可依次浏览 01工作台 → 02AI分析 → 03报告 → 04看板");
  }

  function resetWorkbench() {
    if (!confirm("确定要重置当前学习任务回到初始状态吗？")) return;
    localStorage.removeItem(STATE_KEY);
    state = createFreshState();
    activeManualId = "S01";
    saveState();
    renderAll();
    showToast("工作台已重置为初始任务状态");
  }

  function renderAll() {
    renderContextBar();
    renderModule1();
    renderModule2();
    renderModule3();
    renderModule4();
  }

  /* ================= BOOTSTRAP ================= */
  function init() {
    loadState();
    initContextSelectors();

    // Main module navigation
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchModule(btn.dataset.module));
    });

    // Reasoning map subtabs
    document.querySelectorAll("[data-rmap-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeRmapTab = btn.dataset.rmapTab;
        renderReasoningMap();
      });
    });

    // Report matrix subtabs
    document.querySelectorAll("[data-matrix-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeMatrixTab = btn.dataset.matrixTab;
        renderModule3();
      });
    });

    // Module 4 subtabs
    document.querySelectorAll("[data-m4-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeM4Tab = btn.dataset.m4Tab;
        renderModule4();
      });
    });

    // Quick prompt chips
    document.querySelectorAll(".qp-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const inp = document.getElementById("m2ChatInput");
        if (!inp.disabled) {
          inp.value = chip.dataset.q;
          inp.focus();
        } else {
          showToast("请先切换至第 2–4 课时（或提交补证计划）以启用 AI 追问");
        }
      });
    });

    // Enter to submit in chat (Ctrl+Enter)
    document.getElementById("m2ChatInput").addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        sendChatMessage();
      }
    });

    // Conclusion live edit & lint
    document.getElementById("m3ConclusionInput").addEventListener("input", (e) => {
      state.reportConclusion = e.target.value;
      renderConclusionLint(state.reportConclusion);
      saveState();
    });

    // Report checklist checkboxes
    document.querySelectorAll("[data-rcheck]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.reportChecks[cb.dataset.rcheck] = cb.checked;
        saveState();
        renderModule1();
      });
    });

    // Transfer answer live persist
    document.getElementById("m4TransferAnswer").addEventListener("input", (e) => {
      state.transferAnswer = e.target.value;
      saveState();
    });

    renderAll();
  }

  /* ================= 内置自动演示导览（方便 HR 点一次自动看完全程） ================= */
  let tourTimer = null;
  let tourIndex = -1;
  let tourPaused = false;
  const TOUR_STEPS = [
    {
      caption: "第 1 步（诊断工作台）：呈现比亚迪秦 PLUS EV「无法进入 READY」故障现象、启动条件核验、候选假设与诊断路径图，并标明中级工高压安全红线。",
      run: () => {
        loadPaperDemo();
        activeRmapTab = "path";
        switchModule("m1");
      }
    },
    {
      caption: "第 2 步（双分支证据链）：对照展示第3课时「处理低压供电后恢复 READY」与第4课时「处理后仍未进入 READY」变式路径，明确异常恢复不等同于根因确认。",
      run: () => {
        activeRmapTab = "chain";
        switchModule("m1");
      }
    },
    {
      caption: "第 3 步（AI 辅助分析）：AI 仅作追问者、不直接给维修答案；右侧联动《秦 PLUS EV 维修手册》原厂依据，并自动拦截不适用车型与越权高压操作。",
      run: () => {
        activeManualId = "S02";
        switchModule("m2");
      }
    },
    {
      caption: "第 4 步（诊断证据分析与报告）：将每条证据拆分为「能够支持」与「不能据此确认」，完整留存历史判断修正记录，支持一键导出 A4 PDF 报告。",
      run: () => {
        activeMatrixTab = "compare";
        switchModule("m3");
      }
    },
    {
      caption: "第 5 步（第5课时 AI 建议评审）：要求学生逐条识别 AI 建议中的三类陷阱——车型资料不符、把恢复当根因、超权限高压拆检，培养独立甄别能力。",
      run: () => {
        state.aiReviewAnswers = { seg1: "mismatch", seg2: "overclaim", seg3: "unsafe", seg4: "valid" };
        state.aiReviewGraded = true;
        activeM4Tab = "review";
        switchModule("m4");
      }
    },
    {
      caption: "第 6 步（40人教学实践成效）：无 AI 条件下四维度诊断均分由 0.56 提升至 1.38（+146%），盲目下结论比例由 65.0% 降至 15.0%，验证教学实效。",
      run: () => {
        activeM4Tab = "stats";
        switchModule("m4");
      }
    }
  ];

  function applyTourStep(idx) {
    tourIndex = idx;
    const step = TOUR_STEPS[idx];
    step.run();
    document.getElementById("tourBar").style.display = "flex";
    document.getElementById("tourStepBadge").textContent = `自动导览 ${idx + 1} / ${TOUR_STEPS.length}`;
    document.getElementById("tourCaption").textContent = step.caption;
    document.getElementById("btnAutoTour").textContent = "停止导览";
    clearTimeout(tourTimer);
    if (!tourPaused) {
      tourTimer = setTimeout(() => {
        if (tourIndex + 1 < TOUR_STEPS.length) {
          applyTourStep(tourIndex + 1);
        } else {
          stopAutoTour();
          showToast("6 步全流程自动导览已播放完毕，可自由点击体验各项功能");
        }
      }, 6500);
    }
  }

  function toggleAutoTour() {
    if (tourIndex >= 0) {
      stopAutoTour();
    } else {
      tourPaused = false;
      document.getElementById("tourPauseBtn").textContent = "暂停";
      applyTourStep(0);
    }
  }

  function toggleTourPause() {
    tourPaused = !tourPaused;
    document.getElementById("tourPauseBtn").textContent = tourPaused ? "继续" : "暂停";
    if (tourPaused) {
      clearTimeout(tourTimer);
    } else {
      applyTourStep(tourIndex);
    }
  }

  function nextTourStep() {
    if (tourIndex < 0) return;
    applyTourStep((tourIndex + 1) % TOUR_STEPS.length);
  }

  function stopAutoTour() {
    clearTimeout(tourTimer);
    tourIndex = -1;
    tourPaused = false;
    document.getElementById("tourBar").style.display = "none";
    document.getElementById("btnAutoTour").textContent = "自动演示导览";
  }

  window.addEventListener("DOMContentLoaded", init);

  return {
    switchModule,
    selectBranch,
    setPrimaryHyp,
    cycleCondition,
    injectTeachingSetting,
    selectHintLevel,
    selectManualTab,
    jumpToManual,
    citeManualToEvidence,
    togglePlanItem,
    submitEvidencePlan,
    sendChatMessage,
    saveStateWithToast,
    printLearningReport,
    exportReportJson,
    setAiReviewAnswer,
    gradeAiReview,
    resetAiReview,
    evaluateTransferAnswer,
    setRubricScore,
    autoSuggestRubric,
    resetRubric,
    openEvidenceModal,
    saveEvidenceFromModal,
    openHypothesisModal,
    saveNewHypothesis,
    openRevisionModal,
    saveNewRevision,
    openManualLibrary,
    openLlmModal,
    saveLlmSettings,
    closeModal,
    openVideoModal,
    closeVideoModal,
    loadPaperDemo,
    resetWorkbench,
    toggleAutoTour,
    toggleTourPause,
    nextTourStep,
    stopAutoTour
  };
})();
