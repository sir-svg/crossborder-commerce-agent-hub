"use strict";
const $ = (selector) => document.querySelector(selector);
const create = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
let sessionId = sessionStorage.getItem("border-session") || crypto.randomUUID();
sessionStorage.setItem("border-session", sessionId);
let data = { products: [], orders: [] },
  dataTab = "products",
  market = "all",
  busy = false,
  activeTab = "assistant";
const marketNames = { US: "美国", DE: "德国", GB: "英国", JP: "日本" };
const productPaths = {
  "SKU-1001": "M5 13v-2a7 7 0 0 1 14 0v2M5 12H3v7h4v-7H5m14 0h2v7h-4v-7h2",
  "SKU-1002": "M8 5V3h8v2M7 5h10l2 4v12H5V9l2-4Zm-2 8h14M9 16h6M8 9h8",
  "SKU-1003": "M7 3h10l4 10H3L7 3Zm5 10v8m-5 0h10",
  "SKU-1004": "M6 5h12l-2 16H8L6 5Zm0 0V3h12v2M9 9h6",
  "SKU-1005": "M7 4h10v16H7V4Zm3 3h4m-2 3-2 3h4l-2 3m-1 2h2",
  "SKU-1006": "M3 11h18l-3 9H6l-3-9Zm4-3V5m5 3V3m5 5V5",
};
function productIcon(sku) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "product-icon");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", productPaths[sku] || productPaths["SKU-1002"]);
  svg.append(path);
  return svg;
}
const labels = {
  orchestrator: "任务规划完成",
  product: "商品助手完成查询",
  order: "订单助手完成处理",
  support: "客服助手找到参考资料",
  marketing: "营销助手完成草稿",
  summarize: "结果已汇总",
};
const statuses = { paid: "待配送", in_transit: "运输中", delivered: "已签收" };

