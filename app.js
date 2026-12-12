"use strict";

const get = id => document.getElementById(id);
const canvas = get("scene");
const ctx = canvas.getContext("2d");
const palette = [[191, 207, 213], [225, 157, 115], [141, 156, 177], [161, 147, 165]];
const initialAngle = {azimuth: -.43, tilt: .78};
const parameterLabels = {
  height: ["高度 (mm)", 200, 1000], pitch: ["俯角 (°)", 5, 89],
  fov: ["水平视场 (°)", 10, 140], offset: ["纵向 Y (mm)", -850, 30],
  camera_x: ["横向 X (mm)", -300, 300], near: ["近限 (mm)", 1, 1500],
  far: ["远限 (mm)", 2, 2200], spacing: ["间距 (mm)", 50, 400],
  stagger: ["错位 (mm)", -130, 130], turn: ["旋转 (°)", -25, 25]
};
let setup, result, customLast;
let mode = "mesh", azimuth = initialAngle.azimuth, tilt = initialAngle.tilt;
let generation = 0, reportGeneration = 0, reportURLs = [], dragPoint;
let running = false;
let focus = null, modelFaces = [];

function element(tag, content) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  return node;
}

function table(headers, rows) {
  const node = element("table");
  const heading = node.createTHead().insertRow();
  headers.forEach(label => heading.append(element("th", label)));
  const body = node.createTBody();
  rows.forEach(entry => {
    const values = Array.isArray(entry) ? entry : entry.values;
    const row = body.insertRow();
    if (entry.kind) row.dataset.kind = entry.kind;
    values.forEach(value => row.append(element("td", value ?? "—")));
  });
  return node;
}

