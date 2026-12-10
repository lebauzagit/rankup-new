# Datos ficticios de desarrollo para el ranking

**Lote:** `qa-ranking-2026-s1-v1` · 9.º, febrero a mayo de 2026 · solo desarrollo.
Los nombres de las escuelas son inventados. El lote no contiene nombres, correos,
contraseñas ni calificaciones de alumnos reales. Sirve para probar el comportamiento
de RankUp; la distribución de notas no es una estadística escolar.

## Qué incluye

- Dos escuelas demo (Mirador del Alba y Sendero de la Brisa), cada una con aulas A y B.
- Un plan compartido de Matemáticas, Español e Historia: dos sistemáticas por mes
  durante cuatro meses y una prueba final por materia. Español tiene un parcial;
  Matemáticas e Historia, dos. Son 32 evaluaciones por alumno.
- 16 matrículas ficticias: 14 aprobadas, una pendiente y una rechazada. El supervisor
  demo existente tiene acceso solo mediante sus asignaciones; la carga le asigna
  las cuatro aulas nuevas, sin modificar sus asignaciones previas.
- Nueve alumnos elegibles. Quedan fuera los casos de matrícula pendiente o
  rechazada, nota final pendiente, devuelta, ausente o solo en borrador, y un
  alumno con todo certificado que no activó su participación.

## Resultado esperado

| Escuela | Posiciones y puntajes esperados |
|---|---|
| [DEMO] Escuela Mirador del Alba | 1: 100,00 · 2: 91,38 · 2: 91,38 · 4: 85,92 · 5: 74,28 |
| [DEMO] Escuela Sendero de la Brisa | 1: 95,23 · 2: 87,13 · 3: 79,56 · 4: 74,70 |

El cuarto de Sendero de la Brisa tiene un **cero certificado** en una sistemática.
Sigue en el ranking porque cero no significa que falte la nota. En Mirador del Alba
el empate comparte la segunda posición y no existe una tercera.

## Cómo probarlo

1. Entra con la cuenta demo de alumno que ya usas y abre
   [Ranking escolar](http://localhost:3305/ranking). Elige el período
   `qa-ranking-2026-s1-v1` para comparar las dos escuelas. Solo se muestran
   posición, alias generado y puntaje.
2. Para ver el caso pendiente de notas, entra con la cuenta demo de supervisor y busca
   el aula **A** de **[DEMO] Escuela Mirador del Alba** en ese período. Hay una
   **Prueba final** de **Historia** pendiente. Si la certificas, aparecerá un
   sexto participante en esa escuela, en quinto lugar con **77,62**. La tabla anterior describe el estado
   inicial, antes de esa prueba manual.
3. Si quieres probar matrícula desde cero, en la cuenta demo de alumno solicita
   un aula de este período. Luego revisa la nueva solicitud con la cuenta demo
   de supervisor. Ninguna matrícula del alumno demo se modifica al cargar el lote.

## Carga y precauciones

`supabase/fixtures/qa-ranking-2026-s1-v1.sql` es una carga manual, no una migración
ni un paso del despliegue. Requiere el esquema de ranking y las referencias del
piloto de desarrollo ya existentes. Antes de ejecutarla en el editor SQL,
comprueba que el proyecto abierto es el **RankUp de desarrollo**, no producción.
Los dieciséis alumnos precargados son referencias de Auth sin credenciales ni
identidades de proveedor; no se usan para iniciar sesión. Para interactuar, usa
las cuentas demo ya existentes; el script no toca ni lee sus contraseñas.
No elimina, actualiza ni reinicia datos previos, y no cambia el esquema ni los
permisos generales. Si el período ya existe, se detiene sin cambios: no debes
volver a cargarlo para repetir una prueba. La transacción verifica posiciones,
puntajes y alias esperados antes de confirmar las inserciones.

Véase [la fórmula y las reglas de elegibilidad](ranking.md).
