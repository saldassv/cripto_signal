"""API de CriptoSeñal: modelos propios de régimen de volatilidad (BNB, BTC, ETH) + agente conversacional.

Endpoints (moneda = BNB, BTC o ETH):
  GET  /salud                     estado de la API y de los modelos
  POST /predecir?moneda=BNB       predicción con las 10 variables de un día (uso técnico)
  GET  /senal?moneda=BNB          señal del último día cerrado y de los últimos 60 días
  GET  /modelo?moneda=BNB         métricas del modelo en prueba, siempre con la línea base
  POST /agente                    conversación con el agente (Groq), que usa las herramientas de arriba

Las instrucciones del agente NO viven en este archivo: se leen de la variable
INSTRUCCIONES o del Secret File de Render /etc/secrets/instrucciones.txt.
La clave de Groq se lee de la variable de entorno GROQ_API_KEY.
Proyecto educativo: ninguna salida es una recomendación de compra o venta.
"""
import json
import logging
import os
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from openai import OpenAI, RateLimitError
import httpx
import joblib
import numpy as np
import pandas as pd
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

AQUI = Path(__file__).parent
MONEDAS = {"BNB": "BNBUSDT", "BTC": "BTCUSDT", "ETH": "ETHUSDT"}
Moneda = Literal["BNB", "BTC", "ETH"]
MODELOS = {m: joblib.load(AQUI / "modelos" / f"{m}.joblib") for m in MONEDAS}
VARIABLES = MODELOS["BNB"]["features"]
METRICAS = json.loads((AQUI / "metricas.json").read_text(encoding="utf-8"))
PERCENTILES = {m: METRICAS[m].pop("percentiles_entrenamiento") for m in MONEDAS}
UMBRAL = 0.5  # mismo corte con el que se midió el accuracy en prueba

DOCS = os.getenv("DOCS_ACTIVAS", "true").lower() == "true"
app = FastAPI(
    title="API de CriptoSeñal",
    description="Régimen de volatilidad a 5 días de BNB, BTC y ETH. Proyecto educativo, no es una señal de trading.",
    docs_url="/docs" if DOCS else None,
    redoc_url=None,
    openapi_url="/openapi.json" if DOCS else None,
)

# En Render, ORIGENES lleva la dirección del sitio web (sin "/" al final).
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ORIGENES", "*").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

AVISO = "Proyecto educativo. Esto no es una recomendación de compra o venta."
DESCRIPCION_VARIABLES = {
    "ret_1d": "retorno del día",
    "ret_3d": "retorno de los últimos 3 días",
    "ret_7d": "retorno de los últimos 7 días",
    "ret_14d": "retorno de los últimos 14 días",
    "dist_sma_7": "distancia del precio a su media de 7 días",
    "dist_sma_21": "distancia del precio a su media de 21 días",
    "vol_7d": "volatilidad (desviación de retornos) de 7 días",
    "vol_21d": "volatilidad (desviación de retornos) de 21 días",
    "rango_hl": "rango del día entre máximo y mínimo, sobre el cierre",
    "cambio_volumen": "cambio del volumen frente al día anterior",
}


# ---------------------------------------------------------------- Modelo

class VariablesDia(BaseModel):
    ret_1d: float
    ret_3d: float
    ret_7d: float
    ret_14d: float
    dist_sma_7: float
    dist_sma_21: float
    vol_7d: float
    vol_21d: float
    rango_hl: float
    cambio_volumen: float


def clasificar(moneda: str, fila: dict) -> dict:
    x = pd.DataFrame([fila])[VARIABLES]
    p = float(MODELOS[moneda]["modelo"].predict_proba(x)[0, 1])
    movido = p >= UMBRAL
    return {
        "ticker": moneda,
        "prediccion": int(movido),
        "clase": "movido" if movido else "tranquilo",
        "probabilidad_movido": round(p, 4),
        "probabilidad_tranquilo": round(1 - p, 4),
    }


def calcular_variables(df: pd.DataFrame) -> pd.DataFrame:
    """Mismas fórmulas del notebook (verificadas contra criptosenal_bnb_preprocesado.csv)."""
    c, r = df["close"], df["close"].pct_change()
    v = pd.DataFrame({"date": df["date"]})
    v["ret_1d"] = r
    v["ret_3d"] = c / c.shift(3) - 1
    v["ret_7d"] = c / c.shift(7) - 1
    v["ret_14d"] = c / c.shift(14) - 1
    v["dist_sma_7"] = c / c.rolling(7).mean() - 1
    v["dist_sma_21"] = c / c.rolling(21).mean() - 1
    v["vol_7d"] = r.rolling(7).std()
    v["vol_21d"] = r.rolling(21).std()
    v["rango_hl"] = (df["high"] - df["low"]) / c
    v["cambio_volumen"] = df["volume"] / df["volume"].shift(1) - 1
    return v.dropna()


