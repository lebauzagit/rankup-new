# Vinculación a un aula y traslados en RankUp

Estado: criterio acordado para la próxima implementación. La [documentación del piloto](enrollment.md) describe la interfaz y las reglas actuales.

## Qué confirma RankUp

La matrícula oficial ocurre en la escuela. Antes del comienzo del curso en septiembre, el alumno presenta su documentación y la escuela le asigna un aula. RankUp no matricula en una escuela ni asigna aulas: verifica y registra el aula que la escuela ya le asignó. Un alumno que crea su cuenta después de septiembre también puede confirmar su aula.

En RankUp, un aula **abierta a solicitudes** acepta solicitudes de vinculación; una **cerrada a solicitudes** no acepta nuevas. Esto no representa el calendario de matrícula de la escuela ni cancela solicitudes pendientes o vinculaciones existentes. No se requiere un estado separado de «aula deshabilitada» para este flujo; retirarlo de la interfaz es un cambio posterior, no parte de esta documentación.

## Vigencia durante el curso

La vinculación aprobada se mantiene durante todo el curso escolar. Cambiar de período de evaluación no crea otra vinculación, no exige volver a solicitar el aula y no envía nada nuevo al supervisor. Los períodos siguen organizando notas y evaluaciones; no determinan la vigencia del aula asignada. Si la escuela cambia al alumno de aula durante el curso, se usa el traslado. Al empezar otro curso, corresponde confirmar el aula que la escuela asigne para ese nuevo curso.

## Primer ingreso

1. Después de registrarse e iniciar sesión, el alumno encuentra **Confirmar mi aula**. Elige su escuela y grado y selecciona, entre las aulas del curso que aceptan solicitudes, la que la escuela le asignó. Si no aparece, consulta con su escuela; no elige otra por sustitución.
2. La solicitud queda **Pendiente**. No hay aprobación automática, no se muestra la lista de alumnos del aula y no se conceden permisos académicos antes de la aprobación. Solo puede haber una solicitud pendiente y una vinculación activa por alumno y curso.
3. Un supervisor asignado al aula contrasta la solicitud con el registro escolar. Puede **Aprobar** o **Rechazar**; un supervisor ajeno al aula no puede decidir. El alumno ve el resultado. Si eligió un aula equivocada, debe poder solicitar la correcta sin quedar bloqueado por el rechazo anterior. La app actual no permite reenviar al mismo destino después de un rechazo; cualquier cambio a esa regla se definirá aparte.

## Teléfono de contacto del alumno

- **Mi cuenta → Perfil** permitirá al alumno añadir, cambiar o quitar su propio teléfono. Es opcional y privado: no se muestra a otros alumnos, a supervisores, en el catálogo ni en el ranking.
- El teléfono del perfil no acredita la identidad ni cambia el número del registro escolar. Si hay dudas al revisar una solicitud, el supervisor usa el contacto que ya obra en la escuela, fuera de RankUp. No copia ese número ni sube documentos al expediente.
- Actualizar el número en el perfil no modifica solicitudes, vinculaciones ni traslados, y no cambia los datos de acceso a la cuenta.

## Traslado dentro del mismo curso

- Si la escuela reasigna al alumno, sea dentro de la misma escuela o a otra de distinto municipio o provincia, el alumno solicita el aula de destino. Se registra como **traslado**, no como una segunda matrícula activa.
- Mientras se revisa, la vinculación de origen sigue activa. El supervisor del destino verifica la asignación y confirma su decisión. Si rechaza, origen, notas e historial se mantienen sin cambios.
- Si aprueba, RankUp registra el traslado con su fecha y responsable, pasa el origen al **Historial** y activa el destino en una sola transacción. Un fallo no puede dejar al alumno sin aula o con dos activas.
- Las notas certificadas siguen disponibles en el historial, con su aula, fecha y supervisor originales. Se reconocen en el destino sin volver a capturarlas ni certificarlas cuando corresponden al mismo alumno, período, grado, examen oficial y escala. No se trasladan borradores ni notas sin certificar. El ranking usa la vinculación activa y no cuenta una nota dos veces.

## Criterios de aceptación para la siguiente implementación

- Al pasar al siguiente período del mismo curso, el alumno conserva su aula y no aparece una nueva solicitud en la bandeja del supervisor.
- Una cuenta creada en octubre puede confirmar el aula asignada en septiembre si esa aula acepta solicitudes.
- El catálogo no muestra alumnado; supervisores de otra aula no pueden decidir y una segunda solicitud pendiente para el mismo curso no se crea.
- Aprobar la primera solicitud activa solo el aula solicitada; rechazar no crea una vinculación y permite pedir un destino correcto.
- Aprobar un traslado mantiene una sola vinculación activa y conserva el expediente de origen. Rechazarlo deja activa la vinculación anterior. Cerrar solicitudes no deshabilita el aula ni cambia expedientes.

## Primera fase técnica: catálogo anual

La migración `20261207234727_rankup_academic_year_catalog.sql` añade el catálogo interno de cursos, períodos y aulas anuales. Cada período se asigna explícitamente a un curso. Las aulas existentes de distintos períodos se enlazan a una misma aula anual solo si coinciden el curso, la escuela canónica y el grado. El nombre visible no se usa como identificador, ni siquiera para escuelas homónimas.

