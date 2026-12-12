# Ranking escolar de RankUp

## Escalafón progresivo

La migración aditiva `20261212010000_rankup_official_checkpoints.sql` debe preceder a
la aplicación. No crea cortes, consentimientos ni puestos retroactivos. Para un
piloto, selecciona un plan anual con períodos de captura y aulas gestionadas
reales. Verifica su adscripción territorial y la equivalencia de los instrumentos
entre centros antes de programar. Los ciclos escolares anteriores siguen independientes.

En Publicar ranking escolar → Cortes oficiales, el administrador comprueba y
programa una selección por grado, curso y modalidad. El primer corte fija el
mínimo de asignaturas y de exámenes independientes (tres por defecto). Un
seminario compartido aporta una evidencia y una nota a cada materia incluida.
La selección de un corte cerrado es inmutable. Programa cada modalidad en orden
cronológico, con fechas inclusivas en America/Havana. Un parcial solo se habilita
desde el mes de cierre de su cobertura. La fecha de captura sigue siendo orientativa.

Por período exige el formulario seleccionado. Acumulado exige además todos los
formularios anteriores de las asignaturas seleccionadas, sin retirar materias.
El definitivo se habilita después de la cobertura final y exige todo el plan.
La fórmula es la de ciclos, normalizando primero y redondeando solo al final.

El alumno elige su matrícula en `GET /api/ranking/entries`. El consentimiento
de `POST /api/ranking/consent` es independiente por matrícula y ámbito para ambas
modalidades. `GET /api/ranking/me` devuelve el corte o histórico solicitado, diez
filas por página, posición personal y desglose propio. Los centros se resuelven
por vínculos confirmados. Se requieren tres participantes y, en municipio,
provincia y país, al menos dos escuelas, municipios o provincias respectivamente.
La retirada invalida la visibilidad histórica que exponga al participante.

Las certificaciones y los cambios de participación y matrícula invalidan
los ámbitos afectados. El último día se procesan al confirmar la transacción.
Los resultados se materializan al consultar. Para cubrir también ámbitos sin
lecturas, programar con un rol interno la función
`rankup_ranking_internal.publish_due_checkpoints()` durante la vigencia y antes
de cerrar cada corte. No se instala un cron en el piloto. Solo se guarda una
edición si cambian los resultados. La variación compara ediciones visibles del
mismo conjunto. No se reconstruyen períodos sin publicaciones. Las puntuaciones
completas se reutilizan entre ámbitos. Revisar duración del barrido, volumen de
ediciones, bloqueos y latencia antes de ampliar el piloto.

Validar con `tests/progressive-grades-rls.mjs` y `tests/catalog-rls.mjs` en
PGlite. Para revertir la interfaz, desplegar la versión anterior y detener el
barrido. Conservar tablas y auditoría. Las correcciones de certificados siguen
siendo efectivas en las lecturas tradicionales.

## Alias del alumno

**Mi cuenta → Perfil → Tu alias en el ranking** muestra y permite editar una
única identidad pública por alumno, común a todas sus matrículas. Se admiten de
3 a 40 caracteres; los alias son únicos sin distinguir mayúsculas. El nombre
del perfil y el correo permanecen separados. Cambiar el alias no cambia el
consentimiento: cada matrícula conserva su `opted_in` y competir es voluntario.

La migración `20261211194000_rankup_student_alias.sql` conserva el alias de la
matrícula más reciente, priorizando una con participación activa, y sincroniza
las demás. `rankup_student_aliases` solo permite leer la identidad propia; la
RPC de edición toma al usuario de la sesión, sin aceptar un UUID de destino.
Las preferencias y los rankings reciben el alias canónico mediante un trigger.
Los duplicados se rechazan de forma atómica y el formulario conserva el texto.
Aplicar esta migración antes de usar el editor del perfil.

## Competir desde el primer ciclo

Un ranking escolar puede publicar ciclos antes del cierre del período. El
administrador define un conjunto explícito de evaluaciones por corte: sistemáticas,
controles parciales, finales o una combinación. No se deduce de nombres ni meses.
Cada asignatura del plan debe estar representada con los mismos tipos de componente.
Las cantidades de exámenes pueden variar; cada asignatura sigue pesando lo mismo.

