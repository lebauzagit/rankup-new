# Ranking escolar de RankUp

## Fórmula por asignatura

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

## Quién aparece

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
   las asignaturas exactas y una fecha con día 01 por cada mes académico
   (por ejemplo, `date '2026-11-01'`). No se aceptan duplicados ni meses
   ausentes con respecto a lo declarado.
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
