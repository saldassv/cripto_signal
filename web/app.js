// CriptoSeñal: una sola página con tres vistas (Señal, Agente, Modelo) y selector de moneda.
const DEMO = !API;
const MONEDAS = ["BNB", "BTC", "ETH"];
const MESES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const $ = id => document.getElementById(id);
const pct = (x, d = 1) => (x * 100).toFixed(d).replace(".", ",") + " %";
const pts = d => "+" + ((d.accuracy_prueba - d.linea_base_prueba) * 100).toFixed(1).replace(".", ",") + " pts";
const fecha = f => { const [a, m, d] = f.split("-").map(Number); return `${d} ${MESES[m - 1]} ${a}`; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

async function pedir(ruta, opciones = {}) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 90000);
  try {
    const r = await fetch(API + ruta, {...opciones, signal: ctrl.signal});
    const datos = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(typeof datos.detail === "string" ? datos.detail : "La API respondió con un error.");
    return datos;
  } finally { clearTimeout(t); }
}
const cache = {};
const obtener = (tipo, m) => cache[tipo + m] ||= (DEMO ? Promise.resolve((tipo === "senal" ? DEMO_SENAL : DEMO_MODELO)[m])
  : pedir(`/${tipo}?moneda=${m}`)).catch(e => { delete cache[tipo + m]; throw e; });

