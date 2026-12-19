# CriptoSeñal · API

API en Python (FastAPI) del proyecto final de EstudIA. Calcula la señal "movido" o "tranquilo" de los próximos 5 días para BNB, BTC y ETH y sirve al agente conversacional. Proyecto educativo: ninguna salida es una recomendación de compra o venta.

## Endpoints
- `GET /salud`: estado y modelo de cada moneda.
- `GET /senal?moneda=BNB|BTC|ETH`: señal del último cierre (velas públicas de Binance; si no responde, usa el histórico de `datos/`).
- `GET /modelo?moneda=...`: métricas en prueba, siempre con su línea base.
- `POST /predecir?moneda=...`: predicción con variables enviadas a mano.
- `POST /agente`: `{"mensajes": [{"rol": "usuario", "contenido": "..."}], "moneda": "BNB"}`.

## Modelos
Un modelo por moneda; familia e hiperparámetros elegidos solo con validación, prueba usada una vez. Ver `metricas.json`.

## Despliegue en Render (Web Service)
- Build: `pip install -r requirements.txt`
- Start: `uvicorn app:app --host 0.0.0.0 --port $PORT`
- Variables: `PYTHON_VERSION`, `GROQ_API_KEY`, `ORIGENES` (dirección de la web). Opcionales: `AGENTE_MODELO` (por defecto openai/gpt-oss-120b en Groq), `DOCS_ACTIVAS`, límites `AGENTE_MAX_POR_MIN`, `AGENTE_MAX_POR_DIA`, `CONSULTA_MAX_POR_MIN`, `CONSULTA_MAX_POR_DIA`.
- Secret File `instrucciones.txt` con las instrucciones del agente. No va en este repositorio.
