const state = {
  data: null,
  filters: {
    unit: "Todos",
    status: "Todos",
    priority: "Todos",
    flag: "Todos",
  },
  coverageMode: "unit-specialty",
};

const statusOrder = [
  "1. Em Análise - Unidade",
  "2. Prospecção",
  "3. Em Negociação",
  "4. Processo de Cadastro",
  "5. Credenciado",
  "6 . Recusado",
  "7. Demanda Encerrada",
];

const filterMeta = {
  unit: { label: "Unidade", trigger: "unitTrigger", menu: "unitMenu" },
  status: { label: "Status", trigger: "statusTrigger", menu: "statusMenu" },
  priority: { label: "Prioridade", trigger: "priorityTrigger", menu: "priorityMenu" },
  flag: { label: "Bandeira", trigger: "flagTrigger", menu: "flagMenu" },
};

const els = {
  refresh: document.querySelector("#refreshBtn"),
  lastUpdate: document.querySelector("#lastUpdate"),
  kpis: document.querySelector("#kpis"),
  insights: document.querySelector("#insights"),
  funnelChart: document.querySelector("#funnelChart"),
  flagChart: document.querySelector("#flagChart"),
  demandChart: document.querySelector("#demandChart"),
  sourceChart: document.querySelector("#sourceChart"),
  monthChart: document.querySelector("#monthChart"),
  coverageTable: document.querySelector("#coverageTable"),
  activeFilterChips: document.querySelector("#activeFilterChips"),
  clearFilters: document.querySelector("#clearFilters"),
  healthScore: document.querySelector("#healthScore"),
  healthLabel: document.querySelector("#healthLabel"),
  heroMascot: document.querySelector("#heroMascot"),
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const lowerWords = new Set(["a", "as", "ao", "aos", "de", "da", "das", "do", "dos", "e", "em", "na", "nas", "no", "nos", "para", "por", "com", "sem"]);
const preserveWords = new Set(["AS", "CRM", "CRO", "RedFlag", "GreenFlag"]);

function titleCasePt(value) {
  return String(value ?? "")
    .split(/(\s+|[-/])/)
    .map((part, index) => {
      if (!part.trim() || part === "-" || part === "/") return part;
      if (preserveWords.has(part)) return part;
      const lower = part.toLocaleLowerCase("pt-BR");
      if (index > 0 && lowerWords.has(lower)) return lower;
      return lower.charAt(0).toLocaleUpperCase("pt-BR") + lower.slice(1);
    })
    .join("");
}

function uniq(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), "pt-BR"));
}

function pct(part, total) {
  return total ? Number(((part / total) * 100).toFixed(1)) : 0;
}

function formatDate(value) {
  if (!value) return "Sem Data";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(new Date(`${value}T00:00:00`));
}

function countBy(rows, key, order) {
  const counts = new Map();
  rows.forEach((row) => {
    const value = row[key] || "Sem Informação";
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  const labels = order || [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a));
  return labels.filter((label) => counts.has(label)).map((label) => ({ label, value: counts.get(label) }));
}

function countByMonth(rows) {
  const counts = new Map();
  rows.forEach((row) => {
    if (!row.dataContato) return;
    const month = row.dataContato.slice(0, 7);
    counts.set(month, (counts.get(month) || 0) + 1);
  });
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, value]) => ({ label, value }));
}

function getFiltered() {
  const pros = state.data.records.profissionais.filter((row) => {
    const byUnit = state.filters.unit === "Todos" || row.unidade === state.filters.unit;
    const byStatus = state.filters.status === "Todos" || row.status === state.filters.status;
    const byPriority = state.filters.priority === "Todos" || String(row.prioridade) === state.filters.priority;
    return byUnit && byStatus && byPriority;
  });

  const demandas = state.data.records.demandas.filter((row) => {
    const byUnit = state.filters.unit === "Todos" || row.unidade === state.filters.unit;
    const byPriority = state.filters.priority === "Todos" || String(row.prioridade) === state.filters.priority;
    const byFlag = state.filters.flag === "Todos" || row.flag === state.filters.flag;
    return byUnit && byPriority && byFlag;
  });

  return { pros, demandas };
}

