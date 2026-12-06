# Capturas de la ayuda de RankUp

Usa la interfaz real con el texto en español. Captura el mismo estado y encuadre
en claro y oscuro; para nuevas capturas usa WebP en public/images/help con los sufijos
-light.webp y -dark.webp. Actualiza ambos archivos y el texto alternativo o
la leyenda si el flujo cambia.

Abre las pantallas públicas en un perfil limpio, sin autocompletado. Para
pantallas privadas usa solo cuentas y datos ficticios (o recorta la región
necesaria antes de guardar). Revisa ambas imágenes ampliadas: no deben aparecer
datos de usuarios reales, avatares, nombres, correos, notas ni credenciales.
No guardes ni publiques originales con datos personales.

Inserta las imágenes con el componente MDC help-screenshot. Especifica las dos
rutas, una descripción alt de los controles importantes, las dimensiones
reales y, si hace falta, una leyenda. Comprueba desde la guía que el botón de
tema cambia la captura sin recargar y que el texto basta para seguir los pasos.

## Un solo caso ficticio

Usa el lote de desarrollo qa-ranking-2026-s1-v1 y la escuela ficticia
Mirador del Alba, 9.º, aula A. Identifica a la misma persona como
«Estudiante demo A» en las vistas privadas y solo por su alias en el ranking.

- Alumno: mostrar la solicitud de esa aula y la evaluación de Español con
  una nota de ejemplo de 17,25 sobre 20.
- Supervisor: mostrar esa misma solicitud o la misma evaluación en revisión;
  no certificar ni devolver una nota solo para fotografiarla.
- Administrador: mostrar el plan del mismo grado y período, y el aula
  asignada. La vista previa del ranking no equivale a publicarlo.
- Ranking: mostrar el período y la escuela del ejemplo. Usar solo alias y
  puntajes ficticios ya disponibles; no inventar una posición para una nota
  que todavía está en revisión.
- Traslados: mostrar, con una matrícula demo distinta en el mismo período,
  cómo se reconoce una certificación al pasar del aula A a la B. No usar la
  misma matrícula como activa en las dos aulas.

Si no existe un estado de ejemplo en una sesión autorizada, la captura se deja
pendiente. No se modifica la base de datos real ni se usa una cuenta personal.
