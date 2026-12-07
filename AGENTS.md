# RankUp: reglas de interfaz

## Tablas de datos

- Usa **`UTable` de Nuxt UI** en todas las vistas. En la guía publicada, usa `HelpDataTable`, que renderiza el mismo componente. No construyas la tabla con etiquetas HTML, funciones de render, tablas Markdown ni una cuadrícula que imite una tabla.
- Toma **Aulas gestionadas** (`app/pages/classrooms/index.vue`) como referencia visual. La tabla ocupa el ancho disponible de su sección, sin un ancho máximo propio ni márgenes duplicados. Si comparte barra superior o pestañas, alinea el borde inicial con su control o icono y el borde final con la acción principal. En móvil, el desplazamiento horizontal queda dentro de la tabla.
- Conserva la base visual de Nuxt UI: tipografía, separadores y colores semánticos del tema, en claro y oscuro. Usa espaciado normal en listados operativos y compacto en rankings y ejemplos cortos. Las columnas de puntajes se alinean al final con números tabulares. No repliques estos estilos con colores fijos ni sobrescrituras locales innecesarias.
- Da a cada tabla un título accesible (`caption`), encabezados descriptivos y un estado vacío claro. Si una fila abre un detalle, conserva un enlace enfocable. Reutiliza los componentes de Nuxt UI para estados y acciones.
- La prueba `tests/ui-table-standard.test.mjs` revisa todas las fuentes de interfaz y guía incluidas en CI; detecta tablas HTML y Markdown escritas a mano. El ancho, la alineación y los estados visuales se verifican además en navegador al modificar una vista.

## Controles de listados operativos

- Reutiliza primero componentes oficiales de Nuxt UI cuando cubran la interacción: `UTable`, `UCheckbox`, `UInput`, `USelect` y `UButton`. Comparte la selección, la búsqueda y la exportación mediante `useRankUpTable` y `RankUpTableToolbar`; no dupliques controles ni dependencias.
- Las tablas de datos operativas ofrecen búsqueda, filtros relevantes para la vista y selección múltiple. El selector del encabezado actúa sobre las filas visibles; al cambiar un filtro no se mantienen seleccionadas filas ocultas. La selección no ejecuta acciones, y los ejemplos de la guía siguen siendo de lectura.
- Exporta a CSV las filas visibles seleccionadas; sin selección, exporta todas las filas visibles de la consulta cargada. No hagas consultas adicionales, no ignores filtros, no amplíes permisos ni límites de resultados. Exporta solo columnas de presentación permitidas, sin identificadores internos, datos privados ocultos ni fórmulas ejecutables. No muestres exportaciones donde el rol o la vista no puedan leer esos datos.