function deriveMetrics(pros, demandas) {
  const cred = pros.filter((row) => row.status === "5. Credenciado").length;
  const recusados = pros.filter((row) => row.status === "6 . Recusado").length;
  const encerrados = pros.filter((row) => row.status === "7. Demanda Encerrada").length;
  const abertas = demandas.filter((row) => !["Credenciado", "Demanda Encerrada", "Credenciado pela Unidade"].includes(row.situacao)).length;
  const red = demandas.filter((row) => row.flag === "RedFlag").length;
  const green = demandas.filter((row) => row.flag === "GreenFlag").length;
  const dates = pros
    .map((row) => row.dataContato)
    .filter(Boolean)
    .map((value) => Math.max(0, (new Date("2026-08-12T00:00:00") - new Date(`${value}T00:00:00`)) / 86400000));
  const avgDays = dates.length ? dates.reduce((sum, value) => sum + value, 0) / dates.length : 0;
  const active = Math.max(pros.length - recusados - encerrados, 0);
  const taxaCred = pct(cred, pros.length);
  const taxaRecusa = pct(recusados, pros.length);
  const greenShare = pct(green, demandas.length);
  const openShare = pct(abertas, demandas.length);
  const health = Math.max(
    0,
    Math.min(100, Math.round(taxaCred * 4 + greenShare * 0.35 + (100 - taxaRecusa) * 0.28 + (100 - openShare) * 0.15))
  );

  return {
    demandas: demandas.length,
    abertas,
    red,
    green,
    pros: pros.length,
    ativo: active,
    cred,
    recusados,
    taxaCred,
    taxaRecusa,
    greenShare,
    avgDays: avgDays.toFixed(1),
    health,
  };
}

function renderKpis(metrics) {
  const cards = [
    ["Demandas", metrics.demandas, `${metrics.abertas} Abertas`],
    ["RedFlags", metrics.red, `${pct(metrics.red, metrics.demandas)}% da Demanda Filtrada`],
    ["Profissionais", metrics.pros, `${metrics.ativo} em Pipeline Ativo`],
    ["Credenciados", metrics.cred, `${metrics.taxaCred}% de Conversão`],
    ["Recusas", metrics.recusados, `${metrics.taxaRecusa}% de Perda`],
    ["Tempo Médio", metrics.avgDays, "Dias Desde o 1º Contato"],
  ];

  els.kpis.innerHTML = cards
    .map(([label, value, note]) => `<article class="kpi"><span>${label}</span><strong>${value}</strong><small>${note}</small></article>`)
    .join("");
}

function mascotForHealth(score) {
  if (score >= 72) return ["./assets/mascot-happy-green.png", "Avançando para GreenFlag"];
  if (score >= 52) return ["./assets/mascot-happy-red.png", "Melhorando"];
  if (score >= 34) return ["./assets/mascot-worried-red.png", "Atenção"];
  return ["./assets/mascot-sad-red.png", "Crítico"];
}

function updateMascot(metrics) {
  const [src, label] = mascotForHealth(metrics.health);
  els.healthScore.textContent = metrics.health;
  els.healthLabel.textContent = label;
  if (!els.heroMascot.src.endsWith(src.replace("./", ""))) {
    els.heroMascot.classList.add("is-changing");
    setTimeout(() => {
      els.heroMascot.src = src;
      els.heroMascot.classList.remove("is-changing");
    }, 150);
  }
}

function renderInsights(metrics) {
  const redText = metrics.red ? `${metrics.red} Demanda(s) em RedFlag` : "Nenhuma Demanda RedFlag no Recorte";
  const conversionText = metrics.taxaCred >= 10 ? "o Credenciamento Está Ganhando Tração" : "a Conversão Ainda Precisa de Reforço";
  const top = [
    `O Recorte Filtrado Tem ${metrics.demandas} Demanda(s), com ${redText}.`,
    `A Taxa de Credenciamento Está em ${metrics.taxaCred}%: ${conversionText}.`,
    `A Recusa Representa ${metrics.taxaRecusa}% dos Profissionais Filtrados; Use Aquisição para Revisar Fontes com Maior Perda.`,
    `O Índice Visual do Mascote Está em ${metrics.health}/100 e Melhora Quando Há Mais GreenFlags, Mais Credenciados e Menos Recusas.`,
  ];
  els.insights.innerHTML = top.map((text) => `<li>${escapeHtml(text)}</li>`).join("");
}

