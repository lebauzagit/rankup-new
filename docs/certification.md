# Certificación de notas

El alumno guarda su nota como borrador privado. Al pulsar **Enviar a revisión**,
RankUp guarda una copia de la nota y del máximo del examen. Cambiar el borrador
no cambia esa copia. El alumno ve el estado **En revisión** y no puede enviar
otra vez mientras esté pendiente ni después de certificada.

El responsable acreditado ve las solicitudes de su aula en **Notas por revisar**.
La referencia de matrícula identifica la solicitud; no sustituye la verificación
de identidad ni la comprobación con el registro escolar. El responsable puede
**certificar** o **devolver para corregir** con un motivo obligatorio. Una devolución
permite al alumno guardar una corrección y reenviar. Cada envío conserva su copia
y cada decisión registra autor y fecha. La nota certificada no tiene edición en
este flujo. La corrección administrativa de una certificación queda fuera del piloto.

La base aplica los permisos aunque se haga una petición directa a la API.
Un estudiante no puede certificar, un responsable no decide sobre su propio
resultado y las otras aulas no pueden ver ni resolver el envío. El borrador
original nunca se comparte. Todavía no se calcula ni se publica un ranking:
la fase de ranking usará únicamente notas certificadas de **todos** los
exámenes del período y mostrará alias, no nombres ni correos.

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
