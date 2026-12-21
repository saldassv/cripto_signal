// CriptoSeñal: una sola página con tres vistas (Señal, Agente, Modelo) y selector de moneda.
const DEMO = !API;
const MONEDAS = ["BTC", "ETH", "BNB"];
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
  sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  tormenta: '<path d="M7 16a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 7a4 4 0 0 1 1 7.9"/><path d="M13 11l-3 5h4l-3 5"/>',
};
const icono = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n] || ""}</svg>`;
const ponerIconos = (raiz = document) => raiz.querySelectorAll("i[data-icon]").forEach(e => e.innerHTML = icono(e.dataset.icon));

// ---------- Moneda ----------
let elegidaEnHoy = MONEDAS.includes(new URLSearchParams(location.search).get("moneda"));
let moneda = (() => {
  const q = new URLSearchParams(location.search).get("moneda");
  if (MONEDAS.includes(q)) return q;
  try { const g = localStorage.getItem("criptosenal-moneda"); if (MONEDAS.includes(g)) return g; } catch (e) {}
  return "BTC";
})();
function elegir(m) {
  elegidaEnHoy = true;
  moneda = m;
  try { localStorage.setItem("criptosenal-moneda", m); } catch (e) {}
  marcarMonedas();
  pintarHoy(); pintarConfiable(); pintarEstadoChat();
  if (historial.some(x => x.rol === "usuario")) { burbuja("aviso-moneda", `Ahora hablamos de ${m}`); }
  else saludo();
  chips();
}

// En Hoy ninguna moneda aparece marcada hasta que la persona elige una.
function marcarMonedas() {
  document.querySelectorAll(".monedas button").forEach(b => {
    const enHoy = b.closest(".grande");
    b.setAttribute("aria-pressed", b.dataset.m === moneda && (!enHoy || elegidaEnHoy));
  });
  $("h-espera").hidden = elegidaEnHoy; $("h-resultado").hidden = !elegidaEnHoy;
}

// ---------- Vistas ----------
const VISTAS = ["hoy", "pregunta", "confiable"];
function mostrar() {
  const v = VISTAS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "hoy";
  document.querySelectorAll(".vista").forEach(s => s.hidden = s.id !== v);
  window.scrollTo(0, 0);
  document.querySelectorAll("nav a").forEach(a => a.dataset.vista === v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}
const texto = s => s.clase === "movido"
  ? {titulo: "Movido", frase: "Se esperan 5 días más agitados que el último mes.", icono: "tormenta"}
  : {titulo: "Tranquilo", frase: "Se esperan 5 días más calmados que el último mes.", icono: "sol"};
const ponerIcono = (el, n) => { el.dataset.icon = n; el.innerHTML = icono(n); };

const dolares = v => "$" + v.toLocaleString("es-CO", {maximumFractionDigits: v >= 100 ? 0 : 2}) + " USD";

// ---------- Hoy ----------
function pintarHoy() {
  const m = moneda;
  $("h-clase").textContent = "…"; $("h-frase").textContent = "";
  obtener("senal", m).then(s => {
    if (m !== moneda) return;
    const t = texto(s), p = s.probabilidad_movido;
    document.querySelector(".hero").classList.toggle("movido", s.clase === "movido");
    ponerIcono($("h-icono"), t.icono);
    $("h-fecha").textContent = `${m} · pronóstico desde el cierre del ${fecha(s.fecha_cierre)}`;
    $("h-clase").textContent = t.titulo;
    $("h-frase").textContent = t.frase;
    $("h-prob").textContent = pct(p, 0);
    $("h-relleno").style.width = (p * 100) + "%";
    const ult = (s.historia || []).slice(-1)[0];
    $("h-precio").textContent = ult ? dolares(ult.cierre) : "sin dato";
    obtener("modelo", m).then(d => { if (m === moneda) grafico(s.historia || [], d); }).catch(() => {});
  }).catch(() => {
    if (m !== moneda) return;
    $("h-clase").textContent = "Sin datos";
    $("h-fecha").textContent = "La API no respondió. La primera visita del día puede tardar un minuto.";
  });
}

// ---------- ¿Es confiable? ----------
function pintarConfiable() {
  const m = moneda;
  Promise.all(MONEDAS.map(x => obtener("modelo", x))).then(lista => {
    if (m !== moneda) return;
    const d = lista[MONEDAS.indexOf(m)];
    datosPuntos = d; pintarPuntos();
    $("c-barras").innerHTML = lista.map((x, i) => `<div class="par ${MONEDAS[i] === m ? "sel" : ""}"><b>${MONEDAS[i]}</b>
      <div class="fila-barra"><div class="pista"><i style="width:${x.accuracy_prueba * 100}%"></i></div><span>${pct(x.accuracy_prueba)}</span></div>
      <div class="fila-barra base"><div class="pista"><i style="width:${x.linea_base_prueba * 100}%"></i></div><span>${pct(x.linea_base_prueba)}</span></div></div>`).join("");
    $("c-familias").textContent = "Un modelo por moneda, elegido solo con validación: " + lista.map((x, i) => `${MONEDAS[i]} ${x.familia}`).join(", ") + ".";
    const c = d.matriz_confusion;
    $("c-mat-titulo").textContent = `Aciertos y errores de ${m} en la prueba (filas: lo que pasó; columnas: lo que dijo)`;
    $("c-matriz").innerHTML = `<div class="h"></div><div class="h">Dijo tranquilo</div><div class="h">Dijo movido</div>
      <div class="h">Fue tranquilo</div><div class="ok">${c.real_tranquilo_pred_tranquilo}</div><div>${c.real_tranquilo_pred_movido}</div>
      <div class="h">Fue movido</div><div>${c.real_movido_pred_tranquilo}</div><div class="ok">${c.real_movido_pred_movido}</div>`;
  }).catch(() => { $("c-titulo").textContent = "La API no respondió."; });
}

// 100 puntos: cuántos días acierta CriptoSeñal frente a adivinar siempre "tranquilo".
let vistaPuntos = "modelo", datosPuntos = null;
function pintarPuntos() {
  const d = datosPuntos; if (!d) return;
  const acierta = Math.round(d.accuracy_prueba * 100), base = Math.round(d.linea_base_prueba * 100);
  const n = vistaPuntos === "modelo" ? acierta : base;
  document.querySelectorAll(".selector-dos button").forEach(b => b.setAttribute("aria-pressed", b.dataset.c === vistaPuntos));
  const caja = $("c-puntos");
  if (caja.children.length !== 100) caja.innerHTML = "<i></i>".repeat(100);
  caja.classList.toggle("base", vistaPuntos === "base");
  [...caja.children].forEach((p, i) => p.className = i < n ? "si" : "");
  $("c-titulo").textContent = vistaPuntos === "modelo" ? `De cada 100 días, CriptoSeñal acierta ${acierta} en ${moneda}` : `Adivinando siempre "tranquilo", acertarías ${base}`;
  $("c-frase").innerHTML = `CriptoSeñal le gana a adivinar por <b>${pts(d).replace("+", "").replace("pts", "puntos")}</b>. Medido en ${d.prueba.filas.toLocaleString("es-CO")} días recientes que nunca había visto.`;
}

// Gráfico de 60 días: precio arriba; pronóstico, qué pasó y si acertó, abajo.
function grafico(h, d) {
  if (!h.length) { $("grafico").innerHTML = ""; $("g-resumen").textContent = ""; return; }
  const W = 600, X0 = 78, ancho = (W - X0) / h.length, ALTO = 100, Y0 = 8;
  const cierres = h.map(v => v.cierre), lo = Math.min(...cierres), hi = Math.max(...cierres);
  const x = i => X0 + ancho * (i + .5), y = v => Y0 + ALTO - (v - lo) / (hi - lo || 1) * ALTO;
  const linea = h.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v.cierre).toFixed(1)}`).join("");
  const area = `${linea}L${x(h.length - 1).toFixed(1)},${Y0 + ALTO}L${x(0).toFixed(1)},${Y0 + ALTO}Z`;
  const fmt = v => v >= 1000 ? Math.round(v).toLocaleString("es-CO") : v.toLocaleString("es-CO", {maximumFractionDigits: 2});
  const celda = (i, yy, clase) => `<rect class="${clase}" x="${(X0 + ancho * i + 1).toFixed(1)}" y="${yy}" width="${(ancho - 2).toFixed(1)}" height="12" rx="2"/>`;
  const dijo = v => v.probabilidad_movido >= .5 ? "movido" : "tranquilo";
  const filaP = h.map((v, i) => celda(i, 122, dijo(v) === "movido" ? "mov" : "tra")).join("");
  const filaR = h.map((v, i) => celda(i, 142, v.real === null ? "nd" : v.real === "movido" ? "mov" : "tra")).join("");
  const filaA = h.map((v, i) => v.real === null ? "" : `<text class="${dijo(v) === v.real ? "ok" : "no"}" x="${x(i).toFixed(1)}" y="171" text-anchor="middle">${dijo(v) === v.real ? "✓" : "·"}</text>`).join("");
  const fechas = [0, Math.floor(h.length / 2), h.length - 1].map(i =>
    `<text x="${x(i)}" y="194" text-anchor="${i ? (i === h.length - 1 ? "end" : "middle") : "start"}">${fecha(h[i].fecha)}</text>`).join("");
  $("grafico").innerHTML = `<svg viewBox="0 0 ${W} 200" role="img" aria-label="Precio, pronóstico y resultado de los últimos ${h.length} días">
    <path class="area" d="${area}"/><path class="linea" d="${linea}"/>
    <text class="etq" x="0" y="${Y0 + 50}">Precio</text><text x="0" y="${Y0 + 10}">$${fmt(hi)}</text><text x="0" y="${Y0 + ALTO}">$${fmt(lo)}</text>
    <text class="etq" x="0" y="132">Pronóstico</text><text class="etq" x="0" y="152">Qué pasó</text><text class="etq" x="0" y="171">¿Acertó?</text>
    ${filaP}${filaR}${filaA}${fechas}
    <line class="guia" id="g-guia" x1="0" x2="0" y1="${Y0}" y2="176" visibility="hidden"/>
    <rect id="g-zona" x="${X0}" y="0" width="${W - X0}" height="180" fill="transparent"/>
  </svg>`;
  const zona = $("g-zona"), guia = $("g-guia"), svg = zona.ownerSVGElement;
  const leer = ev => {
    const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W;
    const i = Math.max(0, Math.min(h.length - 1, Math.floor((px - X0) / ancho))), v = h[i];
    guia.setAttribute("x1", x(i)); guia.setAttribute("x2", x(i)); guia.setAttribute("visibility", "visible");
    const ok = v.real ? (dijo(v) === v.real ? " ✓ Acertó" : " ✗ Falló") : "";
    $("g-lectura").textContent = `${fecha(v.fecha)} · ${dolares(v.cierre)}: dijo ${dijo(v)}, ${v.real ? "pasó " + v.real + "." : "aún no se sabe."}${ok}`;
  };
  zona.addEventListener("pointermove", leer); zona.addEventListener("pointerdown", leer);
  const k = h.filter(v => v.real), ok = k.filter(v => dijo(v) === v.real).length;
  $("g-resumen").innerHTML = `En estos 60 días acertó <b>${ok} de ${k.length}</b>. Es poco tiempo; la cifra que vale es <b>${pct(d.accuracy_prueba)}</b>, medida en ${d.prueba.filas.toLocaleString("es-CO")} días.`;
  $("g-lectura").textContent = "Toca un día del gráfico";
}

