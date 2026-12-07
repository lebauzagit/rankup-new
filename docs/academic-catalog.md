# Editor de planes académicos

Abre **Planes académicos** en el menú privado. Es una función del
administrador del catálogo, no del alumno ni del revisor de matrículas/notas.

## Configurar y activar

1. Crea un plan con la etiqueta del **grado** tal como la usarán sus aulas
   (por ejemplo, `9.º`) y un **código de período** nuevo (por ejemplo,
   `piloto-2027-s1`, solo minúsculas, números, guiones y guiones bajos).
2. Añade los meses académicos como `AAAA-MM` y las asignaturas.
   Cada asignatura comparte los meses del plan. Para un plan nuevo, se preselecciona una sistemática por mes y asignatura. Revisa el formato del parcial y del cierre. Los planes nuevos tienen una evaluación parcial por cada bloque de hasta seis meses académicos. Matemática, Español e Historia tienen prueba final obligatoria; en Educación Física se usan actividades y rendimiento. Se admiten hasta doce meses y veinte asignaturas.
3. Guarda el borrador si falta alguna evaluación. El editor indica qué mes o asignatura impide activarlo.
4. Corrige, guarda y confirma **Activar plan**. La base vuelve a comprobar
   los mínimos; crea el plan y sus evaluaciones en una única transacción.
   Las sistemáticas son sobre 20, y los controles y la final sobre 100.
   Después de activar, el plan es de solo lectura.

### Seminarios conjuntos

Si varias asignaturas comparten un seminario de cierre, ponle un nombre y selecciona al menos dos en **Seminarios conjuntos**. El alumno registra la nota una sola vez y el supervisor puede certificarla o devolverla una vez. Al certificar, la nota aporta al cierre de cada asignatura del grupo. Quitar un grupo del borrador devuelve sus asignaturas a seminarios individuales; revisa sus formatos antes de activar.

**Activar no publica un ranking.** Para crear aulas, abrir matrículas o
asignar revisores, usa [Aulas y revisores](classrooms.md). El editor solo permite grados y períodos sin
catálogo ni aulas previas; no convierte los pilotos o catálogos ya
configurados en borradores editables. El listado muestra los últimos cien
planes creados desde el editor.

## Permisos

El acceso se concede desde una sesión administrativa de base de datos, con
el UUID verificado de una cuenta dedicada a esta función:

```sql
insert into rankup_ranking_internal.catalog_admins (user_id)
values ('UUID-DE-LA-CUENTA-ADMINISTRADORA');
```

No utilices el correo como autoridad, ni lo saques de un registro público;
verifica primero el UUID en Auth. Nadie se concede este permiso desde la app.
Retirar la fila revoca el acceso a las operaciones nuevas en la siguiente
solicitud; no hace falta renovar el token. No se concede acceso a notas
privadas. El navegador utiliza la sesión habitual y no una clave privilegiada.

## Prueba de referencia

En un período nuevo, configura Historia en febrero y abril con 1 y 0 sistemáticas, un parcial y una final. El borrador se guarda, pero no se activa. Cambia abril a 1: al activar se crean cuatro evaluaciones. Los planes ya activados y los rankings existentes conservan sus reglas y sus notas.

`tests/catalog-rls.mjs` aplica las migraciones en PGlite y ejecuta
`tests/catalog-rls.sql`. Configura `RANKUP_TEST_PGLITE` como en
[las pruebas de ranking](ranking.md). Comprueba permisos de anónimo, usuario
y administrador; borrador incompleto; meses duplicados; revisión obsoleta;
escalas; activación; y conservación de un ranking existente.