def percentil(moneda: str, nombre: str, valor: float) -> int:
    tabla = PERCENTILES[moneda][nombre]
    return max(0, min(100, int(np.searchsorted(tabla, valor, side="right")) - 1))


# ---------------------------------------------------------------- Datos de mercado

FUENTES_BINANCE = [
    "https://data-api.binance.vision/api/v3/klines",
    "https://api.binance.com/api/v3/klines",
]
CACHE = {}


def velas_binance(moneda: str) -> pd.DataFrame | None:
    """Velas diarias cerradas de Binance (datos públicos de mercado, sin clave)."""
    params = {"symbol": MONEDAS[moneda], "interval": "1d", "limit": 120}
    for url in FUENTES_BINANCE:
        try:
            r = httpx.get(url, params=params, timeout=10)
            r.raise_for_status()
            filas = r.json()
        except Exception:
            logging.warning("No se pudo leer %s", url)
            continue
        ahora_ms = time.time() * 1000
        cerradas = [f for f in filas if f[6] < ahora_ms]  # descarta la vela del día en curso
        if len(cerradas) < 30:
            continue
        return pd.DataFrame({
            "date": [datetime.fromtimestamp(f[0] / 1000, timezone.utc).strftime("%Y-%m-%d") for f in cerradas],
            "high": [float(f[2]) for f in cerradas],
            "low": [float(f[3]) for f in cerradas],
            "close": [float(f[4]) for f in cerradas],
            "volume": [float(f[7]) for f in cerradas],  # volumen en USDT, como el histórico
        })
    return None


def velas(moneda: str) -> tuple[pd.DataFrame, str]:
    """Velas recientes (Binance o, si no responde, el histórico incluido), guardadas 30 minutos."""
    guardado = CACHE.get(("velas", moneda))
    if guardado and time.time() < guardado[0]:
        return guardado[1]
    df, fuente = velas_binance(moneda), f"Binance, velas diarias de {MONEDAS[moneda]}"
    if df is None:
        df = pd.read_csv(AQUI / "datos" / f"{moneda}_reciente.csv").tail(120).reset_index(drop=True)
        fuente = "histórico incluido en la API; Binance no respondió"
    CACHE[("velas", moneda)] = (time.time() + 30 * 60, (df, fuente))
    return df, fuente


def historia(moneda: str, dias: int = 60) -> list[dict]:
    """Precio de cierre y probabilidad de días movidos de los últimos días, y lo que pasó cuando ya se sabe."""
    df, _ = velas(moneda)
    v = calcular_variables(df)
    prob = MODELOS[moneda]["modelo"].predict_proba(v[VARIABLES])[:, 1]
    mov = df["close"].pct_change().abs()
    real = (mov.rolling(5).mean().shift(-5) > mov.rolling(20).mean())
    sabido = mov.rolling(5).mean().shift(-5).notna() & mov.rolling(20).mean().notna()
    salida = []
    for (i, fila), p in zip(v.iterrows(), prob):
        salida.append({"fecha": fila["date"], "cierre": round(float(df.loc[i, "close"]), 4),
                       "probabilidad_movido": round(float(p), 3),
                       "real": ("movido" if real[i] else "tranquilo") if sabido[i] else None})
    return salida[-dias:]


def senal_actual(moneda: str = "BNB") -> dict:
    guardado = CACHE.get(moneda)
    if guardado and time.time() < guardado[0]:
        return guardado[1]
    df, fuente = velas(moneda)
    ultima = calcular_variables(df).iloc[-1]
    fila = {k: float(ultima[k]) for k in VARIABLES}
    resultado = clasificar(moneda, fila)
    resultado.update({
        "fecha_cierre": ultima["date"],
        "fuente": fuente,
        "pregunta_del_modelo": "¿Los próximos 5 días se moverán más que el promedio de los 20 anteriores?",
        "variables": {k: {"valor": round(fila[k], 4), "que_mide": DESCRIPCION_VARIABLES[k],
                          "percentil_en_entrenamiento": percentil(moneda, k, fila[k])} for k in VARIABLES},
        "contexto": {"accuracy_prueba": METRICAS[moneda]["accuracy_prueba"],
                     "linea_base": METRICAS[moneda]["linea_base_prueba"]},
        "aviso": AVISO,
    })
    CACHE[moneda] = (time.time() + 30 * 60, resultado)
    return resultado


