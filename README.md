# Editor GT-100

https://github.com/user-attachments/assets/31165b30-02ff-43e2-9200-3d5415e66657


Editor para la **BOSS GT-100** que funciona en el teléfono, por **Bluetooth MIDI** y sin cables al computador. Una vez instalado, funciona sin internet.

👉 **Abrir en Chrome para Android:** https://fortegaseguel.github.io/gt100-editor/
👉 **App para Android (APK):** [última versión](https://github.com/fortegaseguel/gt100-editor/releases/latest)

> ⚠️ Proyecto personal en pruebas, sin relación con BOSS, Roland ni Neural DSP. **Respalda tus patches antes de usarlo.**

## Qué necesitas

- Una BOSS GT-100 con **firmware 2**.
- Un **transmisor MIDI por Bluetooth**, conectado en **MIDI IN** y **MIDI OUT** de la pedalera.
- Un teléfono **Android 8 o más nuevo**, con Chrome o con la APK. **No funciona en iPhone.**

## ¿Web o APK?

| | Web (Chrome) | APK |
|---|---|---|
| Instalación | No hace falta; se puede agregar a la pantalla de inicio | Hay que permitir instalar apps de origen desconocido |
| Actualizaciones | Llegan solas | Se descarga la versión nueva |
| Bluetooth | El de Chrome | El nativo de Android, por lo general más estable |
| Sin internet | Sí, una vez abierta | Sí |

Si desde Chrome no logras conectar, prueba la APK.

## Cómo conectar

1. Deja libre el transmisor: apaga otros equipos o apps que lo estén usando.
2. Enciende la GT-100 con el transmisor puesto en MIDI IN y MIDI OUT.
3. Quita el cable USB de la pedalera, o deja **MIDI IN SELECT** en **MIDI**.
4. En la app, toca **Conectar** → **Buscar por Bluetooth**. Conéctalo desde la app, no desde los ajustes del teléfono.

## Qué puedes hacer

- **Presets:** ver los tuyos y los de fábrica; al tocar uno, suena en la pedalera.
- **Cadena completa:** amplis, pedales y efectos en su orden real. Arrastra para reordenar y usa **SOLO** u **ON/OFF** por bloque.
- **Perillas en vivo:** cada cambio suena al instante.
- **Pedales y asignaciones:** elige qué enciende o apaga cada pedal.
- **Agregar efectos** desde toda la librería de la GT-100.
- **Guardar con WRITE:** antes de reemplazar un patch, la app guarda un respaldo del anterior.
- **Emular NAM:** carga una captura `.nam` y la app busca la combinación de ampli, gabinete y micrófono de tu GT-100 que más se le parece, con su porcentaje de coincidencia. También puede corregir con el EQ.

> La GT-100 **no carga capturas NAM**: la app ajusta los amplis que ya trae la pedalera para acercarse a ese tono. La coincidencia depende de cada captura. La captura no sale de tu teléfono.

## Estado

Probado con una GT-100 (firmware 2), un transmisor MIDI Bluetooth y un Xiaomi Redmi Note 13. En otros equipos puede fallar; si te pasa, cuéntame qué teléfono y qué transmisor usas.
