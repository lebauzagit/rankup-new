# RankUp: piloto de matrícula

En **Matrícula** (/enrollment) un alumno autenticado puede elegir un aula
abierta. Ve sus últimas 20 solicitudes y el estado de cada una: pendiente,
aprobada o rechazada. El responsable acreditado ve las solicitudes pendientes
de sus aulas, ordenadas de la más antigua a la más reciente.

## Alcance y puesta en marcha

1. Aplicar las migraciones de matrícula y nombres privados en desarrollo.
2. En **Aulas y revisores**, crear el aula y asignar a un responsable. Abrir la matrícula cuando esté lista; el catálogo solo muestra etiquetas institucionales.
3. Con una cuenta de prueba, solicitar el aula e indicar el nombre que figura en el registro escolar.
4. Como revisor asignado, contrastar el nombre con ese registro antes de aprobar. La referencia sirve de respaldo; no acredita por sí sola la identidad.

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
  node tests/enrollment-rls.mjs <migración-de-matrícula> <migración-de-nombres>.
- Prueba manual en entornos de desarrollo: alumno solicita, cuenta ajena no
  ve la solicitud, responsable asignado comprueba el nombre y decide, alumno
  recarga y ve la decisión. Repetir con rechazo y una cuenta de otra aula.

### Resultado del piloto (2026-12-05)

En el navegador, una cuenta ficticia solicitó el aula A de Escuela Demo
RankUp y vio la solicitud pendiente. Otra cuenta, acreditada solo para esa
aula, comprobó la referencia y confirmó la aprobación. Al volver a entrar,
el alumno vio la misma solicitud como aprobada y no vio la bandeja de
revisión. Supabase confirmó la fecha y el autor de la decisión. Se cerró
la recepción de solicitudes del aula demo y se conservó el resultado.


## Identificación privada en revisión

Si la cuenta tiene nombre, se sugiere en la solicitud nueva y en las matrículas anteriores sin nombre. El alumno puede corregirlo para que coincida con el registro del aula. Si no hay sugerencia, el campo queda vacío. Nada se guarda hasta que el alumno confirma. El revisor acreditado ve ese nombre junto al aula tanto en la tarjeta como en el diálogo de decisión; debe contrastarlo con su registro. No es una identidad verificada por RankUp. En matrículas antiguas sin nombre, el alumno puede añadirlo una vez desde Mis solicitudes. Hasta que lo haga, el revisor ve «Nombre no registrado» y puede usar la referencia como respaldo. No se muestran correos ni nombres en el ranking público.

En el panel de revisión, **Aprobar** o **Rechazar** solo afecta solicitudes
pendientes del aula asignada. El resultado se muestra en un toast y la solicitud
sale de la bandeja al confirmarse. Una matrícula ya decidida no se revoca
desde esta vista. La API admite identificadores de prueba almacenados por PostgreSQL.