// Íconos propios en SVG (trazo de 2 px, 24 x 24).
const ICONOS = {
  pulso: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12l6-6"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  barras: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  calma: '<path d="M3 12h18"/><path d="M3 17h18" opacity=".45"/><path d="M3 7h18" opacity=".45"/>',
  ola: '<path d="M2 12c2.5-5 5-5 7.5 0s5 5 7.5 0 3.5-4 5-2"/><path d="M2 18c2.5-3 5-3 7.5 0s5 3 7.5 0" opacity=".45"/>',
  tiempo: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  diana: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  moneda: '<circle cx="12" cy="12" r="9"/><path d="M9 9.5c0-1.4 1.3-2 3-2s3 .8 3 2-1.3 1.7-3 2.2-3 1-3 2.3 1.3 2 3 2 3-.6 3-2M12 6v12"/>',
  sube: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  escudo: '<path d="M12 3l8 3v6c0 4.5-3.4 7.7-8 9-4.6-1.3-8-4.5-8-9V6z"/>',
  enviar: '<path d="M4 12l16-8-6 16-3-7z"/>',
  datos: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  cerebro: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 1v4M15 1v4M9 19v4M15 19v4M1 9h4M1 15h4M19 9h4M19 15h4"/><rect x="9" y="9" width="6" height="6"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  candado: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  x: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
};
const icono = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n] || ""}</svg>`;
const ponerIconos = (raiz = document) => raiz.querySelectorAll("i[data-icon]").forEach(e => e.innerHTML = icono(e.dataset.icon));

// ---------- Moneda ----------
let moneda = (() => {
  const q = new URLSearchParams(location.search).get("moneda");
  if (MONEDAS.includes(q)) return q;
  try { const g = localStorage.getItem("criptosenal-moneda"); if (MONEDAS.includes(g)) return g; } catch (e) {}
  return "BNB";
})();
function elegir(m) {
  moneda = m;
  try { localStorage.setItem("criptosenal-moneda", m); } catch (e) {}
  document.querySelectorAll(".monedas button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === m));
  pintarSenal(); pintarModelo();
  if (!historial.length) saludo();
}

// ---------- Vistas ----------
function mostrar() {
  const v = ["senal", "agente", "modelo"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "senal";
  document.querySelectorAll(".vista").forEach(s => s.hidden = s.id !== v);
  document.querySelectorAll("nav a").forEach(a => a.dataset.vista === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}

// ---------- Señal ----------
function pintarSenal() {
  const m = moneda;
  $("s-clase").textContent = "…";
  obtener("senal", m).then(s => {
    if (m !== moneda) return;
    const p = s.probabilidad_movido, mov = s.clase === "movido";
    document.querySelector(".hero").classList.toggle("movido", mov);
    $("s-icono").dataset.icon = mov ? "ola" : "calma"; ponerIconos($("s-icono").parentNode);
    $("s-fecha").textContent = `${m} · cierre del ${fecha(s.fecha_cierre)}`;
    $("s-clase").textContent = mov ? "Movido" : "Tranquilo";
    $("s-prob").textContent = `${pct(p, 0)} movido`;
    $("s-relleno").style.width = (p * 100) + "%";
    grafico(s.historia || []);
  }).catch(() => {
    if (m !== moneda) return;
    $("s-clase").textContent = "Sin datos";
    $("s-fecha").textContent = "La API no respondió. La primera visita del día puede tardar un minuto.";
  });
  obtener("modelo", m).then(d => {
    if (m !== moneda) return;
    $("s-acc").textContent = pct(d.accuracy_prueba); $("s-base").textContent = pct(d.linea_base_prueba); $("s-vent").textContent = pts(d);
  }).catch(() => {});
}

// Gráfico de 60 días: precio arriba, lo que dijo el modelo y lo que pasó abajo.
function grafico(h) {
  if (!h.length) { $("grafico").innerHTML = ""; return; }
  const W = 600, X0 = 58, ancho = (W - X0) / h.length, ALTO = 120, Y0 = 8;
  const cierres = h.map(d => d.cierre), lo = Math.min(...cierres), hi = Math.max(...cierres);
  const x = i => X0 + ancho * (i + .5), y = v => Y0 + ALTO - (v - lo) / (hi - lo || 1) * ALTO;
  const linea = h.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.cierre).toFixed(1)}`).join("");
  const area = `${linea}L${x(h.length - 1).toFixed(1)},${Y0 + ALTO}L${x(0).toFixed(1)},${Y0 + ALTO}Z`;
  const fmt = v => v >= 1000 ? Math.round(v).toLocaleString("es-CO") : v.toLocaleString("es-CO", {maximumFractionDigits: 2});
  const celda = (i, yy, clase) => `<rect class="${clase}" x="${(X0 + ancho * i + 1).toFixed(1)}" y="${yy}" width="${(ancho - 2).toFixed(1)}" height="12" rx="2"/>`;
  const filaModelo = h.map((d, i) => celda(i, 140, d.probabilidad_movido >= .5 ? "mov" : "tra")).join("");
  const filaReal = h.map((d, i) => celda(i, 160, d.real === null ? "nd" : d.real === "movido" ? "mov" : "tra")).join("");
  const fechas = [0, Math.floor(h.length / 2), h.length - 1].map(i =>
    `<text x="${x(i)}" y="190" text-anchor="${i ? (i === h.length - 1 ? "end" : "middle") : "start"}">${fecha(h[i].fecha)}</text>`).join("");
  $("grafico").innerHTML = `<svg viewBox="0 0 ${W} 196" role="img" aria-label="Precio y señal de los últimos ${h.length} días">
    <path class="area" d="${area}"/><path class="linea" d="${linea}"/>
    <text x="0" y="${Y0 + 10}">${fmt(hi)}</text><text x="0" y="${Y0 + ALTO}">${fmt(lo)}</text>
    <text class="etq" x="0" y="150">Modelo</text><text class="etq" x="0" y="170">Pasó</text>
    ${filaModelo}${filaReal}${fechas}
    <line class="guia" id="g-guia" x1="0" x2="0" y1="${Y0}" y2="174" visibility="hidden"/>
    <rect id="g-zona" x="${X0}" y="0" width="${W - X0}" height="180" fill="transparent"/>
  </svg>`;
  const zona = $("g-zona"), guia = $("g-guia"), svg = zona.ownerSVGElement;
  const leer = ev => {
    const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W;
    const i = Math.max(0, Math.min(h.length - 1, Math.floor((px - X0) / ancho))), d = h[i];
    guia.setAttribute("x1", x(i)); guia.setAttribute("x2", x(i)); guia.setAttribute("visibility", "visible");
    $("g-lectura").textContent = `${fecha(d.fecha)} · ${fmt(d.cierre)} USDT · modelo ${pct(d.probabilidad_movido, 0)} movido · ${d.real ? "pasó: " + d.real : "aún no se sabe"}`;
  };
  zona.addEventListener("pointermove", leer); zona.addEventListener("pointerdown", leer);
  $("g-lectura").textContent = "Toca el gráfico para ver cada día";
}