El ciclo se guarda, se cierra y, tras comprobar participantes, se publica. Cerrar
fija nombre y evaluaciones; publicar lo convierte en corte activo. No necesita
certificaciones futuras ni que todos los alumnos terminen simultáneamente.
Los alumnos se incorporan al completar las certificaciones del conjunto cerrado.
Los ciclos previamente publicados se pueden seguir consultando por separado.
No se mezclan puntuaciones de cortes diferentes.

Por asignatura, se normaliza cada nota a 100, se promedia dentro de cada tipo y
se aplican pesos 20/30/50, divididos por la suma de los pesos de los tipos incluidos.
Solo parciales: promedio de parciales sobre 100. Sistemáticas y parciales:
`(promedio_sistemáticas_normalizado × 20 + promedio_parciales × 30) / 50`.
Con los tres tipos, coincide con la fórmula final. Luego se promedian asignaturas
y solo se redondea el resultado global, a dos decimales. Ejemplo: parciales de
80 y 90 en dos asignaturas dan 85, aunque falten las pruebas finales.

La participación requiere matrícula aprobada vinculada, aceptación voluntaria,
todas las evaluaciones del **ciclo** certificadas y umbral de privacidad. No se
imputan ausencias como cero ni se promedian únicamente las notas disponibles.
Un cero certificado es válido. Cada ciclo devuelve posición, alias y puntuación.
Las tablas no ficticias siguen exigiendo al menos tres participantes elegibles.
Retirar el alias vuelve a evaluar el umbral; la respuesta actualiza la tabla sin
una descarga completa de la página.

La implementación está en `app/features/ranking/`, `server/features/ranking/`
y la migración `20261211074329_rankup_ranking_cycles.sql`. Los requisitos se
guardan como una copia del catálogo, para conservar escalas y componentes del corte.
Las tablas internas no tienen acceso directo para usuarios autenticados.

**Compatibilidad:** los rankings sin ciclos mantienen el cálculo tradicional
descrito a continuación. La vista previa municipal sigue calculando el período
completo; no mezcla rankings tempranos de distintas escuelas.

## Fórmula tradicional del período completo por asignatura

| Componente | Evaluaciones previstas | Puntos finales |
|---|---|---|
| Sistemáticas | Una por mes y asignatura en planes nuevos; cada una sobre 20 | Promedio de todas las sistemáticas, hasta 20 |
| Trabajos de control parcial | Uno o dos por semestre; cada uno sobre 100 | Promedio de los previstos multiplicado por 0,3, hasta 30 |
| Prueba final | Exactamente una por asignatura y semestre; sobre 100 | Nota multiplicada por 0,5, hasta 50 |

Los meses académicos son los que declara el plan, no todos los meses del
calendario ni una fecha inferida del código de período. En un plan ya activado se mantienen sus requisitos y cuentan todas las sistemáticas registradas en su catálogo. Se promedian las evaluaciones, no los
promedios mensuales. El administrador debe registrar todas las previstas.

Ejemplo: sistemáticas 17 y 19; parciales 80 y 90; final 92.
El cálculo es **18 + 85 × 0,3 + 92 × 0,5 = 89,50/100**.
Con todos los máximos, el resultado es **20 + 30 + 50 = 100**.
Si ese alumno obtiene 100 en Historia y 89,50 en Matemáticas, su
puntuación con ambas asignaturas es **94,75**: cada asignatura pesa lo mismo,
aunque tenga un número distinto de evaluaciones. Se redondea solo el promedio
general, a dos decimales. Los empates comparten posición (1, 1, 3).

## Quién aparece en un ranking tradicional sin ciclos

La matrícula debe estar aprobada y asociada a una tabla habilitada de la misma
escuela, grado y período. El alumno debe activar su participación y tener
**todas** las evaluaciones programadas, de **todas** las asignaturas del plan,
certificadas. Un examen pendiente, devuelto, en borrador o ausente no se
imputa como cero: excluye al alumno de la tabla. Una nota cero **certificada**
es válida. Si el esquema del plan no cumple los mínimos o contiene exámenes
sin clasificar, no se publican resultados de esa tabla.