function renderFunnel(pros) {
  const series = countBy(pros, "status", statusOrder);
  const total = Math.max(pros.length, 1);
  const max = Math.max(...series.map((row) => row.value), 1);
  els.funnelChart.innerHTML = series
    .map((row) => {
      const share = pct(row.value, total);
      const width = Math.max(5, (row.value / max) * 100);
      const statusColor = row.label.includes("Recusado") ? "#d9393c" : row.label.includes("Credenciado") ? "#168b62" : "#40adb8";
      const label = titleCasePt(row.label);
      return `<button class="funnel-step" type="button" data-status="${escapeHtml(row.label)}" title="Filtrar Por ${escapeHtml(label)}">
        <span>${escapeHtml(label)}</span>
        <strong>${row.value}</strong>
        <div class="mini-meter"><i style="width:${width}%;background:${statusColor}"></i></div>
        <span>${share}% do Funil</span>
      </button>`;
    })
    .join("");

  els.funnelChart.querySelectorAll(".funnel-step").forEach((button) => {
    button.addEventListener("click", () => {
      state.filters.status = button.dataset.status;
      setupFilters();
      renderAll();
    });
  });
}

function renderDonut(demandas) {
  const red = demandas.filter((row) => row.flag === "RedFlag").length;
  const green = demandas.filter((row) => row.flag === "GreenFlag").length;
  const total = Math.max(red + green, 1);
  const angle = (red / total) * 360;
  els.flagChart.innerHTML = `
    <div class="donut" style="--red-angle:${angle}deg" data-label="${pct(red, total)}% Red"></div>
    <div class="legend">
      <span><i class="dot" style="background:#d9393c"></i>RedFlag: ${red}</span>
      <span><i class="dot" style="background:#168b62"></i>GreenFlag: ${green}</span>
    </div>
    <div class="panel-metrics">
      <span>${pct(green, total)}% Green</span>
      <span>${red + green} Demandas com Bandeira</span>
    </div>`;
}

function renderRows(target, series, limit = 10, color = "default") {
  const rows = series.slice(0, limit);
  const max = Math.max(...rows.map((row) => row.value), 1);
  target.innerHTML = rows
    .map((row) => {
      const label = titleCasePt(row.label);
      const fill =
        color === "red" || row.label.includes("Recusado")
          ? "linear-gradient(90deg, #d9393c, #992121)"
          : row.label.includes("Credenciado")
            ? "linear-gradient(90deg, #40adb8, #168b62)"
            : "linear-gradient(90deg, #40adb8, #4bacc6)";
      return `<div class="dynamic-row" title="${escapeHtml(label)}: ${row.value}">
        <span class="dynamic-label">${escapeHtml(label)}</span>
        <span class="dynamic-track"><i class="dynamic-fill" style="width:${Math.max(4, (row.value / max) * 100)}%;background:${fill}"></i></span>
        <span class="dynamic-value">${row.value}</span>
      </div>`;
    })
    .join("");
}

function coverageKey(row, mode) {
  if (mode === "unit") return row.unidade || "Sem Unidade";
  if (mode === "specialty") return row.especialidade || row.area || "Sem Especialidade";
  const unit = row.unidade || "Sem Unidade";
  const specialty = row.especialidade || row.area || "Sem Especialidade";
  return `${unit} · ${specialty}`;
}

function coverageModeLabel(mode) {
  if (mode === "unit") return "Lacunas por Unidade";
  if (mode === "specialty") return "Lacunas por Especialidade";
  return "Lacunas por Unidade e Especialidade";
}

