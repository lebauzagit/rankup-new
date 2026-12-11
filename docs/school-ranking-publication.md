# Publicar un ranking escolar

## Publicación por ciclos

1. Crea el borrador escolar con aulas de la misma escuela, grado y período.
2. Abre el nombre de la escuela de ese ranking. Los rankings configurados antes
   de esta herramienta ofrecen el nombre de la escuela, sin exigir recrear aulas o
   matrículas ni completar primero el período. En **Ciclos de competición**, pulsa
   **Nuevo ciclo**, escribe el nombre y selecciona sus evaluaciones. Puedes filtrar
   por asignatura y tipo; **Seleccionar filtro** incluye todas las coincidencias,
   no solo la página visible. Las acciones están fuera de la tabla.
3. Pulsa **Guardar ciclo**. Se admite un borrador incompleto para seguir editando.
4. Cuando estén representadas todas las asignaturas con los mismos tipos de
   componente, guarda las modificaciones, marca la revisión y **Cerrar ciclo
   guardado**. El nombre y el conjunto guardado quedan fijados.
5. Pulsa **Comprobar participantes del ciclo**. Solo cuenta el conjunto cerrado,
   la matrícula aprobada y la participación aceptada por cada alumno.
6. Con el mínimo de participantes, confirma **Publicar ciclo**. La base vuelve a
   contar y rechaza una vista previa obsoleta. Ese corte pasa a ser el activo;
   no hace falta completar el resto de los meses ni los exámenes futuros.

El cierre no publica automáticamente. Publicar un nuevo corte no borra las
consultas de los anteriores. Para corregir un conjunto cerrado se prepara otro
ciclo; no se altera silenciosamente el resultado publicado.

Se requiere permiso administrativo del catálogo. Crear y cerrar ciclos no amplía
los permisos sobre notas privadas. La migración de ciclos debe estar aplicada.
El listado conserva los 100 borradores gestionados más recientes y añade hasta
100 rankings del catálogo general, sin duplicarlos. Los borradores recién creados
no desaparecen aunque queden fuera de ese corte alfabético del catálogo general.

## Publicación tradicional del período completo

1. En **Aulas y supervisores**, crea las aulas con el plan activado que corresponde.
2. En **Publicar ranking escolar**, elige de una a 100 aulas de una misma escuela, grado y período. Guarda el borrador privado. El conjunto de aulas queda fijo en esta versión.
3. Abre **Vista previa**. Muestra las aulas y únicamente el total de participantes válidos: matrícula aprobada, todos los exámenes certificados y participación aceptada por el estudiante.
4. Con tres o más participantes, marca la confirmación y pulsa **Publicar ranking**. La base comprueba de nuevo las condiciones y pide otra vista previa si el total cambió.

Por ejemplo, con dos matrículas válidas y una nota pendiente, no se puede publicar. Si se certifica el último examen y el estudiante aceptó participar, el total sube a tres: vuelve a abrir la vista previa y confirma.

Se requiere permiso de administración del catálogo. Los estudiantes con sesión iniciada solo pueden consultar rankings publicados. El listado público muestra posición, alias y puntuación final. Si el total cae por debajo de tres tras publicar, el ranking deja de mostrar filas. La vista previa no incluye identidades ni notas individuales. No se modifican los rankings anteriores ni se publican rankings al crear aulas. Este paso no cambia datos de matrícula ni certificación.

La tabla mantiene el estilo de Aulas (`CustomTable` y `CustomTabs`): el nombre de escuela abre el diálogo de ciclos y vista previa. La creación de borradores se realiza en un modal. No hay botones de acción en las celdas. Los seminarios compartidos requieren `20261211100000_rankup_shared_ranking_cycles.sql`, que expande la cobertura del snapshot sin exigir capturas duplicadas. Esta migración correctiva está pendiente en Dev.
