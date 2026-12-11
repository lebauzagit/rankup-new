# Aulas y supervisores

Desde **Aulas y supervisores**, una cuenta administradora del catálogo puede:

1. Seleccionar un plan activado en **Planes académicos**.
2. Indicar la escuela y el nombre del aula. El aula nueva empieza con
   la matrícula cerrada y reutiliza todas las evaluaciones del plan.
3. En **Editar aula**, elige por nombre a un supervisor activo de la
   escuela y guarda la asignación. Si todavía no tiene acceso a la escuela,
   invítalo desde **Gestión de supervisores**. Tener acceso a la escuela no
   permite resolver solicitudes o notas de un aula sin estar asignado a ella.
4. Abrir la matrícula cuando haya al menos un supervisor activo. **Cerrar**
   bloquea nuevas solicitudes, pero no cancela las que ya existen.

La pantalla muestra las aulas creadas con esta herramienta, no las aulas de
pilotos previos. No cambia sus asignaciones ni publica o modifica rankings.
La reasignación y revocación individual no forman parte de esta pantalla.

## Prueba de referencia

Con un plan nuevo activado, crea las aulas A y B. Intenta abrir A antes de
asignar un supervisor: debe bloquearse. Asígnalo a A y abre la matrícula.
Solicita matrícula en A como alumno y apruébala con la cuenta del supervisor.
Esa cuenta no puede revisar B. Cierra A y comprueba que la matrícula
aprobada sigue visible; no se aceptan solicitudes nuevas.

`tests/catalog-rls.mjs` aplica las migraciones y ejecuta
`tests/classrooms-rls.sql` en una transacción de prueba. Valida permisos,
duplicados, cuentas verificadas, alcance del supervisor y el ciclo de
matrícula, sin conservar datos ficticios.

## Columna de supervisores

La tabla agrupa los avatares de los profesores guía activos de cada aula.
Pasa el cursor sobre un avatar para ver el nombre completo. Si no hay foto,
aparecen las iniciales cuando hay nombre, o un ícono genérico. Se muestran
hasta cuatro avatares y el grupo indica los restantes. El catálogo puede
leer esas fotos sin publicar el bucket ni abrir el acceso a fotos de
alumnos. El filtro y las exportaciones conservan el conteo.

## Deshabilitar y reactivar

Si la matrícula está abierta, el icono de la barra superior ofrece **Cerrar matrícula**: solo deja de aceptar solicitudes nuevas. Si ya está cerrada, ofrece **Deshabilitar aula**. Las dos acciones piden confirmación. El aula queda identificada como deshabilitada en el catálogo y deja de recibir solicitudes nuevas. Conserva sus supervisores, matrículas y notas. Usa **Reactivar aula** en la misma barra para revertirlo; la matrícula permanece cerrada hasta que la abras expresamente.

El control se habilita cuando el entorno tiene aplicada la migración `20261207213131_rankup_classroom_availability.sql`.