function renderCoverage(pros, demandas) {
  const mode = state.coverageMode;
  const map = new Map();
  demandas.forEach((row) => {
    const key = coverageKey(row, mode);
    const item = map.get(key) || { label: key, demanda: 0, credenciado: 0, pipeline: 0, recusado: 0 };
    item.demanda += 1;
    map.set(key, item);
  });
  pros.forEach((row) => {
    const key = coverageKey(row, mode);
    if (!map.has(key)) return;
    const item = map.get(key);
    if (row.status === "5. Credenciado") item.credenciado += 1;
    if (["2. Prospecção", "3. Em Negociação", "4. Processo de Cadastro", "5. Credenciado"].includes(row.status)) item.pipeline += 1;
    if (row.status === "6 . Recusado") item.recusado += 1;
  });
  const rows = [...map.values()]
    .map((row) => ({ ...row, lacuna: Math.max(row.demanda - row.credenciado, 0), cobertura: pct(row.credenciado, row.demanda) }))
    .sort((a, b) => b.lacuna - a.lacuna || b.pipeline - a.pipeline || a.label.localeCompare(b.label, "pt-BR"));
  const maxValue = Math.max(...rows.flatMap((row) => [row.demanda, row.credenciado, row.pipeline, row.recusado]), 1);
  const totalGap = rows.reduce((sum, row) => sum + row.lacuna, 0);
  const metrics = [
    { key: "demanda", label: "Demanda", id: "demand", className: "is-demand", color: "#40adb8", light: "#9de4e9", shadow: "#167b86" },
    { key: "credenciado", label: "Cred.", id: "credentialed", className: "is-credentialed", color: "#1b8464", light: "#7bd0b3", shadow: "#12634b" },
    { key: "pipeline", label: "Pipeline", id: "pipeline", className: "is-pipeline", color: "#93becb", light: "#d2ecf2", shadow: "#5c95a7" },
    { key: "recusado", label: "Recusas", id: "refused", className: "is-refused", color: "#a82623", light: "#ef817b", shadow: "#7d181a" },
  ];
  const chart = { left: 58, right: 18, top: 34, plotHeight: 245, labelTop: 312, height: 410, groupWidth: 112, barWidth: 14, barGap: 8 };
  const width = chart.left + chart.right + Math.max(rows.length, 1) * chart.groupWidth;
  const baseY = chart.top + chart.plotHeight;
  const tickStep = Math.max(1, Math.ceil(maxValue / 4));
  const ticks = Array.from(new Set([0, tickStep, tickStep * 2, tickStep * 3, maxValue].filter((value) => value <= maxValue)));
  const splitLabel = (label) => {
    const parts = label.includes(" · ") ? label.split(" · ") : label.split(/(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç])/).filter(Boolean);
    const first = parts[0] || label;
    const second = parts.slice(1).join(" ") || "";
    const trim = (text, size) => (text.length > size ? `${text.slice(0, size - 1)}…` : text);
    return [trim(first.trim(), 22), trim(second.trim(), 28)].filter(Boolean);
  };
  const defs = `
    <defs>
      <filter id="coverageShadow" x="-20%" y="-20%" width="150%" height="150%">
        <feDropShadow dx="4" dy="5" stdDeviation="2.2" flood-color="#17394f" flood-opacity="0.18"/>
      </filter>
      ${metrics
        .map((metric) => `<linearGradient id="coverage-${metric.id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${metric.light}"/>
          <stop offset="100%" stop-color="${metric.color}"/>
        </linearGradient>`)
        .join("")}
    </defs>`;
  const grid = ticks
    .map((tick) => {
      const y = baseY - (tick / maxValue) * chart.plotHeight;
      return `<g class="coverage-svg-tick">
        <line x1="${chart.left}" x2="${width - chart.right}" y1="${y}" y2="${y}"></line>
        <text x="${chart.left - 12}" y="${y + 4}">${tick}</text>
      </g>`;
    })
    .join("");
  const groups = rows
    .map((row, index) => {
      const x = chart.left + index * chart.groupWidth + 20;
      const label = titleCasePt(row.label);
      const labelLines = splitLabel(label);
      const bars = metrics
        .map((metric, metricIndex) => {
          const value = row[metric.key];
          const height = value > 0 ? Math.max(8, (value / maxValue) * chart.plotHeight) : 0;
          const barX = x + metricIndex * (chart.barWidth + chart.barGap);
          const barY = baseY - height;
          return `<g class="coverage-svg-bar ${metric.className}">
            <title>${escapeHtml(`${metric.label}: ${value} | ${label}`)}</title>
            <text x="${barX + chart.barWidth / 2}" y="${barY - 7}">${value}</text>
            <rect x="${barX}" y="${barY}" width="${chart.barWidth}" height="${height}" rx="3" fill="url(#coverage-${metric.id})" filter="url(#coverageShadow)"></rect>
            <polygon points="${barX + chart.barWidth},${barY} ${barX + chart.barWidth + 5},${barY + 5} ${barX + chart.barWidth + 5},${baseY + 5} ${barX + chart.barWidth},${baseY}" fill="${metric.shadow}" opacity="0.72"></polygon>
            <polygon points="${barX},${barY} ${barX + chart.barWidth},${barY} ${barX + chart.barWidth + 5},${barY + 5} ${barX + 5},${barY + 5}" fill="${metric.light}" opacity="0.86"></polygon>
          </g>`;
        })
        .join("");
      return `<g class="coverage-svg-group">
        ${bars}
        <line x1="${x - 8}" x2="${x + 78}" y1="${baseY + 12}" y2="${baseY + 12}"></line>
        <text class="coverage-svg-gap" x="${x + 35}" y="${baseY + 32}">${row.lacuna} Lacuna(s) · ${row.cobertura}%</text>
        ${labelLines.map((line, lineIndex) => `<text class="coverage-svg-label" x="${x + 35}" y="${chart.labelTop + lineIndex * 15}">${escapeHtml(line)}</text>`).join("")}
      </g>`;
    })
    .join("");

  els.coverageTable.innerHTML = `
    <div class="coverage-summary">
      <span>${escapeHtml(coverageModeLabel(mode))}</span>
      <span>${totalGap} Lacuna(s) no Recorte</span>
      <span>${rows.length} Item(ns) Exibidos</span>
      <span>Escala Máxima: ${maxValue}</span>
    </div>
    <div class="coverage-legend" aria-label="Legenda dos Indicadores">
      ${metrics.map((metric) => `<span class="${metric.className}">${metric.label}</span>`).join("")}
    </div>
    <div class="coverage-chart-scroll" aria-label="${escapeHtml(coverageModeLabel(mode))}" tabindex="0">
      <svg class="coverage-svg" viewBox="0 0 ${width} ${chart.height}" role="img" aria-label="Grafico de Barras Verticais de Cobertura">
        ${defs}
        <rect class="coverage-svg-bg" x="0" y="0" width="${width}" height="${chart.height}"></rect>
        ${grid}
        <line class="coverage-svg-axis" x1="${chart.left}" x2="${width - chart.right}" y1="${baseY}" y2="${baseY}"></line>
        <line class="coverage-svg-axis" x1="${chart.left}" x2="${chart.left}" y1="${chart.top}" y2="${baseY}"></line>
        ${groups}
      </svg>
    </div>`;

  document.querySelectorAll(".coverage-mode").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.coverageMode === mode);
    button.onclick = () => {
      state.coverageMode = button.dataset.coverageMode;
      renderCoverage(pros, demandas);
    };
  });
}

