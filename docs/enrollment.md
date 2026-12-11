# RankUp: piloto de matrícula

**Alcance de este documento:** comportamiento actual. El próximo flujo y sus criterios de aceptación están en [Vinculación a un aula y traslados](classroom-linking.md). La escuela realiza la matrícula oficial; RankUp verifica el aula asignada.

En **Matrícula** (/enrollment) un alumno autenticado puede elegir un aula
abierta. Ve sus últimas 20 solicitudes y el estado de cada una: pendiente,
aprobada o rechazada. El responsable acreditado ve las solicitudes pendientes
de sus aulas, ordenadas de la más antigua a la más reciente.

## Alcance y puesta en marcha

1. Aplicar las migraciones de matrícula y nombres privados en desarrollo.
2. En **Aulas y supervisores**, crear el aula y asignar a un responsable. Abrir la matrícula cuando esté lista; el catálogo solo muestra etiquetas institucionales.
3. Con una cuenta de prueba, solicitar el aula e indicar el nombre que figura en el registro escolar.
4. Como supervisor asignado, contrastar el nombre con ese registro antes de aprobar. La referencia sirve de respaldo; no acredita por sí sola la identidad.

No hay aprobaciones automáticas. Para cada alumno y período, PostgreSQL
permite **una matrícula aprobada activa** y, por separado, **una solicitud
pendiente**. Una segunda solicitud pendiente se rechaza. Si no tienes matrícula
activa, la solicitud es normal; si ya tienes una, para otra aula se registra
como traslado. La bandeja lo distingue y el supervisor del aula de destino debe
confirmarlo explícitamente. Rechazarlo deja intacta el aula anterior. Aprobarlo
marca la matrícula anterior como **Trasladada** y activa la nueva en la misma
transacción. Si falla la aprobación, no queda un cambio a medias. Quien no
esté asignado al destino no puede decidir. La base guarda el autor y la fecha
originales y registra cuándo se cerró el aula anterior. Una solicitud rechazada
no puede reenviarse a la misma aula; un traslado completado sí permite volver
a solicitar un aula que quedó en el historial.

En **Notas → Matrícula**, el alumno puede elegir un aula con la etiqueta
**Historial**. Ahí ve las notas certificadas en su aula anterior, en solo
lectura. Los borradores y envíos sin certificar no pasan al aula nueva ni
regresan a la bandeja del supervisor anterior. Las notas certificadas conservan
su vínculo con el aula y con la decisión original. Al aprobar un traslado,
RankUp reconoce las certificaciones de la cadena de matrículas del mismo
alumno y período cuando coinciden el ID del examen oficial, el grado y la
escala. No compara por nombre ni exige la misma escuela. La matrícula nueva
muestra **Reconocida por traslado** sin pedir que el alumno cargue la nota
de nuevo. La certificación original conserva su fecha y su supervisor y no se
modifica. No se trasladan borradores, pendientes ni notas devueltas. El
ranking usa la matrícula activa y solo calcula la nota cuando están todas
las certificaciones exigidas. La participación sigue siendo voluntaria.
El reconocimiento se aplica a traslados nuevos desde la migración, no reescribe
expedientes de traslados previos.

El servidor usa la sesión del usuario sin una clave privilegiada. La función
de decisión verifica en la base la asignación del supervisor; la Data API no
permite cambiar el estado directamente. El índice de matrícula activa se
crea antes de retirar la restricción anterior y no cierra expedientes por su
cuenta. Si se detectan duplicados, debe resolverse el caso antes de migrar.

Prueba de regresión: ejecutar `tests/enrollment-transfers.sql` en una base de
desarrollo con las migraciones aplicadas. Crea cuentas ficticias, comprueba el
rechazo, la aprobación, los permisos y la conservación de un 87/100 en el
expediente de origen, y revierte los datos de prueba.

`tests/enrollment-grade-recognition.sql` comprueba el reconocimiento entre
escuelas, la exclusión de otros exámenes y notas sin certificar, el historial,
los permisos y que la nota se cuente una sola vez en el ranking.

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

Si la cuenta tiene nombre, se sugiere en la solicitud nueva y en las matrículas anteriores sin nombre. El alumno puede corregirlo para que coincida con el registro del aula. Si no hay sugerencia, el campo queda vacío. Nada se guarda hasta que el alumno confirma. El supervisor acreditado ve ese nombre junto al aula tanto en la tarjeta como en el diálogo de decisión; debe contrastarlo con su registro. No es una identidad verificada por RankUp. En matrículas antiguas sin nombre, el alumno puede añadirlo una vez desde Mis solicitudes. Hasta que lo haga, el supervisor ve «Nombre no registrado» y puede usar la referencia como respaldo. No se muestran correos ni nombres en el ranking público.

En el panel de revisión, **Aprobar** o **Rechazar** solo afecta solicitudes
pendientes del aula asignada. El resultado se muestra en un toast y la solicitud
sale de la bandeja al confirmarse. Una matrícula ya decidida no se revoca
desde esta vista. La API admite identificadores de prueba almacenados por PostgreSQL.
