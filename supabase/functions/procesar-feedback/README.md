# procesar-feedback (UT 1122)

Edge Function que transcribe la nota de voz de un feedback con Gemini y guarda un resumen
en tres apartados (`punto_fuerte`, `a_mejorar`, `foco_semana`) en `feedbacks.resumen_estructurado`.

**Estado: escrita, sin desplegar ni probar.** Los nombres de modelo (`gemini-3.5-transcribe`,
`gemini-3.5-flash`) y la versión del SDK están sin verificar: se pueden cambiar con los secretos
`GEMINI_MODEL_TRANSCRIPCION` y `GEMINI_MODEL_RESUMEN` sin tocar el código.

## Desplegar (una vez, quien sea propietario del proyecto Supabase)

```bash
brew install supabase/tap/supabase
supabase login
cd progetto-pin/app
supabase link --project-ref ynsvnfggfoiryjlshtlr
supabase secrets set GEMINI_API_KEY=<la clave, solo aquí>
supabase functions deploy procesar-feedback
```

## Probar

Necesita una fila en `feedbacks` con `audio_url` apuntando a un audio del bucket `feedbacks`.

```bash
curl -X POST "https://ynsvnfggfoiryjlshtlr.supabase.co/functions/v1/procesar-feedback" \
  -H "Authorization: Bearer <clave publicable de la app>" \
  -H "Content-Type: application/json" \
  -d '{"feedback_id": "<id de la fila>"}'
```

Después, `/familia` muestra los tres apartados en la tarjeta del feedback (UT 1352).

## Cómo se dispara

La función no arranca sola. Opciones:

- **Database Webhook (recomendado):** Supabase → Database → Webhooks → tabla `feedbacks`, evento
  **INSERT** (no UPDATE: la función actualiza la fila y se llamaría a sí misma), tipo Edge Function
  `procesar-feedback`. El audio debe estar ya en Storage y `audio_url` rellenado al crear la fila.
- **Desde la app:** `supabase.functions.invoke('procesar-feedback', { body: { feedback_id } })`,
  sin esperar la respuesta (tarda 10-20 s).
- **A mano:** el `curl` de arriba.

Para repetir el proceso con la misma fila hay que vaciar antes `transcripcion` y `resumen_estructurado`.

## UT 1402: cada frase del resumen con su momento de la nota de voz

- La transcripción se pide con el tiempo de cada palabra (`mode: { type: "verbatim", timestamp_granularities: ["word"] }`;
  el modo `"smart"` no admite tiempos). Si Gemini lo rechaza o no devuelve tiempos, se repite la petición de
  siempre (`"smart"`) y el resumen sale sin momentos: nada se rompe.
- Las palabras se agrupan en fragmentos (frase o pausa larga) con el segundo en que empiezan (`momentos.ts`).
- La IA del resumen lee los fragmentos numerados (`[3 · 0:12] texto`) y, por cada frase, devuelve el número del
  fragmento del que sale; el código lo cambia por el segundo real.
- Se guarda en `resumen_estructurado.frases = { punto_fuerte: [{ texto, segundo }], a_mejorar: [...], foco_semana: [...] }`.
  Los tres textos de siempre se siguen guardando (las frases unidas): las pantallas que no conocen los momentos
  funcionan igual, y los resúmenes antiguos (sin `frases`) se ven como antes.
- Pruebas de la lógica: `__tests__/momentosResumen.test.ts`. Tras cambiar el código hay que volver a desplegar:
  `supabase functions deploy procesar-feedback`.

## Decisiones

- Recibe solo `feedback_id`: lee el audio del Storage con la clave de servicio, así no se puede
  mandar audio arbitrario.
- Si la fila ya tiene transcripción y resumen, no vuelve a llamar a Gemini.
- Borra el audio de Gemini al terminar.
- Pendiente (UT aparte, Sprint 2): aprobación de la terapeuta antes de que la familia vea el resumen,
  y comprobar el usuario que llama cuando haya login real.
