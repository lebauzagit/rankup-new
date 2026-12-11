# Editor de planes académicos

Abre **Planes académicos** en el menú privado. Es una función del
administrador del catálogo, no del alumno ni del supervisor de matrículas/notas.

El listado separa **Activados** de **Borradores** y permite filtrar por grado
o período. Pulsa **Nuevo plan** para abrir el formulario en un modal. Para editar un borrador, abre su ficha y pulsa **Editar plan** para abrir el mismo modal. La ficha organiza
el contenido en **General** (grado, período y meses), **Evaluaciones** y
**Seminarios**. Usa la ruta de navegación para volver a la lista. Los planes
activados se consultan sin editar; para crear uno distinto usa un período nuevo.

## Preparar el catálogo de asignaturas

Abre **Catálogo de asignaturas** desde Planes académicos. Añade una asignatura o edita su modelo: **Priorizada**, **No priorizada** o **Práctica**. Los formatos del parcial y del cierre son sugerencias para futuros borradores. Puedes ocultar una asignatura del selector sin eliminar ningún registro de un plan.

En el formulario del plan, abre **Evaluaciones**, busca y marca las asignaturas candidatas, y pulsa **Añadir al plan**. Revisa aquí los formatos flexibles antes de activar. El plan guarda una copia de los nombres y formatos elegidos: cambiar el catálogo no actualiza los planes que ya los incluyeron.

## Configurar y activar

1. Elige un **grado del 7.º al 12.º** y escribe el **año de inicio**. RankUp crea un solo plan para ese grado y curso, por ejemplo 2027–2028. Los planes de períodos anteriores conservan su código, su calendario y sus vínculos.
2. RankUp fija los diez meses, de septiembre a junio del año siguiente. Los planes nuevos crean siete sistemáticas (septiembre, octubre, noviembre, enero, febrero, marzo y mayo), dos parciales y un cierre por asignatura. En **Evaluaciones**, ajusta las diez fechas sugeridas de captura antes de activar: primer parcial en diciembre, segundo en abril y finales al principio de julio para evaluar mayo–junio. No se exige sistemática en diciembre, abril ni junio. Matemática, Español e Historia tienen prueba final obligatoria; en Educación Física se usan actividades y rendimiento.
3. Guarda el borrador si falta alguna evaluación. El editor indica qué mes o asignatura impide activarlo.
4. Corrige, guarda y confirma **Activar plan**. La base vuelve a comprobar
   los mínimos; crea el plan y sus evaluaciones en una única transacción.
   Las sistemáticas son sobre 20, y los controles y la final sobre 100.
   Después de activar, el plan es de solo lectura.

`captureDates` identifica los planes con este calendario. Los borradores y planes
anteriores sin este campo conservan su contrato mensual; no se convierten al
abrirlos. Activar un plan nuevo persiste diez `rankup_capture_periods` y enlaza
sus evaluaciones; el ranking anual exige las siete sistemáticas previstas,
manteniendo las ponderaciones 20/30/50. Las fechas orientan al alumno y no
bloquean sus formularios. Aplicar la migración
`20261211193000_rankup_capture_periods.sql` antes de usar el nuevo editor.

### Seminarios conjuntos

Si varias asignaturas comparten un seminario de cierre, ponle un nombre y selecciona al menos dos en **Seminarios conjuntos**. El alumno registra la nota una sola vez y el supervisor puede certificarla o devolverla una vez. Al certificar, la nota aporta al cierre de cada asignatura del grupo. Quitar un grupo del borrador devuelve sus asignaturas a seminarios individuales; revisa sus formatos antes de activar.

**Activar no publica un ranking.** Para crear aulas, abrir matrículas o
asignar supervisores, usa [Aulas y supervisores](classrooms.md). El editor solo permite grados y períodos sin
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

En un curso nuevo, añade Historia. Verifica siete sistemáticas, dos parciales y
una final: diez evaluaciones. Ajusta la fecha del cierre en julio y comprueba
que sigue evaluando mayo–junio. Un mes con parcial o cierre no requiere
sistemática. Los borradores y planes anteriores sin `captureDates` conservan su
calendario mensual, sus requisitos y sus notas.

`tests/catalog-rls.mjs` aplica las migraciones en PGlite y ejecuta
`tests/catalog-rls.sql`. Configura `RANKUP_TEST_PGLITE` como en
[las pruebas de ranking](ranking.md). Comprueba permisos de anónimo, usuario
y administrador; borrador incompleto; meses duplicados; revisión obsoleta;
escalas; activación; y conservación de un ranking existente.
