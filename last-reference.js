"use strict";

{
  const panel = document.getElementById("last-reference");
  const size = document.getElementById("reference-size");
  const canvas = document.getElementById("reference-view");
  const link = document.getElementById("reference-download");
  const status = document.getElementById("reference-status");
  const ctx = canvas.getContext("2d");
  let vertices, angle = .28, drag = null, request = 0;

  function draw() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = "#edf0ee";
    ctx.fillRect(0, 0, width, height);
    if (!vertices) return;
    const scale = Math.min(width * .78, height * .8);
    const c = Math.cos(angle), s = Math.sin(angle);
    ctx.beginPath();
    vertices.forEach(([x, y, z], i) => {
      const u = width / 2 + (x * c - y * s) * scale;
      const v = height / 2 + ((x * s + y * c) * .42 - z * .88) * scale;
      if (i % 3 === 0) ctx.moveTo(u, v);
      else ctx.lineTo(u, v);
      if (i % 3 === 2) ctx.closePath();
    });
    ctx.strokeStyle = "#50646a85";
    ctx.lineWidth = .65;
    ctx.stroke();
  }

  async function load() {
    const id = ++request;
    link.href = "./models/openrun/OpenRun_" + size.value + "_LAST.stl";
    vertices = null;
    draw();
    status.textContent = "正在加载鞋楦…";
    try {
      const response = await fetch(link.href);
      if (!response.ok) throw Error("模型无法加载");
      const data = new DataView(await response.arrayBuffer());
      if (id !== request) return;
      const count = data.getUint32(80, true);
      if (!count || data.byteLength !== count * 50 + 84) throw Error("STL 文件不完整");
      const sampled = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      const stride = Math.ceil(count / 14000);
      for (let i = 0; i < count; i += stride) {
        for (let j = 0; j < 3; j++) {
          const offset = 96 + i * 50 + j * 12;
          sampled.push(lo.map((_, k) => {
            const n = data.getFloat32(offset + k * 4, true);
            lo[k] = Math.min(lo[k], n);
            hi[k] = Math.max(hi[k], n);
            return n;
          }));
        }
      }
      const axes = [0, 1, 2].sort((a, b) => (hi[b] - lo[b]) - (hi[a] - lo[a]));
      const span = hi[axes[0]] - lo[axes[0]];
      vertices = sampled.map(point => axes.map(k => (point[k] - (hi[k] + lo[k]) / 2) / span));
      status.textContent = "EU " + size.value + " · 原始网格 " + count.toLocaleString() + " 个三角面";
      draw();
    } catch (error) {
      if (id === request) status.textContent = "鞋楦预览加载失败。请重试或下载 STL。";
    }
  }

  panel.addEventListener("toggle", () => { if (panel.open && !vertices) load(); });
  size.addEventListener("change", load);
  new ResizeObserver(draw).observe(canvas);
  canvas.addEventListener("pointerdown", event => {
    drag = event.clientX;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (drag === null || !canvas.hasPointerCapture(event.pointerId)) return;
    angle += (event.clientX - drag) * .013;
    drag = event.clientX;
    draw();
  });
  canvas.addEventListener("lostpointercapture", () => { drag = null; });
  canvas.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    angle += event.key === "ArrowLeft" ? -.13 : .13;
    draw();
  });
}
