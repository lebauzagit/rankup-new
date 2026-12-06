# Editor de planes académicos

Abre **Planes académicos** en el menú privado. Es una función del
administrador del catálogo, no del alumno ni del revisor de matrículas/notas.

## Configurar y activar

1. Crea un plan con la etiqueta del **grado** tal como la usarán sus aulas
   (por ejemplo, `9.º`) y un **código de período** nuevo (por ejemplo,
   `piloto-2027-s1`, solo minúsculas, números, guiones y guiones bajos).
2. Añade los meses académicos como `AAAA-MM` y las asignaturas.
   Cada asignatura comparte los meses del plan. Selecciona cuántas
   sistemáticas hay en cada mes, cuántos controles parciales y si ya
   está prevista la final. Se admiten hasta doce meses, veinte
   asignaturas y ocho sistemáticas por mes y asignatura.
3. Guarda el borrador aunque alguna evaluación falte. El editor enumera
   lo que impide activar: menos de dos sistemáticas en algún mes y
   asignatura, ningún control parcial o ninguna prueba final.
4. Corrige, guarda y confirma **Activar plan**. La base vuelve a comprobar
   los mínimos; crea el plan y sus evaluaciones en una única transacción.
   Las sistemáticas son sobre 20, y los controles y la final sobre 100.
   Después de activar, el plan es de solo lectura.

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

En un período nuevo, configura Historia en febrero y abril con 2 y 1
sistemáticas, un parcial y una final. Se guarda pero no se activa.
Cambia abril a 2, guarda y activa: se crean seis evaluaciones y el plan
queda de solo lectura. Los rankings de desarrollo ya publicados no cambian.

`tests/catalog-rls.mjs` aplica las migraciones en PGlite y ejecuta
`tests/catalog-rls.sql`. Configura `RANKUP_TEST_PGLITE` como en
[las pruebas de ranking](ranking.md). Comprueba permisos de anónimo, usuario
y administrador; borrador incompleto; meses duplicados; revisión obsoleta;
escalas; activación; y conservación de un ranking existente.
