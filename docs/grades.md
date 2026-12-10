# Notas privadas (primer paso)

Un alumno con matrícula aprobada puede registrar y corregir su propio
resultado de cada examen. Puede dejar otros exámenes sin notas. Un borrador
no está certificado: no es visible para otras cuentas, incluida la del
responsable, y no interviene en el ranking. La [certificación](certification.md) comparte solo una copia cuando el alumno la envía a revisión.

El catálogo es común a todas las aulas de un grado y período. En el piloto
se usa la misma etiqueta de grado en el catálogo y las aulas, y el mismo
código de período. El administrador carga materia, examen y nota máxima
en rankup_exams. Todavía no hay pantalla de administración del catálogo.
No cambies la escala de un examen una vez que haya notas guardadas.
Cada examen puede tener su propio máximo; se aceptan notas desde cero
hasta ese máximo, con hasta dos decimales. La pantalla acepta coma o punto.
El piloto lista hasta 20 matrículas aprobadas y 100 exámenes por matrícula.

La base comprueba la matrícula, el curso, el período, la escala y la
propiedad de cada borrador. La operación de guardado usa los permisos de la
sesión del alumno; no eleva privilegios. No se añaden tablas ni endpoints
públicos de resultados. La regla futura sigue siendo certificar todos los
exámenes del período antes de aparecer en el ranking oficial, usando solo alias.

Para probar: iniciar sesión como alumno con matrícula aprobada, guardar
una nota dejando otro examen en blanco, recargar, editar el borrador y
confirmar que un responsable u otro alumno no pueden ver la nota ajena.

## Verificación del piloto (2026-12-05)

El formulario rechazó 21 de 20. Guardó 16,5 de 20 como borrador,
lo conservó al recargar y permitió corregirlo a 17,25, dejando el segundo
examen sin registrar. La suite de PostgreSQL, en una base aislada, confirma
que no se leen ni se editan notas ajenas y que no se permite guardar para
una matrícula pendiente ni usar exámenes de otro grado o período.


## Vista de notas por asignatura

La pantalla Notas resume las evaluaciones cargadas para la matrícula: certificadas, en revisión y por hacer. «Por hacer» incluye evaluaciones sin nota, borradores y notas devueltas. El resumen no cambia al filtrar.

Selecciona una asignatura para ver solo sus evaluaciones. En escritorio se usa el índice lateral; en pantallas estrechas, el selector Asignatura. El filtro Mostrar acota el detalle sin ocultar otras asignaturas del índice. El contador de cada materia indica cuántas evaluaciones están certificadas. Guardar un borrador y enviarlo a revisión siguen siendo acciones separadas; la cola del supervisor no cambia.

Guardar y enviar a revisión admiten los identificadores UUID canónicos que
PostgreSQL entrega, incluidos los del lote demo. El formato de las notas y los
permisos siguen igual: la base comprueba que la matrícula sea propia y esté
aprobada, y que la evaluación corresponda al grado y período. La prueba
`tests/grade-input.test.mjs` cubre el caso de Español · Sistemática 1 del lote.