function renderRhythm(pros) {
  const series = countByMonth(pros);
  if (!series.length) {
    els.monthChart.innerHTML = `<div class="panel-metrics"><span>Sem Contatos Datados no Recorte</span></div>`;
    return;
  }
  const width = 520;
  const height = 220;
  const pad = 34;
  const max = Math.max(...series.map((row) => row.value), 1);
  const x = (idx) => (series.length === 1 ? width / 2 : pad + (idx / (series.length - 1)) * (width - pad * 2));
  const y = (value) => height - pad - (value / max) * (height - pad * 2);
  const points = series.map((row, idx) => [x(idx), y(row.value)]);
  const line = points.map(([px, py], idx) => `${idx === 0 ? "M" : "L"}${px},${py}`).join(" ");
  const area = `${line} L${points.at(-1)[0]},${height - pad} L${points[0][0]},${height - pad} Z`;

  els.monthChart.innerHTML = `
    <svg class="rhythm-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Contatos por mês">
      <line class="rhythm-axis" x1="${pad}" y1="${height - pad}" x2="${width - pad}" y2="${height - pad}"></line>
      <path class="rhythm-area" d="${area}"></path>
      <path class="rhythm-line" d="${line}"></path>
      ${series
        .map((row, idx) => {
          const px = x(idx);
          const py = y(row.value);
          return `<circle class="rhythm-point" cx="${px}" cy="${py}" r="5"><title>${row.label}: ${row.value}</title></circle>
            <text class="rhythm-label" x="${px}" y="${height - 10}" text-anchor="middle">${row.label.slice(5)}</text>
            <text class="rhythm-label" x="${px}" y="${py - 10}" text-anchor="middle">${row.value}</text>`;
        })
        .join("")}
    </svg>`;
}

