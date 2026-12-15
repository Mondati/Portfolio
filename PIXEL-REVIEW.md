# Revisión del tema Pixel

Implementación para el sitio estático existente, sin frameworks, dependencias de ejecución ni cambios en los scripts de selección/persistencia. Se agrega `pixel` a las opciones que valida el selector existente. La clave sigue siendo `portfolio-theme` y el atributo sigue siendo `data-theme` en `<html>`.

Todos los estilos Pixel están bajo `:root[data-theme="pixel"]`. La única regla compartida nueva oculta la escena de forma predeterminada. Las variables comunes cubren navegación, Sobre mí, Formación, Proyectos, Tecnologías, Contacto y footer. No se cambiaron los textos, enlaces, CTA ni la cantidad de encabezados h1. El contacto existente funciona mediante enlaces `mailto:`; no hay un formulario que migrar.

La escena es un `<img>` independiente con dimensiones reservadas y ajuste `contain`; aparece debajo del contenido hasta 850 px. El retrato anterior sigue apareciendo en los otros seis temas. Fuente local con caracteres españoles para el nombre, títulos breves y etiquetas; Inter para navegación, enlaces y texto extenso. Los botones usan sombras escalonadas, sin recortar el foco. Se conserva `min-height: 100vh; min-height: 100dvh` y el crecimiento natural del hero.

Las partículas conservan el motor, geometría, cantidad, velocidades, límite de FPS, observación de preferencias y un único canvas. Los colores se actualizan mediante las variables que ya leía el motor. Pixel aplica opacidad 0,22 al contenedor, manteniendo el z-index -1 dentro del contexto aislado del body. Al salir de Pixel, la opacidad vuelve a 1. La preferencia de movimiento reducido conserva el comportamiento previo: oculta y detiene las partículas.

Por indicación posterior del usuario, se eliminó el botón «Pausar fondo / Activar fondo» de todos los temas, junto con sus estilos y listeners. Se conservan las suspensiones automáticas del motor por movimiento reducido, ahorro de datos, pestaña oculta y menú móvil abierto.

## Recursos

- `assets/images/pixel-workspace.webp`: 1254 × 1254, 186.112 bytes. Procedencia, referencias y prompt completo en `assets/images/pixel-workspace.md`.
- `assets/fonts/pixelify-sans.woff`: 30.168 bytes; licencia y procedencia en `assets/fonts/`.
- Rutas relativas verificadas sirviendo el sitio bajo `/Portfolio/`.

## Validación reproducible

Resultado de la revisión: suite completa aprobada en Chrome, sin errores de consola, warnings del navegador ni recursos HTTP fallidos. Contraste mínimo de texto/acento 6,07:1 sobre las superficies y 4,78:1 considerando la partícula más luminosa; bordes 3,52:1. Se ejecutó nuevamente después de eliminar el control de fondo.

No existe un proceso de compilación, hidratación ni una suite previa en este repositorio. `tests/pixel.cjs` usa Playwright disponible en el entorno de revisión; no agrega paquetes al proyecto. Requiere Node, Chrome y una instalación externa de Playwright.

Desde la carpeta padre, servir el directorio que contiene `Portfolio`:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Desde el repositorio, con `PLAYWRIGHT_MODULE` apuntando a la instalación disponible si no se resuelve como módulo:

```powershell
$env:PLAYWRIGHT_MODULE = 'ruta/a/playwright'
node tests/pixel.cjs
```

Opcional: `PORTFOLIO_URL` cambia la URL y `PIXEL_REVIEW_DIR` la carpeta de evidencias. Por defecto se escriben capturas y `results.json` en la carpeta temporal del sistema, subdirectorio `portfolio-pixel-review`.

Comprobaciones:

- Selección y recarga de los siete temas; un único canvas animado; alternancia exclusiva retrato/escena y restauración de opacidad.
- Salida de Pixel hacia cada tema anterior y comparación de estilos calculados con el HTML/CSS de `HEAD`: colores, tipografías, dimensiones, retícula, controles, bordes y sombras.
- 360, 768 y 1440 px: geometría del hero y secciones, imagen completa, sin overflow horizontal ni solapamiento entre contenido e ilustración.
- Zoom: ampliación CSS al 200 % en esos tamaños y reflujo equivalente con viewports CSS de 180, 384 y 720 px. Es una simulación automatizada; no se accionó el control de zoom de la interfaz del navegador.
- Recorrido Tab completo en los tres tamaños, nombres accesibles, foco visible y sin obstrucción, selector con Enter/Shift+Tab/Escape, foco contenido en menú móvil y traslado de foco a la sección elegida.
- Reducción de movimiento al cambiar la preferencia en vivo y ausencia del botón de fondo en todos los temas.
- Contraste de texto/acento sobre las tres superficies, bordes, y composición del píxel más luminoso de una partícula sobre el hero.
- Colores forzados, almacenamiento inválido/bloqueado y contenido visible sin JavaScript.
- Consola, fallos de red y respuestas HTTP de error, incluyendo fuentes e iconos de los CDN existentes.
- Sintaxis JavaScript con `node --check` y revisión de whitespace con `git diff --check`.

La comparación con `HEAD` está pensada para revisar este cambio antes de integrarlo. La validación automatizada no sustituye una evaluación con un lector de pantalla real ni la aprobación personal de la semejanza del retrato.
