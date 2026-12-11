# Captura de notas por ciclos

Un alumno con matrícula aprobada puede capturar progresivamente sus resultados.
El borrador es privado: el supervisor solo recibe la copia enviada a revisión.
Se aceptan notas entre cero y el máximo, con hasta dos decimales y coma o punto.
El catálogo se configura en [Planes académicos](academic-catalog.md).

## Organización de la vista

Notas se organiza como feature en `app/features/student-grades/`; su ruta solo
compone la vista y declara metadatos. Las lecturas y mutaciones del servidor
viven en `server/features/student-grades/`.

La vista abre el último ciclo cerrado, o el primero abierto si no hay cierres.
**Todo el período** permite consultar el conjunto completo. Los contadores se
refieren al ciclo: las evaluaciones futuras no aumentan las pendientes del corte.
Asignatura y Estado filtran el listado sin modificar ese resumen. Cada página
muestra 10 evaluaciones. La API pagina el catálogo, borradores y envíos de 200 en
200, en vez de truncarlos a los primeros 100; falla explícitamente sobre 10 000.
Se ofrecen hasta 20 matrículas activas o históricas.

## Guardar y enviar

1. Selecciona matrícula, ciclo y, si lo necesitas, asignatura y estado.
2. Captura varias notas. **Guardar cambios** guarda hasta 100 ediciones del ciclo,
   incluso fuera del filtro actual. Los borradores siguen siendo privados.
3. Marca las notas listas y pulsa **Enviar seleccionadas**. Guarda y envía solo
   la selección, con un máximo de 100 por operación. No abre un modal ordinario.
4. La selección se conserva entre páginas y se limita al filtro aplicado; cambiar de matrícula o ciclo
   la limpia. Las entradas locales permanecen mientras la página siga abierta.
5. Una devolución muestra el motivo junto a la evaluación. Corrige, selecciona y
   vuelve a enviar. Las notas pendientes o certificadas no se editan en este flujo.

Las tablas contienen selección, datos y campos. Guardar y enviar están en una
barra externa. El historial de una matrícula trasladada es de solo lectura y
conserva las certificaciones reconocidas compatibles.

## Sin saltos ni descarga completa por interacción

`POST /api/grades/batch` recibe `{enrollmentId,submit,items:[{examId,score}]}`.
La RPC `rankup_process_grade_batch` valida propiedad, matrícula, escala, duplicados
y tamaño, usando los permisos de sesión. Guarda y envía en una transacción: un
error revierte todo el lote. Devuelve las notas y copias de envío canónicas.

La UI actualiza únicamente esas entidades; no ejecuta `refresh()` después de
guardar o enviar y mantiene montado el listado. Cada entrada tiene una revisión:
solo se limpia la versión enviada, conservando pulsaciones posteriores. Una
respuesta de otra matrícula nunca se aplica al catálogo actual.

Durante un guardado pueden seguir editándose los campos. Durante el envío se
bloquean los campos seleccionados para no modificar lo que se está certificando.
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
`20261211074329_rankup_ranking_cycles.sql`, mediante el proceso autorizado de Dev.
La sesión web no usa una clave privilegiada.

- `tests/grade-input.test.mjs`: formato y UUID almacenados.
- `tests/grade-batch-input.test.mjs`: contrato y límites de lote.
- `tests/grade-workspace.test.mjs`: reconciliación, cero, revisiones y matrícula.
- `tests/progressive-grades-rls.mjs`: atomicidad, RLS, reintentos y ranking temprano
  en PGlite aislado con todas las migraciones.

En navegador comprobar foco y scroll al guardar, pulsaciones posteriores durante
la petición y ausencia de GET completo tras guardar o enviar.

Los seminarios compartidos conservan `shared_subjects`: una sola captura cuenta en sus asignaturas. `CustomTable` centraliza filtros con aplicación explícita y paginación de diez. La ruta compone alumno y supervisor sin imports entre features.