// ---------- Modelo ----------
function pintarModelo() {
  Promise.all(MONEDAS.map(m => obtener("modelo", m))).then(lista => {
    $("m-barras").innerHTML = lista.map((d, i) => `<div class="par ${MONEDAS[i] === moneda ? "sel" : ""}"><b>${MONEDAS[i]}</b>
      <div class="fila-barra"><div class="pista"><i style="width:${d.accuracy_prueba * 100}%"></i></div><span>${pct(d.accuracy_prueba)}</span></div>
      <div class="fila-barra base"><div class="pista"><i style="width:${d.linea_base_prueba * 100}%"></i></div><span>${pct(d.linea_base_prueba)}</span></div></div>`).join("");
    const d = lista[MONEDAS.indexOf(moneda)], c = d.matriz_confusion;
    $("m-familia").textContent = `${moneda}: ${d.familia}`;
    $("m-det-titulo").textContent = `Aciertos y errores de ${moneda}`;
    $("m-matriz").innerHTML = `<div class="h"></div><div class="h">Dijo tranquilo</div><div class="h">Dijo movido</div>
      <div class="h">Fue tranquilo</div><div class="ok">${c.real_tranquilo_pred_tranquilo}</div><div>${c.real_tranquilo_pred_movido}</div>
      <div class="h">Fue movido</div><div>${c.real_movido_pred_tranquilo}</div><div class="ok">${c.real_movido_pred_movido}</div>`;
  }).catch(() => { $("m-barras").textContent = "La API no respondió."; });
}