def resumen_modelo(moneda: str = "BNB") -> dict:
    return {
        **METRICAS[moneda],
        "modelo": f"{METRICAS[moneda]['familia']} (scikit-learn)",
        "como_se_eligio": ("se compararon seis familias de modelos y, para cada moneda, la familia y sus hiperparámetros "
                           "se eligieron solo con el último 20 % del entrenamiento (validación); la prueba se usó una sola vez"),
        "variables": DESCRIPCION_VARIABLES,
        "etiqueta": ("movido = el promedio del movimiento diario absoluto de los próximos 5 días supera "
                     "el de los 20 días anteriores; tranquilo = no lo supera"),
        "corte": "fecha (80 % entrenamiento, 20 % prueba), sin barajar",
        "resultado_negativo": ("El objetivo inicial, predecir si BNB sube o baja al día siguiente, no superó "
                               "su línea base: 54,5 % en el mejor caso frente a 52,7 %. Por eso se cambió la pregunta "
                               "y se aplicó la nueva a BNB, BTC y ETH con las mismas reglas."),
        "aviso": AVISO,
    }


# ---------------------------------------------------------------- Límites de uso

LIMITES = {
    "agente": (int(os.getenv("AGENTE_MAX_POR_MIN", "10")), int(os.getenv("AGENTE_MAX_POR_DIA", "60")),
               int(os.getenv("AGENTE_MAX_GLOBAL_DIA", "300"))),
    "consulta": (int(os.getenv("CONSULTA_MAX_POR_MIN", "30")), int(os.getenv("CONSULTA_MAX_POR_DIA", "500")),
                 int(os.getenv("CONSULTA_MAX_GLOBAL_DIA", "5000"))),
}
registros = {n: defaultdict(deque) for n in LIMITES}
contadores = {n: {"dia": "", "n": 0} for n in LIMITES}


def ip_cliente(request: Request) -> str:
    # Render agrega la IP real al final de X-Forwarded-For; por eso se usa la última.
    partes = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
    if partes:
        return partes[-1]
    return request.client.host if request.client else "desconocida"


def limitar(request: Request, nombre: str):
    por_min, por_dia, global_dia = LIMITES[nombre]
    registro, cont = registros[nombre], contadores[nombre]
    ahora = time.time()
    hoy = time.strftime("%Y-%m-%d", time.gmtime(ahora))
    if cont["dia"] != hoy:
        cont.update(dia=hoy, n=0)
    if cont["n"] >= global_dia:
        raise HTTPException(429, "El servicio alcanzó su límite diario. Intente mañana.")
    cola = registro[ip_cliente(request)]
    while cola and ahora - cola[0] > 86400:
        cola.popleft()
    if len(cola) >= por_dia or sum(1 for t in cola if ahora - t < 60) >= por_min:
        raise HTTPException(429, "Demasiadas consultas. Espere un momento e intente de nuevo.")
    cola.append(ahora)
    cont["n"] += 1
    if len(registro) > 5000:
        for k in [k for k, v in registro.items() if not v or ahora - v[-1] > 86400]:
            del registro[k]


def limitar_consulta(request: Request):
    limitar(request, "consulta")


# ---------------------------------------------------------------- Endpoints del modelo

@app.api_route("/", methods=["GET", "HEAD"])
def inicio():
    return {"estado": "API de CriptoSeñal en funcionamiento", "aviso": AVISO}


@app.get("/salud")
def salud():
    return {"estado": "ok", "monedas": list(MONEDAS),
            "modelos": {m: METRICAS[m]["familia"] for m in MONEDAS}, "variables": VARIABLES}


@app.post("/predecir", dependencies=[Depends(limitar_consulta)])
def predecir(v: VariablesDia, moneda: Moneda = "BNB"):
    return clasificar(moneda, v.model_dump())


@app.get("/senal", dependencies=[Depends(limitar_consulta)])
def senal(moneda: Moneda = "BNB"):
    return {**senal_actual(moneda), "historia": historia(moneda)}


@app.get("/modelo", dependencies=[Depends(limitar_consulta)])
def modelo_info(moneda: Moneda = "BNB"):
    return resumen_modelo(moneda)


# ---------------------------------------------------------------- Agente

MODELO_AGENTE = os.getenv("AGENTE_MODELO", "openai/gpt-oss-120b")
RUTA_SECRETA = Path("/etc/secrets/instrucciones.txt")

