# Protop

Estudio de animación cuadro a cuadro (prueba de lápiz) para **computadora** (Windows, Mac, Linux) y **tablet Android**.
Dibuja con el lápiz o la tableta gráfica (con presión), dale tiempo a cada dibujo y míralo moverse.

## Descargas

Última versión: https://github.com/riuk1126/protop/releases/latest

- Windows: `Protop-Setup.exe`
- Mac: `Protop-Mac.dmg` (la primera vez: clic derecho → Abrir)
- Linux: `Protop-linux.AppImage` o `Protop-linux.deb`
- Tablet Android: `Protop.apk`

## Cómo se actualiza

Los dos caminos llegan a la PC y a la tablet al mismo tiempo:

1. **Actualización de la app** (lo normal): sube la versión en `package.json` (por ejemplo 1.0.1) y sube los cambios de `app/` a `main`.
   El flujo «Publicar actualización» publica el paquete en GitHub Pages y las apps instaladas muestran el botón
   «Actualización 1.0.1» arriba a la derecha. Se instala desde adentro.
2. **Instaladores nuevos** (solo si cambia `desktop/` o `movil/`): sube también `protop.minShell` en `package.json`
   y sube el cambio con `[instaladores]` en el mensaje (o crea la etiqueta `v1.0.1`). Con `[apk]` solo se rearma el APK. Se arman de nuevo el .exe, .dmg, AppImage, .deb y el APK.

La firma del APK está en el secreto `ANDROID_KEYSTORE` del repositorio (no se guarda en el código).
Usa siempre la misma firma: si cambia, Android obliga a desinstalar y se pierden los proyectos de la tablet.

## Estructura

- `app/` la app (la misma en todos lados): editor, pinceles, formas, línea de tiempo, X-Sheet, exportar.
- `desktop/` programa de computadora (Electron) con su pantalla de carga.
- `movil/` APK de Android (Capacitor).
- `scripts/` versión y paquete de actualización.
