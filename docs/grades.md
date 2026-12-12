# Captura de notas por período

En un corte oficial vigente, **Enviar evaluaciones del corte** valida y envía
solo sus campos editables del formulario activo. Cambia el corte en Tu próximo
reto. Los demás valores locales se conservan. Se reutiliza la transacción por
lote y el supervisor sigue certificando las copias enviadas.

Un alumno con matrícula aprobada puede capturar progresivamente sus resultados.
El borrador es privado: el supervisor solo recibe la copia enviada a revisión.
Se aceptan notas entre cero y el máximo, con hasta dos decimales y coma o punto.
El catálogo se configura en [Planes académicos](academic-catalog.md).

## Organización de la vista

Notas se organiza como feature en `app/features/student-grades/`; su ruta solo
compone la vista y declara metadatos. Las lecturas y mutaciones del servidor
viven en `server/features/student-grades/`.

Cada alumno tiene un formulario por matrícula y período de captura, con todas
las asignaturas previstas para ese momento. Se abre el primero con notas por
completar; el selector y Anterior/Siguiente permiten recorrerlos conservando las
entradas locales. Los campos usan etiquetas, escala, estado y motivo de devolución.
Anterior/Siguiente enfoca el título del siguiente formulario y lo lleva a la vista.
No hay selección de filas ni paginación dentro del formulario.

Los planes nuevos tienen diez formularios: sistemáticas de septiembre, octubre
y noviembre; primer parcial (septiembre–diciembre); sistemáticas de enero,
febrero y marzo; segundo parcial (enero–abril); sistemáticas de mayo; y finales
(mayo–junio), con captura sugerida al principio de julio. Las fechas se ajustan
antes de activar el plan y no bloquean la captura por fecha. Período evaluado y
fecha de captura son datos distintos. Los planes activados anteriores conservan
todas sus evaluaciones, agrupadas sin eliminar sistemáticas ni cambiar rankings.

Los ciclos del ranking se consultan por separado, en **Tu próximo reto**. Un
formulario no crea ni cierra un ciclo y competir sigue siendo voluntario. La API
pagina el catálogo, borradores y envíos de 200 en 200; falla explícitamente sobre
10 000. Se ofrecen hasta 20 matrículas activas o históricas.

## Guardar y enviar

1. Selecciona matrícula y formulario de captura.
2. **Guardar borrador** guarda las ediciones del formulario actual, aunque falten
   asignaturas. El borrador sigue siendo privado.
3. **Enviar formulario** valida todas sus notas editables y las guarda/envía en
   un único lote. Si falta una nota o es inválida, no envía ninguna y enfoca el
   primer error. Un cero válido cuenta como nota registrada.
4. Cambiar de formulario o matrícula conserva entradas locales mientras siga
   abierta la página. Guardar un formulario no envía ni limpia otro.
5. Una devolución muestra el motivo. Corrige y vuelve a enviar; las notas
   pendientes o certificadas se omiten del envío y permanecen bloqueadas.

Cada asignatura se presenta como campo del formulario. El límite del lote sigue
siendo 100: los grupos antiguos más grandes se dividen en partes estables de hasta
100, sin ocultar evaluaciones. Los seminarios
compartidos se capturan una sola vez para todas sus asignaturas.
El historial de una matrícula trasladada es de solo lectura y
conserva las certificaciones reconocidas compatibles.

## Sin saltos ni descarga completa por interacción

`POST /api/grades/batch` recibe `{enrollmentId,submit,items:[{examId,score}]}`.
La RPC `rankup_process_grade_batch` valida propiedad, matrícula, escala, duplicados
y tamaño, usando los permisos de sesión. Guarda y envía en una transacción: un
error revierte todo el lote. Devuelve las notas y copias de envío canónicas.

La UI actualiza únicamente esas entidades; no ejecuta `refresh()` después de
guardar o enviar y mantiene montado el formulario. Cada entrada tiene una revisión:
solo se limpia la versión enviada, conservando pulsaciones posteriores. Una
respuesta de otra matrícula nunca se aplica al catálogo actual.

Durante un guardado pueden seguir editándose los campos. Durante el envío se
bloquean los campos del formulario para no modificar lo que se está certificando.
Reintentar el mismo envío devuelve la copia activa sin duplicarla; otro valor
produce conflicto. Un conflicto exige **Actualizar estados**, una acción explícita
que conserva entradas locales. Las respuestas no confirmadas conservan los valores
para reintentar. No se almacenan notas privadas en localStorage.

## Participación

Se necesitan las certificaciones del conjunto del ciclo cerrado y publicado,
matrícula vigente, participación voluntaria y umbral de privacidad. Las notas
futuras no excluyen al alumno. Los rankings tradicionales sin ciclos siguen
exigiendo el período completo. Ver [ranking](ranking.md) y
[certificación](certification.md).

## Migraciones y comprobación

Aplicar antes de usar esta UI `20261211074320_rankup_grade_batches.sql` y
`20261211074329_rankup_ranking_cycles.sql`, además de
`20261211193000_rankup_capture_periods.sql`, mediante el proceso autorizado de Dev.
La sesión web no usa una clave privilegiada.

- `tests/grade-input.test.mjs`: formato y UUID almacenados.
- `tests/grade-batch-input.test.mjs`: contrato y límites de lote.
- `tests/grade-workspace.test.mjs`: reconciliación, cero, revisiones y matrícula.
- `tests/useGradeWorkspace.test.mjs`: cambios entre formularios, envío completo,
  estados bloqueados, reintentos y pulsaciones durante el guardado.
- `tests/capture-calendar.test.mjs` y `tests/capture-forms.test.mjs`: calendario,
  fechas configurables, seminarios y conservación de planes anteriores.
- `tests/capture-periods-rls.sql`: activación, requisitos de ranking y alias propio,
  ejecutado por el runner progresivo.
- `tests/progressive-grades-rls.mjs`: atomicidad, RLS, reintentos y ranking temprano
  en PGlite aislado con todas las migraciones.

En navegador comprobar foco y scroll al guardar, pulsaciones posteriores durante
la petición y ausencia de GET completo tras guardar o enviar.

La ruta compone alumno y supervisor sin imports entre features. La certificación
del supervisor conserva su cola y sus permisos existentes.