PARAMETRO_MONEDA = {"type": "object", "properties": {"moneda": {"type": "string", "enum": ["BNB", "BTC", "ETH"]}},
                    "required": ["moneda"], "additionalProperties": False}
HERRAMIENTAS = [
    {"type": "function", "function": {
        "name": "consultar_senal",
        "description": ("Devuelve la señal del último día cerrado de una moneda: clase (movido o tranquilo), "
                        "probabilidad, fecha, fuente de datos y las 10 variables con su percentil histórico."),
        "parameters": PARAMETRO_MONEDA}},
    {"type": "function", "function": {
        "name": "datos_del_modelo",
        "description": ("Devuelve cómo se construyó y evaluó el modelo de una moneda: familia, etiqueta, corte, "
                        "accuracy en prueba con su línea base, AUC, matriz de confusión, precisión y recall por clase, "
                        "y el resultado negativo del objetivo inicial de dirección."),
        "parameters": PARAMETRO_MONEDA}},
]
EJECUTORES = {"consultar_senal": senal_actual, "datos_del_modelo": resumen_modelo}


def instrucciones() -> str:
    texto = os.getenv("INSTRUCCIONES", "").strip()
    if texto:
        return texto
    try:
        return RUTA_SECRETA.read_text(encoding="utf-8").strip()
    except OSError:
        return ""


class Mensaje(BaseModel):
    rol: Literal["usuario", "agente"]
    contenido: str = Field(min_length=1, max_length=500)


class Conversacion(BaseModel):
    mensajes: list[Mensaje] = Field(min_length=1, max_length=12)
    moneda: Moneda = "BNB"  # la moneda que el visitante tiene seleccionada en la web


@app.post("/agente")
def agente(c: Conversacion, request: Request):
    if os.getenv("AGENTE_ACTIVO", "true").lower() == "false":
        raise HTTPException(503, "El agente está temporalmente fuera de servicio.")
    sistema = instrucciones()
    clave = os.getenv("GROQ_API_KEY")
    if not clave or not sistema:
        raise HTTPException(503, "El agente no está configurado.")
    if c.mensajes[-1].rol != "usuario":
        raise HTTPException(422, "El último mensaje debe ser del usuario.")
    limitar(request, "agente")

    cliente = OpenAI(api_key=clave, base_url="https://api.groq.com/openai/v1", timeout=30)
    sistema += f"\n\nEl visitante tiene seleccionada la moneda {c.moneda} en la web."
    mensajes = [{"role": "system", "content": sistema}] + [
        {"role": "user" if m.rol == "usuario" else "assistant", "content": m.contenido} for m in c.mensajes]
    extra = {"reasoning_effort": "low"} if "gpt-oss" in MODELO_AGENTE else {}
    try:
        for _ in range(4):
            r = cliente.chat.completions.create(
                model=MODELO_AGENTE, messages=mensajes, tools=HERRAMIENTAS,
                tool_choice="auto", max_completion_tokens=800, temperature=0.3, extra_body=extra)
            msg = r.choices[0].message
            if not msg.tool_calls:
                texto = (msg.content or "").strip()
                return {"respuesta": texto or "No pude generar una respuesta. Intente reformular la pregunta."}
            mensajes.append({
                "role": "assistant", "content": msg.content or "",
                "tool_calls": [{"id": t.id, "type": "function",
                                "function": {"name": t.function.name, "arguments": t.function.arguments}}
                               for t in msg.tool_calls]})
            for t in msg.tool_calls:
                try:
                    moneda = (json.loads(t.function.arguments or "{}") or {}).get("moneda", c.moneda)
                except (json.JSONDecodeError, AttributeError):
                    moneda = c.moneda
                funcion = EJECUTORES.get(t.function.name)
                if funcion and moneda in MONEDAS:
                    salida = funcion(moneda)
                else:
                    salida = {"error": "Herramienta o moneda no válida. Monedas: BNB, BTC, ETH."}
                mensajes.append({"role": "tool", "tool_call_id": t.id, "name": t.function.name,
                                 "content": json.dumps(salida, ensure_ascii=False, default=str)})
        return {"respuesta": "La consulta requirió demasiados pasos. Intente con una pregunta más simple."}
    except RateLimitError:
        raise HTTPException(503, "El agente está saturado. Intente de nuevo en unos minutos.")
    except Exception:
        logging.exception("Error al consultar el agente")
        raise HTTPException(502, "No fue posible consultar al agente. Intente de nuevo.")
