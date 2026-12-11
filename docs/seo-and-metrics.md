# SEO y medición del sitio público

El origen del piloto es `https://srv44139-206152.vps.etecsa.cu`. Para otro
despliegue, configura `NUXT_PUBLIC_SITE_URL` **antes de compilar y al ejecutar**.
También se admite `NUXT_SITE_URL` durante la compilación. Usa un origen HTTPS
sin rutas, credenciales ni parámetros. No se deriva del Host de la petición.
Si cambia el dominio, vuelve a compilar: el HTML prerenderizado conserva el origen.

La portada, Acerca de y las siete páginas de la guía reciben canonical sin
parámetros, `og:url` e imágenes sociales absolutas. Reutilizan el JPEG de RankUp
de 1200 × 630, con datos ficticios; no dependen de generar tarjetas en ejecución.
`/sitemap.xml` contiene solo esas nueve páginas. `/robots.txt` declara el sitemap
y excluye la API del rastreo. No bloquea el acceso de los robots a las páginas
de autenticación: deben poder leer sus etiquetas `noindex`.

Las rutas `/pricing`, `/blog`, sus artículos y `/changelog` se eliminaron junto
con sus colecciones y contenido de demostración. Deben responder 404 después de
una compilación nueva. No se redirigen a la portada porque no existe un contenido
equivalente. La configuración de caché y el artefacto del despliegue deben
reemplazarse al publicar para no seguir sirviendo los archivos antiguos.

Al añadir una página a la guía, actualiza `publicPagePaths` en
`shared/utils/public-site.ts`. El test `tests/public-site.test.mjs` comprueba
que la guía publicada esté incluida y que las rutas privadas queden fuera.

## Indexación de páginas privadas

La aplicación aplica `noindex` de forma reactiva a cualquier ruta con layout
`dashboard`, layout `auth` o middleware `auth`, incluso si la página no lo
declara individualmente. Al volver a una página pública, esa política se retira.
Las rutas privadas existentes comparten además `X-Robots-Tag: noindex` y
`Cache-Control: private, no-store`, sin prerender. La autenticación y los permisos
siguen siendo la protección de acceso: estas etiquetas solo controlan buscadores.
`tests/search-indexing.test.mjs` recorre todas las rutas protegidas y comprueba
que conserven la cabecera, no-store y exclusión de prerender. Las páginas de error
también llevan `noindex`.

## Carga inicial y búsqueda

El índice de búsqueda de la guía se consulta únicamente cuando se abre el buscador,
se reutiliza después y puede reintentarse tras un error al volver a abrirlo. No
se descarga al arrancar una página pública o privada. El buscador sigue montado
para conservar el atajo de teclado. La captura de la portada se solicita con
prioridad alta y carga inmediata; las demás capturas conservan carga diferida.

Los exportadores de Excel y PDF ya se importan bajo demanda. Una advertencia de
chunk grande no demuestra que ese chunk forme parte de la carga inicial: revisar
la red antes de proponer cambios de particionado. Las puntuaciones de Lighthouse
y los Core Web Vitals de producción requieren una medición posterior al despliegue.

## Medición propia, sin proveedor externo

`NUXT_PUBLIC_RANKUP_METRICS_ENABLED` habilita o deshabilita la medición tanto
en cliente como en servidor. Está habilitada por defecto; usa `false` para
desactivarla y vuelve a compilar si hay páginas prerenderizadas. El plugin no
mide en desarrollo y respeta Do Not Track y Global Privacy Control.

Se registran visitas a las nueve páginas públicas y LCP, INP y CLS con la
librería oficial `web-vitals`. El grupo móvil/escritorio corresponde al ancho
del viewport inicial, con corte en 768 px. Los vitals se atribuyen al documento
inicial; después de una navegación Nuxt no se mezclan con otras páginas. Las
visitas sí siguen la navegación entre páginas públicas.

Los callbacks tardíos de vitals se descartan si el visitante ya cambió de ruta.
El p75 describe esa muestra de documentos, no todas las visitas registradas;
puede excluir a quienes navegan pronto. No se utiliza para afirmar que todo el
tráfico supera los objetivos de Core Web Vitals.

No se capturan rutas privadas, queries, fragmentos, referrer, textos, notas,
nombres, correos, cuentas, IP ni cookies. Las peticiones omiten credenciales.
Cada vital lleva el ID efímero de esa medición para deduplicar sus revisiones;
no identifica una persona ni se conserva entre visitas. El receptor valida
origen, campos, rutas y valores, limita cada cuerpo a 2 KiB y admite como máximo
6000 peticiones por minuto por proceso, sin almacenar direcciones de visitantes.

El servidor emite una línea JSON con `source: rankup-metrics` por evento. En el
VPS, systemd recoge stdout en el journal. La persistencia y retención del journal
son configuración del servidor: verifica ambas y usa un período acotado, por
ejemplo 14 días. El código no configura ni cambia el servidor remoto.

Para obtener visitas y p75 por página, viewport y métrica, desde una copia del
proyecto con Node 24 y dependencias instaladas:

```bash
journalctl -u rankup --since '7 days ago' -o cat | node scripts/site-metrics-report.mjs
```

O exporta únicamente las líneas JSON de métricas y pásalas por stdin. El informe
ignora otros logs y eventos inválidos, y conserva la última revisión de cada
medición. No sumes valores de vitals ni interpretes visitas como usuarios únicos.
Las visitas son estimaciones: bloqueadores, bots y envíos perdidos pueden
alterarlas. La comprobación de origen no autentica a un navegador frente a bots.

Objetivos p75: LCP ≤ 2500 ms, INP ≤ 200 ms, CLS ≤ 0,1. Antes de extraer
conclusiones comprueba el tamaño de muestra. Un informe vacío no significa
rendimiento aprobado. Search Console, adquisición orgánica, usuarios activos,
embudos académicos y un panel histórico quedan fuera de esta instrumentación.

## Verificación del despliegue

- Comprueba HTTPS, canonical e imágenes sociales en el HTML recibido.
- Verifica que las nueve URLs del sitemap devuelvan 200 y las retiradas, 404.
- Navega por una página pública, interactúa y ocúltala para finalizar los vitals.
  Revisa `POST /api/metrics` y su respuesta 204; una ruta privada no debe medirse.
- Con la medición deshabilitada o DNT/GPC activo no deben salir peticiones.
- Comprueba los logs de métricas y genera el informe; después mide móvil y
  escritorio con Lighthouse y contrasta datos de campo cuando haya muestra.
