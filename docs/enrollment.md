# RankUp: piloto de matrícula

En **Matrícula** (/enrollment) un alumno autenticado puede elegir un aula
abierta. Ve sus últimas 20 solicitudes y el estado de cada una: pendiente,
aprobada o rechazada. El responsable acreditado ve las solicitudes pendientes
de sus aulas, ordenadas de la más antigua a la más reciente.

## Alcance y puesta en marcha

1. Aplicar la migración rankup_enrollment al proyecto de desarrollo.
2. Como administrador de RankUp con acceso privilegiado a la base de datos,
   crear un aula piloto en rankup_classrooms con la escuela, grado, aula y
   período. Usar la misma clave de período para las aulas del mismo período
   institucional. Abrir solicitudes con accepting_requests después de preparar
   el aula. El catálogo, limitado a 100 aulas abiertas en este piloto, solo
   contiene etiquetas institucionales; no estudiantes.
3. Asignar al responsable ya registrado en rankup_classroom_reviewers usando
   su UUID de Supabase Auth y el UUID del aula del período correspondiente.
   Crear nuevas filas de aula para nuevos períodos. La gestión de catálogo y
   acreditaciones todavía no tiene pantalla; los usuarios no se autoacreditan.
4. Con otra cuenta, solicitar el aula y pasarle la referencia al responsable
   por un canal escolar autorizado. Para el piloto la referencia identifica
   la solicitud, no acredita la identidad del alumno. El responsable debe
   verificar esa identidad antes de aprobar. La pantalla no muestra nombres,
   correos ni UUID de usuario. Usar cuentas y aulas de prueba antes del piloto
   con alumnos reales.

No hay aprobaciones automáticas, ni solicitudes duplicadas para un aula. Un
alumno puede tener una sola solicitud pendiente o aprobada por período. Si
se rechaza, puede solicitar otra aula del período, no reenviar al mismo aula.
La decisión es definitiva en esta pantalla. Quien no esté asignado al aula no
puede ver ni decidir sus solicitudes; ni siquiera un responsable puede
aprobar su propia matrícula. La base conserva fecha y autor de la decisión.

El servidor usa la sesión del usuario y no necesita una clave privilegiada.
Los permisos de tabla, columna y fila se aplican incluso al usar directamente
la Data API; los permisos no dependen de ocultar botones ni de los metadatos
editables de la cuenta. Notas y ranking no cambian: los rankings usarán alias
y exigirán certificar todos los exámenes del período.

## Validación

- pnpm typecheck y lint de los archivos modificados.
- tests/enrollment-rls.mjs ejecuta la migración en PostgreSQL embebido con
  cuentas ficticias, sin conectar a Supabase. Se necesita PGlite instalado
  aparte: señalar su entrada JavaScript con RANKUP_TEST_PGLITE y ejecutar
  node tests/enrollment-rls.mjs <ruta-de-la-migración>.
- Prueba manual en entornos de desarrollo: alumno solicita, cuenta ajena no
  ve la solicitud, responsable asignado revisa la referencia y decide, alumno
  recarga y ve la decisión. Repetir con rechazo y una cuenta de otra aula.

### Resultado del piloto (2026-12-05)

En el navegador, una cuenta ficticia solicitó el aula A de Escuela Demo
RankUp y vio la solicitud pendiente. Otra cuenta, acreditada solo para esa
aula, comprobó la referencia y confirmó la aprobación. Al volver a entrar,
el alumno vio la misma solicitud como aprobada y no vio la bandeja de
revisión. Supabase confirmó la fecha y el autor de la decisión. Se cerró
la recepción de solicitudes del aula demo y se conservó el resultado.
