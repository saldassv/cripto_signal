# CriptoSeñal

**Como el pronóstico del clima, pero para criptomonedas.** Elige BTC, ETH o BNB y CriptoSeñal te dice si los próximos 5 días vienen **tranquilos** o **movidos**, cuánto ha acertado y te lo explica en palabras simples con un agente.

**[Abrir la app en vivo](https://cripto-signal-1.onrender.com)** · Proyecto final de EstudIA · Educativo, no es consejo de inversión

<p align="center">
  <img src="docs/img/hoy.png" alt="Pantalla Hoy: elegir moneda y ver el pronóstico de 5 días" width="640">
</p>

## Cómo se usa

1. **Elige una moneda.** BTC, ETH o BNB.
2. **Mira el pronóstico.** Tranquilo o movido, con el precio al último cierre y la probabilidad.
3. **Pregunta lo que no entiendas.** El agente responde con los datos reales del modelo.

<table>
  <tr>
    <td width="50%" valign="top"><b>Preguntar</b><br>Un agente con herramientas consulta la señal y las métricas antes de responder.<br><br><img src="docs/img/preguntar.png" alt="Chat con el agente de CriptoSeñal"></td>
    <td width="50%" valign="top"><b>¿Confiable?</b><br>De cada 100 días, cuántos acierta, siempre al lado de adivinar "tranquilo".<br><br><img src="docs/img/confiable.png" alt="Aciertos del modelo frente a la línea base"></td>
  </tr>
</table>

**Los últimos 60 días, día por día:** lo que pronosticó, lo que pasó y si acertó.

<p align="center">
  <img src="docs/img/historial-60-dias.png" alt="Gráfico de precio, pronóstico y resultado de los últimos 60 días" width="640">
</p>

## Resultados

Medidos en días de prueba que el modelo nunca vio. La línea base es decir siempre "tranquilo".

| Moneda | Modelo | Acierto | Línea base | Mejora | Días de prueba |
|---|---|---|---|---|---|
| ETH | HistGradientBoosting | **62,2 %** | 56,0 % | +6,2 puntos | 822 |
| BNB | Árbol de decisión | **59,3 %** | 54,4 % | +4,9 puntos | 678 |
| BTC | Regresión logística | **58,9 %** | 56,9 % | +2,0 puntos | 1.143 |

Un día es **movido** si el movimiento diario promedio de los 5 días siguientes supera el de los 20 días anteriores. El modelo usa 10 variables calculadas al cierre (retornos, distancia a medias móviles, volatilidad, rango del día y cambio de volumen). El corte es por fecha, y el modelo y sus ajustes se escogieron solo con validación, sin mirar la prueba.

## Cómo está construido

```mermaid
flowchart LR
  U[Persona] --> W[Web estática<br>Render Static Site]
  W --> A[API FastAPI<br>Render Web Service]
  A --> M[3 modelos<br>BTC · ETH · BNB]
  A --> B[Precios diarios<br>Binance]
  A --> G[Agente<br>Groq]
  G -- herramientas --> A
```

| Carpeta | Qué tiene |
|---|---|
| [`web/`](web/) | Página única con las pestañas Hoy, Preguntar y ¿Confiable?. Si `config.js` no tiene URL de API, funciona en modo demo. |
| [`api/`](api/) | FastAPI con los modelos entrenados, la señal del día, el historial de 60 días y el agente con dos herramientas: `consultar_senal` y `datos_del_modelo`. |

La clave de Groq y las instrucciones del agente no están en este repositorio: viven en Render. La API está en el plan gratis, así que la primera visita después de un rato puede tardar mientras despierta.

---

Proyecto educativo de EstudIA. Ninguna salida es una recomendación de compra o venta.