// ---------- Agente ----------
const SUGERENCIAS = ["¿Cuál es la señal de hoy?", "¿Qué tan confiable es?", "¿Qué significa movido?", "¿En qué moneda funciona mejor?"];
let historial = [];
const num = x => (x * 100).toFixed(1).replace(".", ",");
// Respuestas de la vista previa, armadas con los mismos datos de ejemplo.
const EJEMPLOS = [
  [/compr|vend|invert|ganar/i, () => "No doy recomendaciones de compra o venta; CriptoSeñal es educativo. Sí te explico qué dice la señal.\n¿Quieres verla?"],
  [/mejor|compar|monedas/i, () => MONEDAS.map(x => { const d = DEMO_MODELO[x]; return `${x}: ${num(d.accuracy_prueba)} % frente a ${num(d.linea_base_prueba)} %`; }).join("\n") + "\nLa ventaja es mayor en ETH y menor en BTC.\n¿Te explico qué es la línea base?"],
  [/señal|hoy/i, m => { const s = DEMO_SENAL[m]; return `${m} está ${s.clase}: ${num(s.probabilidad_movido)} % de probabilidad de días movidos, ${s.probabilidad_movido >= 0.5 ? "por encima" : "por debajo"} del corte de 50 %.\n¿Quieres saber qué tan confiable es?`; }],
  [/confiable|acierta|bueno/i, m => { const d = DEMO_MODELO[m]; return `En ${m} acierta ${num(d.accuracy_prueba)} % de los días de prueba, frente a ${num(d.linea_base_prueba)} % de decir siempre "tranquilo".\n¿Comparamos las tres monedas?`; }],
  [/significa|movido|tranquilo/i, () => "Movido: los próximos 5 días se moverán más que el promedio de las últimas 4 semanas, suba o baje el precio.\n¿Quieres ver la señal de hoy?"],
  [/línea base|linea base/i, m => `Es lo que acierta quien no aprendió nada: decir siempre "tranquilo". En ${m} es ${num(DEMO_MODELO[m].linea_base_prueba)} %.\n¿Quieres ver la señal de hoy?`],
  [/sube|baja|precio/i, () => "Se intentó con BNB y no superó la línea base (54,5 % frente a 52,7 %). Por eso predice si vienen días movidos, no la dirección.\n¿Quieres ver la señal de hoy?"],
];
function responderDemo(t) {
  const m = MONEDAS.find(x => new RegExp("\\b" + x + "\\b", "i").test(t)) || moneda;
  const e = EJEMPLOS.find(([r]) => r.test(t));
  if (e) return e[1](m);
  return /capital|francia|clima|fútbol/i.test(t) ? "Solo te ayudo con CriptoSeñal: la señal de BNB, BTC y ETH y cómo funciona el modelo.\n¿Qué quieres saber?"
    : "En la vista previa solo respondo las preguntas sugeridas.";
}
function burbuja(rol, texto, nota) {
  const d = document.createElement("div");
  d.className = "msg " + rol; d.textContent = texto;
  if (nota) { const s = document.createElement("div"); s.className = "nota"; s.textContent = nota; d.append(s); }
  $("chat").append(d); $("chat").scrollTop = $("chat").scrollHeight;
  return d;
}
function chips() {
  const usadas = historial.filter(x => x.rol === "usuario").map(x => x.contenido);
  $("chips").innerHTML = "";
  SUGERENCIAS.filter(s => !usadas.includes(s)).forEach(s => {
    const b = document.createElement("button"); b.className = "chip"; b.type = "button"; b.textContent = s;
    b.onclick = () => enviar(s); $("chips").append(b);
  });
}
function saludo() {
  historial = []; $("chat").innerHTML = "";
  burbuja("agente", `Hola, soy CriptoSeñal. Pregúntame por la señal de ${moneda} o por cómo funciona el modelo.`);
  chips();
}
async function enviar(texto) {
  texto = texto.trim(); if (!texto) return;
  $("pregunta").value = ""; burbuja("usuario", texto);
  historial.push({rol: "usuario", contenido: texto});
  const espera = burbuja("agente", "Pensando…");
  $("form").querySelectorAll("button,input").forEach(e => e.disabled = true);
  try {
    let r;
    if (DEMO) { await new Promise(ok => setTimeout(ok, 500)); r = responderDemo(texto); }
    else {
      let h = historial.slice(-10); while (h.length && h[0].rol !== "usuario") h.shift();
      r = (await pedir("/agente", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({mensajes: h, moneda})})).respuesta;
    }
    espera.remove(); burbuja("agente", r, DEMO ? "Respuesta de ejemplo" : "");
    historial.push({rol: "agente", contenido: r.slice(0, 500)});
  } catch (e) {
    espera.remove(); burbuja("agente", e.name === "AbortError" ? "Tardó demasiado. Intenta de nuevo." : e.message);
    historial.pop();
  } finally {
    $("form").querySelectorAll("button,input").forEach(e => e.disabled = false); chips();
  }
}

// ---------- Inicio ----------
addEventListener("DOMContentLoaded", () => {
  ponerIconos();
  document.querySelector(".demo").hidden = !DEMO;
  const caja = document.querySelector(".monedas");
  caja.innerHTML = MONEDAS.map(m => `<button type="button" data-m="${m}" aria-pressed="${m === moneda}">${m}</button>`).join("");
  caja.onclick = e => { const b = e.target.closest("button"); if (b && b.dataset.m !== moneda) elegir(b.dataset.m); };
  $("form").onsubmit = e => { e.preventDefault(); enviar($("pregunta").value); };
  $("reiniciar").onclick = saludo;
  addEventListener("hashchange", mostrar);
  mostrar(); pintarSenal(); pintarModelo(); saludo();
});