async function api(path, data) {
  const response = await fetch(path, data === undefined ? {} : {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(data)
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "请求失败");
  return payload;
}

function loadPreset() {
  Object.entries(setup.presets[get("preset").value]).forEach(([key, value]) => {
    get("config").elements[key].value = value;
  });
}

async function run() {
  if (!get("config").reportValidity()) return;
  const id = ++generation;
  const config = Object.fromEntries(Array.from(new FormData(get("config")), ([k, v]) => [k, Number(v)]));
  const button = get("config").querySelector("button");
  const preset = get("preset");
  const presetMatches = Object.entries(setup.presets[preset.value]).every(([key, value]) => config[key] === value);
  const scenarioName = presetMatches ? preset.selectedOptions[0].textContent : "自定义配置";
  button.disabled = true;
  running = true;
  clearFocus();
  paint();
  get("decisionActions").replaceChildren();
  renderDecision("busy", "正在扫描", "正在计算各分区覆盖和测量可用性。");
  get("status").dataset.tone = "";
  get("status").textContent = "正在计算扫描覆盖和尺寸…";
  try {
    const data = await api("/api/scan", {config, profile: get("profile").value, custom: customLast});
    if (id !== generation) return;
    result = data;
    modelFaces = prepareFaces(data);
    const scenarios = get("scenarios").querySelectorAll("button[data-preset]");
    scenarios.forEach(item => item.setAttribute("aria-pressed", presetMatches && item.dataset.preset === preset.value));
    running = false;
    get("sceneTag").textContent = scenarioName;
    get("status").dataset.tone = result.placement ? "warning" : "";
    get("status").textContent = result.placement ||
      result.points.length.toLocaleString() + " 个足部采样点";
    renderResults();
    paint();
  } catch (error) {
    if (id === generation) {
      get("status").dataset.tone = "warning";
      get("status").textContent = "扫描失败。 " + error.message;
      get("decisionActions").replaceChildren();
      renderDecision("rescan", "扫描失败", result ? "结果区仍显示上一次成功扫描。" : "检查参数后重新运行。");
    }
  } finally {
    if (id === generation) {
      running = false;
      button.disabled = false;
    }
  }
}

function projector(width, height) {
  const c = Math.cos(azimuth), s = Math.sin(azimuth);
  const st = Math.sin(tilt), ct = Math.cos(tilt);
  const scale = Math.min(width / 550, height / 490) * (focus ? 1.1 : 1);
  const cameraSpace = ([x, y, z]) => {
    const rotated = s * x + c * y;
    return [c * x - s * y, rotated * st - z * ct, rotated * ct + z * st];
  };
  const center = focus ? cameraSpace(focus.points[0].position) : [0, 0];
  return position => {
    const [x, y, z] = cameraSpace(position);
    return [width * .5 + (x - center[0] * .53) * scale,
      height * .54 + (y - center[1] * .53) * scale, z];
  };
}

function path(context, polygon) {
  context.beginPath();
  polygon.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
}

function fitCanvas(target, context) {
  const width = target.clientWidth, height = target.clientHeight;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  if (target.width !== Math.round(width * density)) target.width = Math.round(width * density);
  if (target.height !== Math.round(height * density)) target.height = Math.round(height * density);
  context.setTransform(density, 0, 0, density, 0, 0);
  return {width, height};
}

function depthColour(fraction) {
  const value = Math.max(0, Math.min(1, fraction));
  return [70 + value * 136, 225 - value * 105, 195 + value * 33];
}

function paintDepth(width, height) {
  const layer = document.createElement("canvas");
  layer.width = result.depth[0].length;
  layer.height = result.depth.length;
  const depthContext = layer.getContext("2d");
  const image = depthContext.createImageData(layer.width, layer.height);
  const span = result.config.far - result.config.near;
  result.depth.flat().forEach((value, index) => {
    const colour = value ? depthColour((value - result.config.near) / span) : [27, 36, 39];
    image.data.set([...colour, 255], index * 4);
  });
  depthContext.putImageData(image, 0, 0);
  const scale = Math.min((width - 34) / layer.width, (height - 85) / layer.height);
  const viewWidth = layer.width * scale, viewHeight = layer.height * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layer, (width - viewWidth) / 2, 36, viewWidth, viewHeight);
  const rampWidth = Math.min(150, width * .35), left = width - rampWidth - 15, top = height - 30;
  const ramp = ctx.createLinearGradient(left, 0, left + rampWidth, 0);
  [0, 1].forEach(stop => ramp.addColorStop(stop, "rgb(" + depthColour(stop).join(",") + ")"));
  ctx.fillStyle = ramp;
  ctx.fillRect(left, top, rampWidth, 5);
  ctx.fillStyle = "#3e4948";
  ctx.font = "11px Consolas, monospace";
  ctx.fillText(result.config.near + " mm", left, top + 18);
  ctx.textAlign = "right";
  ctx.fillText(result.config.far + " mm", left + rampWidth, top + 18);
  ctx.textAlign = "left";
}

