# Convenciones de UI académica

## Referencia visual

La referencia es [Aulas y supervisores](../app/features/classrooms/views/ClassroomsList.vue). Reutilizar su
jerarquía: cabecera con título y explicación, secciones `UCard`, formularios con
`UFormField`, etiquetas visibles, estados `UBadge` y separación discreta.

El tema existente usa `primary: blue` y `neutral: slate` en
[app.config.ts](../app/app.config.ts), con Public Sans y variables de Nuxt UI en
[main.css](../app/assets/css/main.css). Usar `text-muted`, `text-highlighted`,
`border-default`, `bg-elevated` y colores semánticos `primary`, `success`,
`warning`, `error`, `neutral`. No añadir colores literales en los componentes.

Mantener espaciado de la escala existente, superficies contenidas y layout
adaptable. Usar el ancho disponible sin máximos propios en las tablas y alinear las barras con Aulas. `CustomTabs` y `CustomTable` centralizan paneles, filtros aplicados, selección y paginación de diez.

## Listados, detalle y acciones

Las tablas muestran información, selección y navegación al detalle. **No colocar
botones de acción en filas, celdas ni columnas de acciones**, tampoco menús que
oculten esas mismas acciones. Situar guardar, enviar, certificar y devolver en
la cabecera, barra de selección o panel de detalle. La selección puede usar
checkboxes; debe indicar su alcance y el número de elementos elegidos.

Para formularios de captura, agrupar los campos de un ciclo o asignatura y usar
una barra de acciones externa. En listados no tabulares, seguir la composición
de Aulas: identidad, contexto, estado y acciones diferenciadas. No convertir
una tabla en una colección de tarjetas solo para conservar botones por fila.

El control `table-action-slot` del perfil detecta nombres habituales de slots;
no es un parser de Vue y no detecta todos los botones dentro de tablas. La
revisión de componentes y la QA deben comprobar también tablas nativas, slots
con otros nombres y componentes anidados.

## Guardado, envío y certificación sin saltos

- Mantener el listado montado durante las mutaciones. La carga inicial y una
  actualización de fondo no deben sustituir toda la pantalla por un spinner.
- Actualizar únicamente las entidades confirmadas por el servidor. Evitar una
  descarga completa después de cada guardado o envío; un refresco explícito o
  una reconciliación necesaria deben conservar foco, selección, scroll y entradas.
- Conservar cambios locales que el alumno haya escrito mientras una petición
  estaba en curso. Vincular respuestas a su matrícula, examen y versión de edición.
- Evitar peticiones duplicadas sobre la misma operación sin bloquear campos
  independientes. Un fallo conserva los valores y permite reintentar.
- No presentar el éxito hasta recibir confirmación. Si el resultado es incierto,
  reconciliarlo antes de repetir una operación que pueda duplicarse.
- Usar validación junto al campo; reservar los toasts para el resultado de la
  operación. No mostrar confirmación modal por cada borrador o envío ordinario.
- Reservar las confirmaciones para decisiones relevantes, como una certificación
  irreversible o una selección de certificaciones. Una confirmación conjunta no
  elimina la validación ni la auditoría individual de cada nota.
- La devolución requiere motivo y contexto visible. Mostrar resultados por nota
  si una operación conjunta admite éxitos y fallos parciales.

Verificar con el panel de red el número de solicitudes de cada interacción y
con teclado que guardar no devuelve al inicio de la pantalla ni pierde el foco.

## Contexto académico y accesibilidad

El progreso debe identificar qué se cuenta: ciclo, asignatura o período. Cuando
se implementen ciclos, separar evaluaciones futuras de las pendientes del ciclo
actual. Distinguir sin registrar, borrador, en revisión, devuelta y certificada.

La participación explica el siguiente paso concreto sin exponer datos de otros
alumnos. Mantener alias, consentimiento y umbral de privacidad. Los borradores
privados no se muestran al supervisor. La elegibilidad y la puntuación vienen
de reglas validadas en servidor, no de un promedio de las notas que la UI tenga
cargadas.

Los controles necesitan nombre accesible, foco visible y estados de error y
carga. No comunicar un estado solo mediante color. Probar formularios con teclado
y en móvil, conservando etiquetas y evitando desbordamientos horizontales.

Estas son las convenciones para la implementación siguiente; crear el perfil
no implica que las pantallas existentes ya las cumplan todas.