No se rellena el catálogo automáticamente ni se cambian matrículas, supervisores, evaluaciones, notas o ranking. Antes de la transición, un operador autorizado puede consultar `rankup_ranking_internal.academic_year_migration_audit`: enumera períodos y aulas sin asignar y cuenta las aprobaciones o solicitudes solapadas por curso, sin mostrar nombres ni identificadores de alumnos. Los casos ambiguos se revisan en vez de resolverlos automáticamente. El flujo actual sigue utilizando períodos hasta que se migren expresamente las vinculaciones anuales.

## Ensayo local: primera aprobación anual

La opción interna `annual_first_link_enabled` comienza desactivada en todos los cursos. La prueba local habilita solo un curso ficticio, con dos períodos del mismo grupo. Una sola solicitud pasa por la revisión autorizada; la aprobación crea accesos por período ligados a la solicitud original, sin otra decisión pendiente ni copia de notas. El control de acceso de notas sigue comprobando el período de cada examen. La auditoría y la conciliación de datos antiguos siguen siendo pasos separados. Este piloto permanece desactivado. No habilitarlo en datos reales hasta conciliar las vinculaciones existentes.

## Ensayo local: traslado anual

La migración `20261207234742_rankup_annual_transfers.sql` conserva el flujo actual en cursos no habilitados. En los habilitados, solo admite un traslado pendiente por alumno y curso. Exige que origen y destino estén conciliados, sean del mismo grado y tengan un aula explícita para cada uno de los mismos períodos; así no se pierde el acceso a un período por una asignación incompleta.

Solo decide el supervisor asignado al aula de destino de la solicitud y aprobar el traslado requiere confirmación. La aprobación conserva el historial de origen y activa el destino en todos los períodos en una transacción. Reutiliza las reglas existentes de reconocimiento de notas certificadas por período. El rechazo no cambia el aula activa, el historial ni las notas. Las pruebas usan datos ficticios locales; la migración no se ha aplicado a Supabase.

## Pantalla Confirmar mi aula

El alumno entra desde Inicio o Mi aula y elige escuela, grado y el aula asignada. Las aulas anuales aparecen una sola vez por curso; la solicitud se dirige a una de sus variantes abiertas. No se ofrece un aula anual si le falta configurar algún período del curso. Si ya hay una vinculación activa para el mismo curso, se explica que está pidiendo un traslado; una solicitud pendiente impide enviar otra. En cursos no habilitados se conserva el alcance por período.

En Solicitudes de aula, el supervisor solo puede revisar lo que corresponde a sus aulas. Si duda de la identidad, usa el contacto del registro escolar. Confirmar un traslado indica que las notas certificadas compatibles y el historial se conservan. Esta pantalla no habilita el piloto ni rellena el catálogo anual por sí sola.

## Activación automática para cursos nuevos

El administrador activa un plan de septiembre a junio y crea la primera aula del curso seleccionando una escuela del catálogo. RankUp configura la vinculación anual al guardar el aula. No hay otro interruptor que activar. El aula nace cerrada: primero se asigna un supervisor y luego se abre a solicitudes.

En **Confirmar mi aula**, el alumno ve el curso (por ejemplo, **Curso 2026–2027**). Una sola aprobación lo vincula durante todo el curso. Un traslado dentro de ese curso conserva el aula anterior hasta que el supervisor de destino lo aprueba; después, conserva el historial y las notas certificadas compatibles.

No se convierten aulas ya existentes, ni se infieren equivalencias entre períodos por el nombre del aula o de la escuela. Si ya hay aulas con esa clave de curso, o el año ya tiene una configuración manual, se conserva el flujo que tenía hasta una conciliación explícita. Los cursos nuevos se configuran en la misma transacción que crea el aula y su vínculo con la escuela.


## Ensayo en Supabase de desarrollo (7 de diciembre de 2026)

El curso ficticio **2031–2032** de **[QA] IPU Horizonte** tiene dos grupos de 10.º, A y B, con los mismos dos períodos. Las cuatro aulas por período quedan cerradas a solicitudes. No se importó ningún alumno ni se cambiaron aulas, vinculaciones, notas o rankings existentes. No usar este catálogo en producción.

La prueba de base de datos abrió solo esas aulas y creó el alumno y los supervisores ficticios dentro de una transacción que se revirtió. La primera aprobación habilitó ambos períodos; el traslado pendiente mantuvo el grupo A; solo el supervisor del grupo B pudo aprobar con confirmación. Se conservaron los dos registros de origen en el historial y se reconoció una nota certificada en cada período del destino. No quedaron vinculaciones ni cuentas de esa prueba. Para probar con sesiones del navegador en desarrollo, abrir únicamente los grupos de QA tras acreditar supervisores de prueba, y volver a cerrarlos al terminar.


## Acreditar al primer supervisor de una escuela

El administrador crea una invitación de tipo Supervisor de escuela y elige la escuela del catálogo. El enlace no contiene el identificador de la escuela ni concede acceso por sí mismo. Supabase valida el token; cuando el destinatario confirmado guarda la contraseña, queda acreditado para que el administrador pueda seleccionarlo. Las políticas de lectura y certificación siguen exigiendo una asignación al aula concreta. La invitación general no cambia.