function prepareFaces(data) {
  const light = [-0.36, -0.46, 0.81];
  return data.faces.map((indices, index) => {
    const [a, b, c] = indices.map(i => data.vertices[i]);
    const u = b.map((value, i) => value - a[i]), v = c.map((value, i) => value - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const intensity = n.reduce((sum, value, i) => sum + value * light[i], 0) / (Math.hypot(...n) || 1);
    return {indices, index, tone: .69 + .31 * Math.max(0, intensity),
      center: a.map((value, i) => (value + b[i] + c[i]) / 3)};
  });
}

function showDefectPins(project) {
  if (!focus || mode !== "mesh") return;
  ctx.save();
  for (const marker of focus.points) {
    const [x, y] = project(marker.position);
    ctx.strokeStyle = "#fcfbf7";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(x,y,11,0,Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#963c1d";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x,y,4,0,Math.PI * 2);
    ctx.fillStyle = "#a34322";
    ctx.fill();
  }
  ctx.restore();
}

function paint() {
  const {width, height} = fitCanvas(canvas, ctx);
  if (!width || !height) return;
  const background = ctx.createLinearGradient(0, 0, width, height);
  background.addColorStop(0, "#eff1ef");
  background.addColorStop(1, "#c8d0d1");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  if (mode === "depth" && result) return paintDepth(width, height);

  const project = projector(width, height);
  const trace = points => path(ctx, points.map(project));
  const line = (points, color, thickness = 1) => {
    trace(points);
    ctx.lineWidth = thickness;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  const platform = [[-225,-225,0],[225,-225,0],[225,225,0],[-225,225,0]];
  const lower = platform.map(([x,y]) => [x,y,-12]);
  ctx.save();
  ctx.shadowColor = "#283b4e41";
  ctx.shadowBlur = 23;
  ctx.shadowOffsetY = 15;
  trace(lower);
  ctx.closePath();
  ctx.fillStyle = "#748188";
  ctx.fill();
  ctx.restore();
  for (let i = 0; i < platform.length; i++) {
    const next = (i + 1) % platform.length;
    trace([platform[i], platform[next], lower[next], lower[i]]);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? "#a3adaf" : "#aab4b5";
    ctx.fill();
  }
  trace(platform);
  ctx.closePath();
  ctx.fillStyle = "#e5eae8";
  ctx.fill();
  for (let k = -225; k <= 225; k += 25) {
    const grid = k === 0 ? "#a0aba9" : "#c5ceca";
    line([[k,-225,0],[k,225,0]],grid,.65);
    line([[-225,k,0],[225,k,0]],grid,.65);
  }
  line([...platform, platform[0]], "#f7f9f7", 1.1);
  if (!result) return;

  if (mode === "points") {
    ctx.fillStyle = "#265b55";
    for (const point of result.points) {
      const [x,y] = project(point);
      ctx.fillRect(x,y,1.8,1.8);
    }
  } else {
    const vertices = result.vertices.map(project);
    const ordered = modelFaces.map(face => {
      const points = face.indices.map(i => vertices[i]);
      return {...face, points, depth: points.reduce((sum, p) => sum + p[2], 0)};
    }).sort((a,b) => a.depth - b.depth);
    const foot = focus ? result.feet.find(entry => entry.side === focus.side) : null;
    for (const face of ordered) {
      const {points,index,tone,center} = face;
      const status = result.status[index];
      const sideMatches = foot && index >= foot.face_start && index < foot.face_start + foot.face_count;
      const highlighted = sideMatches && status !== 0 && focus.points.some(({position}) =>
        Math.hypot(center[0] - position[0], center[1] - position[1], center[2] - position[2]) < 38);
      const color = highlighted ? [246,145,91] : palette[status];
      const patterned = highlighted ? Math.max(.88, tone) : tone;
      path(ctx, points);
      ctx.closePath();
      ctx.fillStyle = "rgb(" + color.map(channel => Math.round(channel * patterned)).join(",") + ")";
      ctx.fill();
      // A matching fine stroke seals sub-pixel seams between facets.
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = .6;
      ctx.stroke();
    }
  }
  const left = project([-225,248,0]), right = project([225,248,0]);
  ctx.strokeStyle = "#778381";
  ctx.lineWidth = 1;
  path(ctx,[left,right]);
  ctx.stroke();
  for (const [x,y] of [left,right]) {
    path(ctx,[[x,y-3],[x,y+3]]);
    ctx.stroke();
  }
  const [cx,cy] = project([0,271,0]);
  ctx.fillStyle = "#4e5958";
  ctx.font = "11px Consolas, monospace";
  ctx.textAlign = "center";
  ctx.fillText("450 mm",cx,cy + 3);
  ctx.textAlign = "left";
  showDefectPins(project);
}

function activeFoot() {
  return result.feet.find(foot => foot.side === get("side").value);
}

function renderDecision(state, headline, description) {
  const decision = get("scanDecision");
  decision.dataset.state = state;
  decision.replaceChildren(element("strong", headline), element("p", description));
}

function clearFocus() {
  if (focus) {
    azimuth = initialAngle.azimuth;
    tilt = initialAngle.tilt;
  }
  focus = null;
  get("focusLabel").hidden = true;
  get("sceneWrap").removeAttribute("data-focus");
  get("decisionActions").querySelectorAll(".locate").forEach(button => button.setAttribute("aria-pressed", "false"));
}

function locateIssue(key) {
  const foot = activeFoot();
  const points = foot.missing_points[key];
  if (!points || !points.length) return;
  const sideName = foot.side === "L" ? "左脚" : "右脚";
  const metric = setup.knowledge.metrics[key].label;
  if (focus && focus.side === foot.side && focus.key === key) {
    clearFocus();
    paint();
    return;
  }
  focus = {side: foot.side, key, points};
  azimuth = foot.side === "R" ? .42 : -.42;
  tilt = 1.12;
  get("sceneWrap").dataset.focus = foot.side + "-" + key;
  const label = get("focusLabel");
  label.textContent = sideName + metric + " · " + points.length + " 处采样不足";
  if (["ball","heel","instep"].includes(key)) {
    get("section").value = key;
    drawSection();
  }
  get("decisionActions").querySelectorAll(".locate").forEach(button =>
    button.setAttribute("aria-pressed", button.dataset.issue === key));
  setView("mesh");
  get("sceneWrap").scrollIntoView({block:"nearest",inline:"nearest"});
}

function renderDecisionActions(foot) {
  const container = get("decisionActions");
  if (!foot.pause.length) {
    const link = element("a", "查看鞋楦适配");
    link.className = "primary";
    link.href = "#fitting";
    container.replaceChildren(link);
    return;
  }
  const actions = [];
  const metrics = setup.knowledge.metrics;
  for (const key of Object.keys(metrics)) {
    if (!metrics[key].required || !foot.missing_points[key]?.length) continue;
    const target = key === "ball" ? "前掌缺失" : metrics[key].label + "缺失";
    const button = element("button", "定位" + target);
    button.type = "button";
    button.className = "locate";
    button.dataset.issue = key;
    button.setAttribute("aria-pressed", focus?.key === key);
    button.addEventListener("click", () => locateIssue(key));
    actions.push(button);
  }
  if (Object.entries(setup.presets.baseline).every(([key, value]) => result.config[key] === value)) {
    const retry = element("button", "应用站位方案并复扫");
    retry.type = "button";
    retry.addEventListener("click", () => selectPreset("stance"));
    actions.push(retry);
  }
  container.replaceChildren(...actions);
}

function coverageRow(region) {
  const row = element("div"), value = element("div"), track = element("div");
  value.className = "coverage-value";
  track.className = "coverage-track";
  track.setAttribute("aria-hidden", "true");
  value.append(element("span", region.name),
    element("strong", region.visible === null ? "—" : region.visible.toFixed(1) + "%"));
  const total = region.area.reduce((sum, area) => sum + area, 0);
  if (total) {
    track.append(...region.area.map(area => {
      const piece = element("span");
      piece.style.width = (100 * area / total) + "%";
      return piece;
    }));
    const explanations = ["可见", "遮挡", "视场外", "工作距离外"];
    row.title = region.area.map((area, i) => explanations[i] + " " + (100 * area / total).toFixed(1) + "%").join("，");
  }
  row.append(value, track);
  return row;
}

function renderResults() {
  const label = get("side").selectedOptions[0].textContent;
  get("analysisSide").textContent = label;
  if (!result) return;
  const foot = activeFoot();
  const preferred = foot.pause.length ? null : foot.candidates.find(c => c.score !== null);
  if (!running) {
    if (foot.pause.length) renderDecision("rescan", "需复扫", foot.pause.join("、") + "的关键位置缺失。");
    else renderDecision("ready", "可比较鞋楦", preferred ? "当前首选为" + preferred.name + "。" : "已取得必需的测量项。");
    renderDecisionActions(foot);
  }
  get("coverage").replaceChildren(...foot.coverage.map(coverageRow));
  const metrics = Object.entries(foot.metrics).map(([key, m]) => ({
    values: [setup.knowledge.metrics[key].label, m.reference, m.scan ?? "数据不足", m.error],
    kind: m.scan === null ? "missing" : ""
  }));
  get("metrics").replaceChildren(table(["测量项", "完整足模", "模拟扫描", "偏差"], metrics));
  const reference = foot.candidates.filter(c => c.reference_score !== null)
    .sort((a, b) => a.reference_score - b.reference_score || a.id.localeCompare(b.id))[0];
  const importedOtherSide = customLast && customLast.side !== foot.side ? " 导入楦仅用于其对应侧别。" : "";
  const notice = element("p");
  notice.className = "candidate-note";
  notice.append(element("strong", preferred ? "当前首选：" + preferred.name : "候选排序已暂停"),
    " · 完整足模首选：" + reference.name + "。" + importedOtherSide);
  const candidates = table(["候选鞋楦", "模拟差值分", "完整足模差值分"], foot.candidates.map(candidate => ({
    values: [candidate.name, candidate.score, candidate.reference_score],
    kind: candidate === preferred ? "preferred" : ""
  })));
  get("candidates").replaceChildren(notice, candidates);
  const select = get("candidate"), previous = select.value;
  select.replaceChildren(...foot.candidates.map(c => new Option(c.name, c.id)));
  if (foot.candidates.some(c => c.id === previous)) select.value = previous;
  drawSection();
}

function drawSection() {
  if (!result) return;
  const foot = activeFoot(), key = get("section").value;
  const candidate = foot.candidates.find(c => c.id === get("candidate").value);
  if (!candidate) return;
  const target = get("sectionPlot");
  const plot = target.getContext("2d");
  const {width, height} = fitCanvas(target, plot);
  if (!width || !height) return;
  plot.clearRect(0, 0, width, height);
  const middle = width / 2, bottom = height - 28;
  const pointGroups = [foot.outlines[key].flat(), candidate.outlines[key].flat(), foot.observed[key]];
  let maxX = 60, maxZ = 80;
  for (const points of pointGroups) {
    for (const [x, z] of points) {
      maxX = Math.max(maxX, Math.abs(x));
      maxZ = Math.max(maxZ, z);
    }
  }
  const scale = Math.min((middle - 36) / maxX, (bottom - 22) / maxZ);
  const graphWidth = Math.min(middle - 14, Math.max(66 * scale, maxX * scale + 6));
  const position = ([x, z]) => [middle + x * scale, bottom - z * scale];
  const gridLine = (points, color) => {
    path(plot, points);
    plot.strokeStyle = color;
    plot.lineWidth = 1;
    plot.stroke();
  };
  plot.fillStyle = "#526879";
  plot.font = "11px Consolas, monospace";
  plot.textAlign = "right";
  for (let tick = 0; tick * scale <= bottom - 16; tick += 20) {
    const y = position([0,tick])[1];
    gridLine([[middle - graphWidth,y],[middle + graphWidth,y]], tick ? "#dae5ed" : "#97afbd");
    plot.fillText(tick, middle - graphWidth - 5, y + 3);
  }
  plot.textAlign = "center";
  for (let tick = Math.ceil(-graphWidth / scale / 20) * 20; tick <= graphWidth / scale; tick += 20) {
    const x = position([tick,0])[0];
    gridLine([[x,bottom],[x,16]], tick ? "#dae5ed" : "#aabbc6");
    plot.fillText(tick, x, bottom + 15);
  }
  plot.textAlign = "left";
  [[foot.outlines[key], "#2e6085"], [candidate.outlines[key], "#b76732"]].forEach(([segments, color]) => {
    plot.strokeStyle = color;
    plot.lineWidth = 2;
    segments.forEach(segment => {
      path(plot, segment.map(position));
      plot.stroke();
    });
  });
  plot.fillStyle = "#007d69";
  foot.observed[key].forEach(p => {
    const [x, y] = position(p);
    plot.fillRect(x - 1.5, y - 1.5, 3, 3);
  });
  plot.fillStyle = "#526879";
  plot.font = "11px Consolas, monospace";
  plot.fillText("mm", width - 28, height - 11);
  const details = Object.entries(candidate.parts).map(([k, p]) => [
    setup.knowledge.metrics[k].label, p.last, p.delta, p.score,
    setup.knowledge.metrics[k].required ? "计入" : "参考"
  ]);
  get("breakdown").replaceChildren(details.length
    ? table(["所选楦体指标","楦体 mm","楦 − 足 mm","分项差值分","排序用途"], details)
    : element("p", "当前扫描没有可比较的尺寸。"));
}

function showKnowledge() {
  const book = setup.knowledge;
  get("ruleSource").textContent = book.version + " · " + book.status + "。 " + book.source;
  const definitions = Object.values(book.metrics).map(m =>
    [m.label, m.foot, m.last, m.target + " / " + m.scale + " mm", m.required ? "必需" : "参考"]);
  const deferred = element("p", "围度 · " + book.deferred["围度"]);
  deferred.className = "note";
  const links = element("ul");
  [...book.references, ...book.assets].forEach(([name, description, url]) => {
    const row = element("li"), link = element("a", name);
    link.href = url;
    row.append(link, " · " + description);
    links.append(row);
  });
  const tableContainer = element("div");
  tableContainer.className = "table-scroll";
  tableContainer.append(table(["测量项","足部定义","鞋楦定义","目标差 / 归一尺度","候选排序"], definitions));
  get("knowledgeBody").replaceChildren(tableContainer, deferred, links);
}

function selectPreset(name) {
  get("preset").value = name;
  loadPreset();
  run();
}

function setView(next) {
  mode = next;
  get("view").querySelectorAll("button").forEach(button => button.setAttribute("aria-pressed", button.dataset.view === mode));
  get("legend").hidden = mode !== "mesh";
  get("stageTools").hidden = mode === "depth";
  get("focusLabel").hidden = !focus || mode !== "mesh";
  get("sceneHint").textContent = mode === "depth" ? "相机轴向深度" : "拖动旋转 · 方向键调整视角";
  canvas.classList.toggle("is-depth", mode === "depth");
  canvas.setAttribute("aria-label", mode === "depth" ? "模拟相机深度图" : "扫描三维视图。拖动或使用方向键旋转");
  paint();
}

function inputBindings() {
  get("config").addEventListener("submit", event => { event.preventDefault(); run(); });
  get("scenarios").addEventListener("click", event => {
    const button = event.target.closest("[data-preset]");
    if (button) selectPreset(button.dataset.preset);
  });
  get("profile").addEventListener("change", () => {
    reportGeneration++;
    clearReport();
    get("makeReport").disabled = false;
    run();
  });
  get("side").addEventListener("change", () => {
    clearFocus();
    renderResults();
    paint();
  });
  get("candidate").addEventListener("change", drawSection);
  get("section").addEventListener("change", drawSection);
  const resize = new ResizeObserver(entries => {
    for (const entry of entries) {
      if (entry.target === canvas) paint();
      else drawSection();
    }
  });
  resize.observe(canvas);
  resize.observe(get("sectionPlot"));
  get("view").addEventListener("click", event => {
    const button = event.target.closest("[data-view]");
    if (!button) return;
    setView(button.dataset.view);
  });
  get("topView").addEventListener("click", () => {
    azimuth = 0;
    tilt = Math.PI / 2;
    paint();
  });
  get("resetView").addEventListener("click", () => {
    clearFocus();
    azimuth = initialAngle.azimuth;
    tilt = initialAngle.tilt;
    paint();
  });
  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || mode === "depth") return;
    dragPoint = [event.clientX, event.clientY];
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
  });
  canvas.addEventListener("pointermove", event => {
    if (!dragPoint || !canvas.hasPointerCapture(event.pointerId) || mode === "depth") return;
    azimuth += (event.clientX - dragPoint[0]) * .008;
    tilt = Math.max(.15, Math.min(Math.PI / 2, tilt + (event.clientY - dragPoint[1]) * .008));
    dragPoint = [event.clientX, event.clientY];
    paint();
  });
  canvas.addEventListener("lostpointercapture", () => {
    dragPoint = null;
    canvas.classList.remove("is-dragging");
  });
  canvas.addEventListener("keydown", event => {
    const arrows = {ArrowLeft:[-.1,0], ArrowRight:[.1,0], ArrowUp:[0,-.1], ArrowDown:[0,.1]};
    if (!arrows[event.key] || mode === "depth") return;
    event.preventDefault();
    azimuth += arrows[event.key][0];
    tilt = Math.max(.15, Math.min(Math.PI / 2, tilt + arrows[event.key][1]));
    paint();
  });

  const clearReport = () => {
    reportURLs.forEach(URL.revokeObjectURL);
    reportURLs = [];
    get("reportLinks").replaceChildren();
  };
  get("makeReport").addEventListener("click", async () => {
    const id = ++reportGeneration;
    const button = get("makeReport"), container = get("reportLinks");
    button.disabled = true;
    clearReport();
    container.textContent = "正在比较三个预设…";
    try {
      const report = await api("/api/report", {profile: get("profile").value});
      if (id !== reportGeneration) return;
      container.replaceChildren(...["html", "csv"].map(ext => {
        const link = element("a", "下载 " + ext.toUpperCase());
        link.href = URL.createObjectURL(new Blob([report[ext]], {type: "text/" + ext + ";charset=utf-8"}));
        reportURLs.push(link.href);
        link.download = "duchan-comparison." + ext;
        return link;
      }));
    } catch (error) {
      if (id === reportGeneration) container.textContent = "报告生成失败。 " + error.message;
    } finally {
      if (id === reportGeneration) button.disabled = false;
    }
  });
  get("importForm").addEventListener("submit", async event => {
    event.preventDefault();
    const spec = Object.fromEntries(new FormData(event.target));
    const file = spec.file, output = get("importStatus");
    if (!file.size || file.size > 8000000) {
      output.textContent = "请选择小于 8 MB 的网格。";
      return;
    }
    const button = event.submitter;
    button.disabled = true;
    output.textContent = "正在读取楦体…";
    try {
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      delete spec.file;
      customLast = await api("/api/import", {...spec, name: file.name, data});
      output.textContent = "已导入 " + customLast.name + "。";
      get("side").value = customLast.side;
      get("removeLast").hidden = false;
      await run();
      get("candidate").value = "import";
      drawSection();
    } catch (error) {
      output.textContent = error.message || "读取失败。";
    } finally {
      button.disabled = false;
    }
  });
  get("removeLast").addEventListener("click", () => {
    customLast = null;
    get("importStatus").textContent = "已移除导入楦。";
    get("removeLast").hidden = true;
    run();
  });
}