Pueden consultar las tablas habilitadas los usuarios con sesión, aunque no
participen en ellas. La tabla devuelve solo **posición, alias generado y
puntaje global**. No devuelve nombres, correos, identificadores del alumno,
aulas ni notas individuales. La matrícula no activa la participación por sí
sola y el alumno puede retirar el alias. En tablas no ficticias se exigen
al menos tres alumnos elegibles y participantes para mostrar resultados.
Ese umbral reduce la exposición de grupos pequeños; no sustituye una
revisión de privacidad antes de incorporar alumnos reales. La primera versión
es escolar; municipio, provincia y nacional todavía no están habilitados.

## Configuración del piloto

Para planes nuevos, un administrador puede usar el [editor de planes académicos](academic-catalog.md).
Activar allí crea el plan y las evaluaciones, pero no publica la tabla. Los pasos
siguientes documentan la configuración manual y la publicación escolar.

1. Desde una sesión administrativa de base de datos, crear un plan en
   `rankup_ranking_internal.plans`, identificado por grado y período. Registrar
   las asignaturas exactas y una fecha con día 01 por cada mes con sistemática
   (por ejemplo, `date '2026-11-01'`). No se aceptan duplicados ni meses
   ausentes con respecto a lo declarado. El editor nuevo declara siete meses
   con sistemática; sus diez meses lectivos se conservan en el calendario del catálogo.
2. Registrar el catálogo compartido en `rankup_exams`. Clasificar cada
   evaluación con `ranking_kind` (`systematic`, `partial`, `final`).
   Solo las sistemáticas llevan `ranking_month`. Las escalas son 20, 100 y 100,
   respectivamente. Las evaluaciones de períodos de prueba anteriores no se
   reclasifican automáticamente. No editar el catálogo durante una publicación:
   despublicar primero si hay que corregirlo y volver a comprobar el plan.
3. Crear la tabla en `rankup_ranking_boards` inicialmente sin publicar.
   Asociar sus aulas por identificador en `rankup_ranking_internal.board_classrooms`,
   no por igualdad de nombres. La consulta también valida grado y período de
   cada aula. El modo demo permite mostrar un único participante ficticio.
4. Cuando el plan esté revisado, poner `published = true`. Revisar en
   `/ranking` con un alumno completo y otro al que le falte una nota. El
   alumno incompleto no debe aparecer hasta que se certifique la que falta.
   Predeterminar las tablas no ficticias a un umbral de tres o superior.

La aplicación no necesita una clave privilegiada para leer la tabla ni para
cambiar la participación propia. El cálculo entre alumnos se ejecuta dentro
de un esquema no expuesto y entrega el resultado mínimo; no amplía los
permisos sobre certificados ni borradores. La UI muestra hasta 100 posiciones
y permite escoger entre las primeras 100 tablas habilitadas del piloto.

## Pruebas reproducibles

`tests/ranking-rls.mjs` ejecuta las cuatro migraciones en orden sobre PGlite
aislado (configurar la ruta del módulo con `RANKUP_TEST_PGLITE`). Comprueba
89,50, 94,75, pesos, evaluación sin certificar, mes incompleto, examen
sin clasificar, lista anónima, retiro del alias, empates y umbral de privacidad.

El período ficticio ranking-demo-2026 incluye dos participantes de prueba: uno con 89,50 y otro con un parcial pendiente, que queda fuera. Los períodos de Matrícula y Notas anteriores se mantienen separados.

Los avisos informativos del asesor sobre RLS sin políticas en tablas internas son intencionales: ningún usuario autenticado tiene acceso directo a esas tablas.

Verificación del piloto en el navegador: el período ficticio mostró una sola fila, en posición 1, con alias generado y 89,50 puntos. El parcial pendiente del otro alumno no se convirtió en cero ni lo incluyó en la tabla.

Los seminarios finales compartidos se capturan una sola vez y aportan la misma nota a las asignaturas que cubren en el ciclo. La migración correctiva `20261211100000_rankup_shared_ranking_cycles.sql` filtra los slots internos y expande esa cobertura al guardar requisitos. No modifica los ciclos ya cerrados.