async function api(url, options) {
  const response = await fetch(url, options);
  if (response.status === 401) {
    window.location.assign("/login");
    throw new Error("登录已过期，请重新登录。");
  }
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(
      typeof detail.detail === "string"
        ? detail.detail
        : "请求失败，请稍后再试",
    );
  }
  return response;
}
async function refresh() {
  try {
    data = await (await api("/api/dashboard")).json();
    $("#metric-products").textContent = data.products.length
      .toString()
      .padStart(2, "0");
    $("#metric-orders").textContent = data.orders
      .filter((o) => o.status === "paid")
      .length.toString()
      .padStart(2, "0");
    $("#metric-stock").textContent = data.products
      .filter((p) => p.stock < 20)
      .length.toString()
      .padStart(2, "0");
    renderTable();
    window.borderModules?.refresh(data);
    window.borderMap?.refresh(data);
  } catch (error) {
    showStatus(error.message, true);
  }
}
function renderTable() {
  const products = dataTab === "products";
  $("#data-title").textContent = products ? "商品与库存" : "跨境订单";
  const headers = products
    ? ["商品", "售价", "库存", "市场"]
    : ["订单", "目的地", "金额", "状态"];
  const direct = ["products", "orders"].includes(activeTab);
  if (direct) headers.push("操作");
  const head = create("tr");
  headers.forEach((h) => head.append(create("th", "", h)));
  $("#table-head").replaceChildren(head);
  $("#table-body").replaceChildren();
  const allRows = products ? data.products : data.orders;
  const rows = allRows.filter(
    (row) =>
      market === "all" ||
      (products ? row.markets.includes(market) : row.country === market),
  );
  rows.forEach((row) => {
    const tr = create("tr"),
      first = create("td");
    if (products) {
      const cell = create("div", "product-cell"),
        name = create("div", "", row.name);
      name.append(create("small", "", row.sku));
      cell.append(productIcon(row.sku), name);
      first.append(cell);
      tr.append(first, create("td", "", `$${row.price_usd.toFixed(2)}`));
      const stock = create("td");
      stock.append(
        create("span", row.stock < 20 ? "stock-low" : "", `${row.stock} 件`),
      );
      tr.append(stock, create("td", "", row.markets.join(" / ")));
    } else {
      first.textContent = row.order_id;
      first.append(create("small", "", row.sku));
      tr.append(
        first,
        create("td", "", row.country),
        create("td", "", `$${row.total_usd.toFixed(2)}`),
      );
      const status = create("td");
      status.append(
        create("span", "status-pill", statuses[row.status] || row.status),
      );
      tr.append(status);
    }
    if (direct) {
      const cell = create("td");
      const button = create("button", "text-button direct-row", "办理 ↗");
      button.type = "button";
      button.addEventListener("click", () =>
        window.borderModules?.select(products ? row.sku : row.order_id),
      );
      cell.append(button);
      tr.append(cell);
    }
    $("#table-body").append(tr);
  });
  if (!rows.length) {
    const row = create("tr"),
      empty = create("td", "table-empty", "该市场暂无演示数据");
    empty.colSpan = headers.length;
    row.append(empty);
    $("#table-body").append(row);
  }
  $("#data-count").textContent =
    `${market === "all" ? "全部市场" : marketNames[market]} · ${rows.length} 条演示${products ? "商品" : "订单"}`;
  $("#market-label").textContent =
    market === "all" ? "全部市场 / ALL" : `${marketNames[market]} / ${market}`;
  document
    .querySelectorAll("[data-data]")
    .forEach((b) => b.classList.toggle("selected", b.dataset.data === dataTab));
}
function showStatus(text, error = false) {
  $("#task-status").textContent = text;
  $("#task-status").classList.toggle("error", error);
}
function renderProposalCards(proposals, target, statusFn) {
  target.replaceChildren();
  proposals.forEach((proposal) => {
    const card = create("div", "proposal");
    const state = proposal.status === "approved" ? "已完成" : "待确认";
    card.append(
      create(
        "strong",
        "",
        `${state} · ${proposal.kind === "restock" ? "补货" : "配送"}`,
      ),
    );
    const payload = proposal.payload;
    card.append(
      create(
        "p",
        "",
        proposal.kind === "restock"
          ? `${payload.sku} · ${payload.quantity} 件`
          : `订单 ${payload.order_id}`,
      ),
    );
    if (proposal.status === "approved") {
      card.append(create("span", "", proposal.result.message));
      if (proposal.result.tracking)
        card.append(create("p", "", "模拟运单 " + proposal.result.tracking));
      if (proposal.result.stock != null)
        card.append(
          create("p", "", "确认后库存 " + proposal.result.stock + " 件"),
        );
    } else {
      const button = create("button", "", "确认执行演示操作");
      button.disabled = busy;
      button.addEventListener("click", async () => {
        if (busy) return;
        busy = true;
        $("#submit").disabled = $("#new-session").disabled = true;
        window.borderModules?.syncBusy();
        button.disabled = true;
        try {
          const result = await (
            await api(`/api/proposals/${proposal.id}/approve`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ session_id: sessionId }),
            })
          ).json();
          Object.assign(proposal, result);
          statusFn(result.result.message + "，页面数据已更新。");
          await refresh();
        } catch (error) {
          statusFn(error.message, true);
        } finally {
          busy = false;
          $("#submit").disabled = $("#new-session").disabled = false;
          window.borderModules?.syncBusy();
          await loadProposals().catch((error) => statusFn(error.message, true));
        }
      });
      card.append(button);
    }
    target.append(card);
  });
}
function renderProposals(proposals) {
  renderProposalCards(proposals, $("#proposals"), showStatus);
  window.borderModules?.proposals(proposals);
}
async function loadProposals() {
  const currentSession = sessionId;
  const proposals = await (await api(`/api/proposals/${sessionId}`)).json();
  if (currentSession === sessionId) renderProposals(proposals);
}
function renderAnswer(answer) {
  const target = $("#answer");
  target.replaceChildren();
  answer.split("\n").forEach((line, index) => {
    if (index) target.append(document.createTextNode("\n"));
    const heading = line.match(/^#{1,4}\s+(.+)$/);
    if (heading) {
      target.append(create("strong", "answer-title", heading[1]));
      return;
    }
    const pieces = line.split(/(\*\*[^*]+\*\*)/g);
    pieces.forEach((piece) =>
      target.append(
        piece.startsWith("**") && piece.endsWith("**")
          ? create("strong", "", piece.slice(2, -2))
          : document.createTextNode(piece),
      ),
    );
  });
}
function usageLabel(usage = {}) {
  if (usage.mode === "model")
    return `${usage.model || "模型"} · ${usage.calls}次调用${usage.total_tokens != null ? ` · ${usage.total_tokens} Token` : ""}${usage.degraded ? " · 部分使用规则结果" : ""}`;
  return usage.mode === "fallback"
    ? "模型暂不可用，当前为规则查询结果"
    : "规则演示模式 · 未调用模型";
}
function renderEvidence(facts = {}) {
  const evidence = $("#evidence");
  evidence.replaceChildren();
  const sources = new Map();
  Object.values(facts).forEach((result) => {
    if (result.product) {
      const p = result.product;
      evidence.append(
        create(
          "p",
          "",
          `${p.name}（${p.sku}） / USD ${p.price_usd.toFixed(2)} / 本地库存 ${p.stock}件`,
        ),
      );
    }
    if (result.supplier)
      evidence.append(
        create(
          "p",
          "",
          `供应商可用库存：${result.supplier.available}件（演示查询）`,
        ),
      );
    if (result.order)
      evidence.append(
        create(
          "p",
          "",
          `订单 ${result.order.order_id} / ${statuses[result.order.status] || result.order.status} / ${result.order.country}`,
        ),
      );
    if (result.logistics)
      evidence.append(
        create(
          "p",
          "",
          `演示运费 USD ${result.logistics.cost_usd.toFixed(2)} / 预计${result.logistics.eta_days.join("—")}天 / 不含税费`,
        ),
      );
    (result.sources || []).forEach((source) =>
      sources.set(source.source, source),
    );
  });
  sources.forEach((source) => {
    const item = create("details", "source-item"),
      label = create("summary", "", `${source.title} [${source.source}]`);
    item.append(label, create("p", "", source.text));
    evidence.append(item);
  });
  $("#evidence-wrap").hidden = !evidence.childNodes.length;
}
function historyItem(turn) {
  const item = create("details", "history-item");
  item.append(
    create("summary", "", turn.message),
    create("p", "history-answer", turn.answer),
    create(
      "small",
      "",
      `${new Date(turn.created_at).toLocaleString("zh-CN")} · ${turn.request_id.slice(0, 8)}`,
    ),
  );
  return item;
}
async function loadHistory() {
  const currentSession = sessionId;
  const turns = await (await api(`/api/history/${sessionId}`)).json();
  if (currentSession !== sessionId) return;
  $("#history").replaceChildren();
  turns.forEach((turn) => $("#history").prepend(historyItem(turn)));
  $("#activity-empty").hidden = turns.length > 0;
}
function handleEvent(event, payload, message) {
  if (event === "activity") {
    const running = {
      orchestrator: "正在理解任务与上下文",
      product: "商品助手正在查询和分析",
      order: "订单助手正在核对配送",
      support: "客服助手正在检索与回答",
      marketing: "营销助手正在撰写文案",
      summarize: "正在汇总各助手结果",
    };
    const li = create("li", "is-running", running[payload.node] || "正在处理");
    li.dataset.node = payload.node;
    $("#timeline").append(li);
    showStatus(running[payload.node] || "正在处理…");
  }
  if (event === "step") {
    const li =
      Array.from($("#timeline").children).find(
        (item) => item.dataset.node === payload.node,
      ) || create("li");
    li.classList.remove("is-running");
    li.textContent = labels[payload.node] || payload.node;
    if (payload.node === "orchestrator")
      li.append(
        create(
          "small",
          "",
          `协作顺序：${payload.data.pending.map((n) => ({ product: "商品", order: "订单", support: "客服", marketing: "营销" })[n]).join(" → ")}`,
        ),
      );
    const result = payload.data?.results?.[payload.node];
    if (result?.supplier)
      li.append(
        create(
          "small",
          "",
          `供应商返回库存 · 任务 ${result.supplier.task_id.slice(0, 8)}`,
        ),
      );
    if (result?.logistics)
      li.append(
        create(
          "small",
          "",
          `物流伙伴返回报价 · 任务 ${result.logistics.task_id.slice(0, 8)}`,
        ),
      );
    if (result?.model_generated)
      li.append(create("small", "", "模型已完成本环节分析"));
    if (!li.parentNode) $("#timeline").append(li);
  }
  if (event === "token") {
    $("#answer-wrap").hidden = false;
    $("#answer").textContent += payload.text;
    $("#model-usage").textContent = "模型正在生成回复…";
  }
  if (event === "answer_reset") $("#answer").replaceChildren();
  if (event === "result") {
    $("#answer-wrap").hidden = false;
    renderAnswer(payload.answer);
    renderEvidence(payload.facts);
    $("#request-label").textContent = payload.request_id.slice(0, 8);
    $("#model-usage").textContent = usageLabel(payload.model_usage);
    $("#mode-label").textContent =
      payload.model_usage?.mode === "model"
        ? `${payload.model_usage.model} · ${payload.model_usage.degraded ? "部分降级" : "本次已调用"}`
        : payload.model_usage?.mode === "fallback"
          ? "模型暂不可用 · 规则查询结果"
          : "演示规则模式 · 未调用模型";
    showStatus("协作已完成。可在下方查看结果和待确认单。");
  }
  if (event === "error")
    showStatus(
      `${payload.message}（任务 ${payload.request_id.slice(0, 8)}）`,
      true,
    );
}
$("#task-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = $("#message").value.trim();
  if (!message || busy) return;
  busy = true;
  window.borderModules?.syncBusy();
  $("#submit").disabled = true;
  $("#new-session").disabled = true;
  $("#timeline").replaceChildren();
  $("#answer-wrap").hidden = true;
  $("#answer").replaceChildren();
  $("#model-usage").textContent = "";
  $("#evidence-wrap").hidden = true;
  $("#proposals").replaceChildren();
  showStatus("助手正在处理你的任务…");
  let gotResult = false;
  try {
    const response = await api("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, session_id: sessionId }),
    });
    const reader = response.body.getReader(),
      decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let boundary;
      while ((boundary = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const eventName = frame
          .split("\n")
          .find((l) => l.startsWith("event: "))
          ?.slice(7);
        const body = frame
          .split("\n")
          .filter((l) => l.startsWith("data: "))
          .map((l) => l.slice(6))
          .join("\n");
        if (eventName && body) {
          handleEvent(eventName, JSON.parse(body), message);
          if (eventName === "result") gotResult = true;
        }
      }
      if (done) break;
    }
    if (!gotResult && !$("#task-status").classList.contains("error"))
      throw new Error("连接中断，请重试。");
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    busy = false;
    window.borderModules?.syncBusy();
    $("#submit").disabled = false;
    $("#new-session").disabled = false;
    await Promise.all([
      refresh(),
      loadHistory().catch((error) => showStatus(error.message, true)),
      loadProposals().catch((error) => showStatus(error.message, true)),
    ]);
  }
});
document.querySelectorAll(".scenario").forEach((button) =>
  button.addEventListener("click", () => {
    if (busy) return;
    let prompt = button.dataset.prompt;
    if (market !== "all" && !prompt.includes("CB-")) {
      prompt = prompt.replace(
        /(德国|美国|英国|日本)市场/g,
        `${marketNames[market]}市场`,
      );
      if (!prompt.includes("市场")) prompt += `（${marketNames[market]}市场）`;
    }
    $("#message").value = prompt;
    $("#message").focus({ preventScroll: true });
    $("#task-form").scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "center",
    });
  }),
);
document.querySelectorAll("[data-market]").forEach((button) =>
  button.addEventListener("click", () => {
    market = button.dataset.market;
    $("#table-market").value = market;
    document.querySelectorAll("[data-market]").forEach((b) => {
      b.classList.toggle("selected", b === button);
      b.setAttribute("aria-pressed", String(b === button));
    });
    window.borderMap?.setMarket(market);
    renderTable();
  }),
);
document.querySelectorAll("[data-data]").forEach((button) =>
  button.addEventListener("click", () => {
    dataTab = button.dataset.data;
    renderTable();
  }),
);
$("#table-market").addEventListener("change", (event) => {
  const button = document.querySelector(
    `[data-market="${event.target.value}"]`,
  );
  if (button) button.click();
});
function showTab(tab) {
  const buttons = Array.from(document.querySelectorAll("[data-tab]"));
  const button = buttons.find((item) => item.dataset.tab === tab);
  if (!button) return;
  activeTab = tab;
  const independent = ["products", "orders", "support", "marketing"].includes(
    tab,
  );
  buttons.forEach((b) => {
    b.classList.toggle("active", b === button);
    if (b === button) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  $("#page-label").textContent = button.dataset.label;
  const titles = {
    overview: [
      "把生意，",
      "送到",
      "世界。",
      "商品、订单、履约与营销的业务概况。",
    ],
    products: [
      "每一件货，",
      "都心中",
      "有数。",
      "查阅商品目录、筛选目的市场，和供应商一起接好下一批库存。",
    ],
    orders: [
      "下一程，",
      "准时",
      "出发。",
      "跟进跨境订单，查询演示运费，并确认配送任务。",
    ],
    support: [
      "贴近客户，",
      "听见",
      "需求。",
      "查询政策、回顾评论并准备客服回复。",
    ],
    marketing: [
      "跨越市场，",
      "说好",
      "产品。",
      "根据商品资料生成多语言推广草稿。",
    ],
    assistant: [
      "一个指令，",
      "连接",
      "全程。",
      "让多个助手协作处理跨境电商任务。",
    ],
    activity: [
      "每一步，",
      "都有",
      "回响。",
      "回看本次会话的作业结果与协作记录，刷新页面也能继续查看。",
    ],
  };
  $("#page-title").replaceChildren(
    document.createTextNode(titles[tab][0]),
    create("br"),
    document.createTextNode(titles[tab][1]),
    create("span", "", titles[tab][2]),
  );
  $("#page-description").textContent = titles[tab][3];
  $(".hero").hidden = independent;
  $(".metrics").hidden = independent;
  $("#module-launcher").hidden = !["overview", "assistant"].includes(tab);
  $(".launcher-assistant").hidden = tab === "assistant";
  $(".hero-copy").hidden = tab === "assistant";
  $(".hero").classList.toggle("ai-first", tab === "assistant");
  $(".assistant-panel").hidden = tab !== "assistant";
  $(".main-grid").hidden = ["support", "marketing"].includes(tab);
  if (!independent) window.borderMap?.resize();
  $("#scenario-section").hidden = tab !== "assistant";
  $(".data-panel").hidden = ![
    "overview",
    "products",
    "orders",
    "assistant",
  ].includes(tab);
  $("#activity-panel").hidden = !["overview", "activity", "assistant"].includes(
    tab,
  );
  $("#table-filter").hidden = !["products", "orders"].includes(tab);
  $("#table-market").value = market;
  document.querySelector(".data-tabs").hidden = independent;
  $("#module-workspace").hidden = !independent;
  if (independent) window.borderModules?.open(tab);
  if (["products", "orders"].includes(tab)) {
    dataTab = tab;
    renderTable();
  }
}
function navigate(tab) {
  const hash = "#" + tab;
  if (location.hash !== hash) window.history.pushState(null, "", hash);
  showTab(tab);
  window.scrollTo(0, 0);
}
document
  .querySelectorAll("[data-tab]")
  .forEach((button) =>
    button.addEventListener("click", () => navigate(button.dataset.tab)),
  );
document.querySelectorAll("#module-launcher a[href^='#']").forEach((link) => {
  link.addEventListener("click", (event) => {
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    navigate(link.hash.slice(1));
  });
});
function routeFromHash() {
  const requested = location.hash.slice(1);
  const valid = Array.from(document.querySelectorAll("[data-tab]")).some(
    (button) => button.dataset.tab === requested,
  );
  showTab(valid ? requested : "assistant");
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", routeFromHash);
document.addEventListener("DOMContentLoaded", routeFromHash);
$("#new-session").addEventListener("click", () => {
  sessionId = crypto.randomUUID();
  sessionStorage.setItem("border-session", sessionId);
  $("#timeline").replaceChildren();
  $("#history").replaceChildren();
  $("#proposals").replaceChildren();
  $("#answer-wrap").hidden = true;
  $("#activity-empty").hidden = false;
  $("#message").value = "";
  window.borderModules?.reset();
  showStatus("新会话已创建，商品和市场记忆已重置。");
});
$("#refresh").addEventListener("click", refresh);
$("#logout-form").addEventListener("submit", () => {
  sessionStorage.removeItem("border-session");
});
const resetDialog = $("#reset-dialog");
const resetError = $("#reset-error");
const resetNotice = $("#reset-notice");
const cancelReset = $("#cancel-reset");
const confirmReset = $("#confirm-reset");

function showResetNotice(message) {
  resetNotice.hidden = false;
  resetNotice.textContent = message;
}

if (sessionStorage.getItem("border-demo-reset")) {
  sessionStorage.removeItem("border-demo-reset");
  showResetNotice("演示数据已重置，库存和订单已恢复到初始状态。");
}

$("#reset-demo").addEventListener("click", () => {
  if (busy) {
    showResetNotice("请等当前任务结束后再重置。");
    return;
  }
  resetNotice.hidden = true;
  resetError.hidden = true;
  resetDialog.showModal();
});
cancelReset.addEventListener("click", () => resetDialog.close());
resetDialog.addEventListener("cancel", (event) => {
  if (confirmReset.disabled) event.preventDefault();
});
$("#reset-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  resetError.hidden = true;
  busy = cancelReset.disabled = confirmReset.disabled = true;
  confirmReset.textContent = "正在重置…";
  try {
    await api("/api/demo/reset", { method: "POST" });
    sessionStorage.removeItem("border-session");
    sessionStorage.setItem("border-demo-reset", "1");
    window.location.reload();
  } catch (error) {
    resetError.hidden = false;
    resetError.textContent = error.message;
    busy = cancelReset.disabled = confirmReset.disabled = false;
    confirmReset.textContent = "确认重置";
    confirmReset.focus();
  }
});

(async () => {
  try {
    const health = await (await api("/api/health")).json();
    $("#connection").textContent = "本地服务已连接";
    if (health.model === "configured")
      $("#mode-label").textContent =
        `${health.model_name || "模型"} · ${health.model_status === "ready" ? "已连通" : "已配置，等待任务验证"}`;
    if (health.temporary_data) {
      $(".environment-note").replaceChildren(
        create("span", "demo-tag", "在线演示"),
        document.createTextNode("休眠或重启后数据重置 · 仅演示数据"),
      );
      $(".utility-edition").textContent = "在线演示 · 模块版 2";
    }
    const user = await (await api("/api/auth/me")).json();
    $("#logout-form").hidden = !user.login_required;
    await Promise.all([refresh(), loadProposals(), loadHistory()]);
    $("#reset-demo").hidden = !health.demo_reset;
  } catch (error) {
    $("#connection").textContent = "连接失败";
    showStatus(error.message, true);
  }
})();