function initNavigation() {
  const links = Array.from(document.querySelectorAll(".top nav a, .top-report"));
  const syncNavigation = () => {
    const current = location.hash || "#workspace";
    for (const link of links) {
      if (link.hash === current) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  };
  syncNavigation();
  window.addEventListener("hashchange", syncNavigation);
}



function fieldGroup(name, keys) {
  const fieldset = element("fieldset");
  fieldset.className = "parameter-group";
  const grid = element("div");
  grid.className = "field-grid";
  for (const key of keys) {
    const [title, min, max] = parameterLabels[key];
    const label = element("label", title);
    const input = element("input");
    Object.assign(input, {type:"number", name:key, min, max, step:"any", required:true});
    label.append(input);
    grid.append(label);
  }
  fieldset.append(element("legend", name), grid);
  return fieldset;
}

async function init() {
  initNavigation();
  paint();
  try {
    setup = await api("/api/setup");
    get("parameters").replaceChildren(
      fieldGroup("深度相机", ["height", "pitch", "fov", "offset", "camera_x", "near", "far"]),
      fieldGroup("双脚站位", ["spacing", "stagger", "turn"])
    );
    inputBindings();
    showKnowledge();
    loadPreset();
    await run();
  } catch (error) {
    get("status").textContent = "加载失败。 " + error.message;
    renderDecision("rescan", "加载失败", "刷新页面后重试。");
  }
}

init();