function setupFilterControl(key, values) {
  const meta = filterMeta[key];
  const trigger = document.querySelector(`#${meta.trigger}`);
  const menu = document.querySelector(`#${meta.menu}`);
  const allValues = ["Todos", ...values];
  trigger.textContent = titleCasePt(state.filters[key]);
  menu.innerHTML = allValues
    .map(
      (value) =>
        `<button type="button" class="filter-option ${value === state.filters[key] ? "is-selected" : ""}" role="option" data-value="${escapeHtml(value)}">${escapeHtml(titleCasePt(value))}</button>`
    )
    .join("");

  trigger.onclick = () => {
    document.querySelectorAll(".filter-menu.is-open").forEach((openMenu) => {
      if (openMenu !== menu) openMenu.classList.remove("is-open");
    });
    document.querySelectorAll(".filter-trigger.is-open").forEach((openTrigger) => {
      if (openTrigger !== trigger) openTrigger.classList.remove("is-open");
    });
    trigger.classList.toggle("is-open");
    menu.classList.toggle("is-open");
  };

  menu.querySelectorAll(".filter-option").forEach((option) => {
    option.addEventListener("click", () => {
      state.filters[key] = option.dataset.value;
      menu.classList.remove("is-open");
      trigger.classList.remove("is-open");
      setupFilters();
      renderAll();
    });
  });
}

function setupFilters() {
  const units = uniq([
    ...state.data.records.profissionais.map((row) => row.unidade),
    ...state.data.records.demandas.map((row) => row.unidade),
  ]);
  setupFilterControl("unit", units);
  setupFilterControl("status", uniq(state.data.records.profissionais.map((row) => row.status)));
  setupFilterControl(
    "priority",
    uniq([
      ...state.data.records.profissionais.map((row) => String(row.prioridade || "")),
      ...state.data.records.demandas.map((row) => String(row.prioridade || "")),
    ])
  );
  setupFilterControl("flag", uniq(state.data.records.demandas.map((row) => row.flag)));
  renderFilterChips();
}

function renderFilterChips() {
  const active = Object.entries(state.filters).filter(([, value]) => value !== "Todos");
  els.activeFilterChips.innerHTML = active.length
    ? active.map(([key, value]) => `<span class="filter-chip">${filterMeta[key].label}: ${escapeHtml(titleCasePt(value))}</span>`).join("")
    : `<span class="filter-chip">Todos os Dados</span>`;
}

function renderAll() {
  const { pros, demandas } = getFiltered();
  const metrics = deriveMetrics(pros, demandas);
  renderKpis(metrics);
  renderInsights(metrics);
  updateMascot(metrics);
  renderFunnel(pros);
  renderDonut(demandas);
  renderRows(els.demandChart, countBy(demandas, "situacao"), 8);
  renderCoverage(pros, demandas);
  renderRows(
    els.sourceChart,
    countBy(pros, "fonte").map((row) => ({ ...row, label: row.label.replace("Base de ", "Base ") })),
    10
  );
  renderRhythm(pros);
  renderFilterChips();
}

async function loadData(showFeedback = false) {
  if (showFeedback) {
    els.refresh.disabled = true;
    els.refresh.textContent = "Atualizando...";
  }
  try {
    const response = await fetch(`./data.json?ts=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.data = await response.json();
  } catch (error) {
    if (!window.__DASHBOARD_DATA__) throw error;
    state.data = window.__DASHBOARD_DATA__;
  }
  setupFilters();
  renderAll();
  els.lastUpdate.textContent = `Dados Atualizados em ${formatDate(state.data.referenceDate)}. Fim da Consultoria: ${formatDate(state.data.metrics.finalConsultoria)}.`;
  els.refresh.disabled = false;
  els.refresh.textContent = "Atualizar Dashboard";
}

els.refresh.addEventListener("click", () => loadData(true));
els.clearFilters.addEventListener("click", () => {
  state.filters = { unit: "Todos", status: "Todos", priority: "Todos", flag: "Todos" };
  setupFilters();
  renderAll();
});
document.addEventListener("click", (event) => {
  if (event.target.closest(".filter-control")) return;
  document.querySelectorAll(".filter-menu.is-open").forEach((menu) => menu.classList.remove("is-open"));
  document.querySelectorAll(".filter-trigger.is-open").forEach((trigger) => trigger.classList.remove("is-open"));
});

loadData().catch((error) => {
  els.lastUpdate.textContent = "Não Foi Possível Carregar data.json.";
  console.error(error);
});



