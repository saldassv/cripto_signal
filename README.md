# CriptoSeñal

Proyecto final de EstudIA. Estima si los próximos 5 días de BTC, ETH y BNB vendrán **movidos** o **tranquilos**, y lo explica con un agente conversacional.

- `api/`: API en Python (FastAPI) con los tres modelos y el agente (Groq). Se despliega en Render como Web Service.
- `web/`: sitio estático de una página (Señal, Agente, Modelo). Se despliega en Render como Static Site.

Resultados en prueba, siempre junto a su línea base (decir siempre "tranquilo"):
ETH 62,2 % frente a 56,0 %; BNB 59,3 % frente a 54,4 %; BTC 58,9 % frente a 56,9 %.

La clave de Groq y las instrucciones del agente no están en este repositorio: viven en Render.

Proyecto educativo: ninguna salida es una recomendación de compra o venta.
