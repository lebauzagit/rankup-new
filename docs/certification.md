# Certificación de notas

El alumno guarda su nota como borrador privado. Al pulsar **Enviar a revisión**,
RankUp guarda una copia de la nota y del máximo del examen. Cambiar el borrador
no cambia esa copia. El alumno ve el estado **En revisión** y no puede enviar
otra vez mientras esté pendiente ni después de certificada.

El responsable acreditado ve las solicitudes de su aula en **Notas por revisar**.
La tarjeta muestra el nombre declarado y la referencia de matrícula. Ninguno sustituye la comprobación con el registro escolar. El responsable puede
**certificar** o **devolver para corregir** con un motivo obligatorio. Una devolución
permite al alumno guardar una corrección y reenviar. Cada envío conserva su copia
y cada decisión registra autor y fecha. La nota certificada no tiene edición en
este flujo. La corrección administrativa de una certificación queda fuera del piloto.

La base aplica los permisos aunque se haga una petición directa a la API.
Un estudiante no puede certificar, un responsable no decide sobre su propio
resultado y las otras aulas no pueden ver ni resolver el envío. El borrador
original nunca se comparte. El ranking oficial usa únicamente notas certificadas de **todos** los exámenes del período y muestra alias, no nombres ni correos.

## Cómo probar

1. Con una matrícula aprobada, guarda una nota de un examen y envíala a revisión.
2. Con el responsable de esa aula, abre Notas y actualiza la bandeja.
3. Devuelve la nota con motivo. Como alumno, recarga, corrige, guarda y reenvía.
4. Certifica el nuevo envío y comprueba como alumno la nota certificada.
5. Deja otro examen sin enviar para comprobar que no se publica ningún resultado.
   El segundo examen no es requisito para certificar el primero, pero sí lo será
   para ingresar al ranking oficial.

La prueba `tests/certification-rls.mjs` usa PGlite en una base aislada.
Ejecutarla con las tres migraciones de matrícula, borradores y certificación
en orden. Comprueba acceso por aula, copia inmutable, devolución, reenvío,
bloqueo de duplicados y registro de la decisión. No utiliza cuentas reales.

Piloto en navegador: se devolvió una nota de 16 sobre 20, el alumno corrigió y reenvió 17,25 y el responsable certificó el segundo envío. Se comprobó el estado Certificada como alumno y se verificaron en Supabase ambos intentos y su auditoría.


## Identificar al alumno al certificar

La tarjeta de revisión y su confirmación muestran el nombre declarado en Matrícula, el aula, la evaluación y la nota. El acceso sigue limitado al supervisor acreditado para esa aula. Si una matrícula antigua no tiene nombre, se conserva la referencia como respaldo; el alumno puede completar el nombre en Mis solicitudes. El ranking sigue usando solo el alias.


La API de revisión admite el formato canónico de los identificadores almacenados,
incluidos los deterministas del lote de demostración. Esto no cambia qué supervisor
puede actuar ni los estados permitidos. La prueba `tests/grade-review-input.test.mjs`
verifica ambos tipos de identificador y las reglas del motivo de devolución.


## Revisar notas agrupadas

En **Notas por revisar**, cada alumno tiene un solo bloque. Si aparece en más de
un aula o período, cada matrícula se muestra por separado dentro del bloque.
Los homónimos no se mezclan, y cada nota conserva su propia decisión y auditoría.
La bandeja empieza por los envíos más antiguos; **Cargar más notas** incorpora
más pendientes a los bloques existentes sin tener que resolver las anteriores.


En Notas, guardar un borrador, enviar, certificar y devolver muestran el resultado
en un aviso emergente. Tras una certificación o devolución exitosa, solo se retira
la nota resuelta de la bandeja; los intentos permanecen en el historial del alumno.
Si la operación falla de forma temporal, la nota sigue visible para reintentar.


## Roles académicos excluyentes

La primera solicitud de matrícula identifica la cuenta como alumno, y la primera
asignación a un aula la identifica como supervisor. Una cuenta no combina ambos
roles. Se conservan las matrículas y la auditoría existentes; para cambiar de
función se usa otra cuenta. Ser supervisor no amplía el acceso a aulas no asignadas.

En desarrollo, `tests/exclusive-academic-roles.sql` verifica la exclusión en ambos
sentidos y revierte sus datos ficticios.
