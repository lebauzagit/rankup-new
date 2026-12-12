# Certificación de notas

## Rectificación excepcional

La revisión ordinaria no puede editar certificados. Solo una cuenta designada
explícitamente en `rankup_ranking_internal.correction_officers` puede invocar
`POST /api/grades/correction` con original (UUID de la certificación de origen),
expected (valor vigente), score (valor corregido), reason y confirmed verdadero.
El permiso no se concede al administrador del catálogo ni al supervisor por su
rol. La operación no permite autocorrección. Conserva el valor anterior, motivo,
autor y fecha en grade_corrections, actualiza las copias reconocidas y vuelve a
publicar las clasificaciones afectadas. Un conflicto de valor exige revisar
el expediente antes de reintentar. No hay cuentas designadas por defecto.

El alumno envía una copia de su nota y del máximo de la evaluación. Cambiar un
borrador no altera esa copia. Cada intento conserva su historial y cada decisión
registra autor y fecha. Una certificación no se edita desde este flujo.

## Bandeja del supervisor

La vista de `app/features/grade-review/` muestra únicamente solicitudes de las
aulas asignadas. Se cargan primero las más antiguas, en páginas de 20. **Cargar
más notas** amplía los datos disponibles y conserva la selección. Los filtros
actúan sobre las notas cargadas, no sobre pendientes que aún no se han descargado.

Filtra por alumno/aula/evaluación, ciclo y asignatura. El filtro de ciclo respeta
la escuela y las aulas asignadas, aunque otras escuelas compartan catálogo.
Comprueba el nombre declarado, escuela, grado, aula, período y referencia de
matrícula contra el registro escolar. Los homónimos no sustituyen esa referencia.

Las filas solo contienen selección e información. El panel **Revisar selección**
recoge las notas elegidas, limitadas al filtro aplicado. El
contexto escolar y la referencia aparecen igualmente en la confirmación.

- **Certificar selección** abre una única confirmación del conjunto. Cada nota
  conserva su propia auditoría, aunque se resuelvan hasta 100 en una operación.
- Para devolver, escribe el motivo en el panel y pulsa **Devolver para corregir**.
  Ese motivo se aplica a todas las notas seleccionadas y es obligatorio.
- La devolución permite al alumno corregir y reenviar. No modifica certificaciones.

`POST /api/grades/review-batch` usa `rankup_review_grade_batch`, con permisos del
supervisor y triggers de auditoría. Si una nota ya no está pendiente o pertenece
a otra aula, se revierte toda la selección. Ante conflicto hay que actualizar y
volver a comprobarla. Un fallo temporal conserva la selección para reintentar.

Tras el éxito solo se retiran las notas resueltas; no se vuelve a descargar toda
la bandeja ni se reemplaza la pantalla por un spinner. **Actualizar bandeja**
es explícito. Si la respuesta es incierta no se anuncia éxito.

## Permisos y ranking

Los borradores privados nunca se comparten. Un estudiante no certifica, un
supervisor no decide sobre su propio resultado y otras aulas no leen ni resuelven
solicitudes ajenas. Los roles académicos continúan siendo excluyentes. Una cuenta
administradora del catálogo no obtiene por ello acceso a borradores.

En rankings con ciclos se requieren todas las certificaciones del conjunto cerrado
y publicado; las evaluaciones futuras no bloquean la participación. Certificar
una nota después del cierre permite completar ese corte. No hace falta esperar a
toda el aula. Las tablas tradicionales sin ciclos requieren el período completo.

## Verificación

`tests/progressive-grades-rls.mjs` comprueba decisiones atómicas, permisos por aula,
registro individual, ciclos, puntuación y privacidad con PGlite aislado.
`tests/certification-rls.mjs` conserva la cobertura del flujo individual original.
`tests/grade-review-input.test.mjs`, `grade-review-feedback.test.mjs` y
`grade-review-groups.test.mjs` cubren los contratos y utilidades existentes.

Probar guardar/enviar como alumno, devolver con motivo como supervisor, corregir,
reenviar y certificar una selección. Comprobar que una nota futura ausente no
excluye un ciclo completo, pero una nota del propio ciclo sin certificar sí.
La corrección administrativa de certificaciones queda fuera de este cambio.

La pestaña Por alumno conserva el listado, breadcrumb y navegación entre alumnos. Sus acciones se muestran en un detalle exterior. Certificar selección usa `CustomTable`, filtros con borrador y páginas de diez; cargar más conserva las notas seleccionadas que sigan en el filtro.