// ---------- Pregúntale ----------
function pintarEstadoChat() {
  const m = moneda;
  obtener("senal", m).then(s => {
    if (m !== moneda) return;
    const t = texto(s);
    $("p-estado").innerHTML = `${icono(t.icono)}<div><b>${m}: ${t.titulo}</b><br><span class="sub">${t.frase}</span></div>`;
  }).catch(() => { $("p-estado").textContent = `${m}: sin datos`; });
}
const sugerencias = m => [`¿Cómo viene ${m}?`, `¿Qué tan confiable es ${m}?`, "¿Qué significa movido?", "¿Cuál moneda acierta más?"];
let historial = [];
const num = x => (x * 100).toFixed(1).replace(".", ",");
// Respuestas de la vista previa, armadas con los mismos datos de ejemplo.
const EJEMPLOS = [
  [/compr|vend|invert|ganar/i, () => "No doy consejos de compra o venta; CriptoSeñal es educativo. Sí te explico qué dice el pronóstico.\n¿Quieres verlo?"],
  [/cuál moneda|mejor|compar|monedas/i, () => MONEDAS.map(x => { const d = DEMO_MODELO[x]; return `${x}: ${num(d.accuracy_prueba)} % frente a ${num(d.linea_base_prueba)} %`; }).join("\n") + "\nLe va mejor con ETH y peor con BTC.\n¿Te explico qué es la línea base?"],
  [/señal|hoy|viene/i, m => { const s = DEMO_SENAL[m]; return `${m} viene ${s.clase}: ${num(s.probabilidad_movido)} % de probabilidad de días agitados.\n¿Quieres saber qué tan confiable es?`; }],
  [/confiable|acierta|bueno/i, m => { const d = DEMO_MODELO[m]; return `En ${m} acierta ${num(d.accuracy_prueba)} % de los días de prueba. Decir siempre "tranquilo" acertaría ${num(d.linea_base_prueba)} %.\n¿Comparamos las tres monedas?`; }],
  [/significa|movido|tranquilo/i, () => "Movido: los próximos 5 días se moverán más que el promedio del último mes, suba o baje el precio.\n¿Quieres ver el pronóstico de hoy?"],
  [/línea base|linea base/i, m => `Es lo que acierta quien no sabe nada: decir siempre "tranquilo". En ${m} es ${num(DEMO_MODELO[m].linea_base_prueba)} %.\n¿Quieres ver el pronóstico de hoy?`],
  [/sube|baja|precio/i, () => "Se intentó con BNB y no superó la línea base (54,5 % frente a 52,7 %). Por eso pronostica si vienen días agitados, no hacia dónde va el precio."],
];
function responderDemo(t) {
  const m = MONEDAS.find(x => new RegExp("\\b" + x + "\\b", "i").test(t)) || moneda;
  const e = EJEMPLOS.find(([r]) => r.test(t));
  if (e) return e[1](m);
  return /capital|francia|clima|fútbol/i.test(t) ? "Solo te ayudo con CriptoSeñal: el pronóstico de BTC, ETH y BNB y qué tan confiable es.\n¿Qué quieres saber?"
    : "En la vista previa solo respondo las preguntas sugeridas.";
}
function burbuja(rol, txt, nota) {
  const d = document.createElement("div");
  d.className = "msg " + rol;
  // El agente a veces marca negrillas con **: se muestran como negrilla, el resto como texto.
  if (rol === "agente") d.innerHTML = esc(txt).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*\*/g, "");
  else d.textContent = txt;
  if (nota) { const s = document.createElement("div"); s.className = "nota"; s.textContent = nota; d.append(s); }
  $("chat").append(d); $("chat").scrollTop = $("chat").scrollHeight;
  return d;
}
function chips() {
  const usadas = historial.filter(x => x.rol === "usuario").map(x => x.contenido);
  $("chips").innerHTML = "";
  sugerencias(moneda).filter(s => !usadas.includes(s)).forEach(s => {
    const b = document.createElement("button"); b.className = "chip"; b.type = "button"; b.textContent = s;
    b.onclick = () => enviar(s); $("chips").append(b);
  });
}
function saludo() {
  historial = []; $("chat").innerHTML = "";
  burbuja("agente", `Hola, soy CriptoSeñal. Te explico el pronóstico de ${moneda} en palabras simples. ¿Qué quieres saber?`);
  chips();
}
async function enviar(t) {
  t = t.trim(); if (!t) return;
  $("pregunta-txt").value = ""; burbuja("usuario", t);
  historial.push({rol: "usuario", contenido: t});
  const espera = burbuja("agente", "Pensando…");
  $("form").querySelectorAll("button,input").forEach(e => e.disabled = true);
  try {
    let r;
    if (DEMO) { await new Promise(ok => setTimeout(ok, 500)); r = responderDemo(t); }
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
  const NOMBRE = {BTC: "Bitcoin", ETH: "Ethereum", BNB: "BNB"};
  document.querySelectorAll(".monedas").forEach(caja => {
    const grande = caja.classList.contains("grande");
    caja.innerHTML = MONEDAS.map(m => `<button type="button" data-m="${m}" aria-pressed="${m === moneda}">${m}${grande ? `<small>${NOMBRE[m]}</small>` : ""}</button>`).join("");
    caja.onclick = e => { const b = e.target.closest("button"); if (b && (b.dataset.m !== moneda || !elegidaEnHoy)) elegir(b.dataset.m); };
  });
  marcarMonedas();
  $("h-que").onclick = () => { const abierto = $("h-explica").hidden; $("h-explica").hidden = !abierto; $("h-que").setAttribute("aria-expanded", abierto); $("h-que").textContent = abierto ? "Ocultar" : "¿Qué significa?"; };
  $("h-ver60").onclick = () => { const abrir = $("h-60").hidden; $("h-60").hidden = !abrir; $("h-ver60").setAttribute("aria-expanded", abrir); $("h-ver60").lastChild.textContent = abrir ? "Ocultar los últimos 60 días" : "Ver cómo le ha ido en los últimos 60 días"; };
  $("h-ayuda").onclick = () => setTimeout(() => $("pregunta-txt").focus({preventScroll: true}), 50);
  document.querySelector(".selector-dos").onclick = e => { const b = e.target.closest("button"); if (b) { vistaPuntos = b.dataset.c; pintarPuntos(); } };
  $("form").onsubmit = e => { e.preventDefault(); enviar($("pregunta-txt").value); };
  $("reiniciar").onclick = saludo;
  addEventListener("hashchange", mostrar);
  mostrar(); pintarHoy(); pintarConfiable(); pintarEstadoChat(); saludo();
});
