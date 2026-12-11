# RankUp: reglas de interfaz

## Tablas de datos

- Usa **`CustomTable`**, que envuelve a `UTable` de Nuxt UI, en todas las vistas. En la guía publicada, usa `HelpDataTable`, que reutiliza `CustomTable` en modo de solo lectura. No construyas la tabla con etiquetas HTML, funciones de render, tablas Markdown ni una cuadrícula que imite una tabla.
- Toma **Aulas gestionadas** (`app/features/classrooms/views/ClassroomsList.vue`) como referencia visual. La tabla ocupa el ancho disponible de su sección, sin un ancho máximo propio ni márgenes duplicados. Si comparte barra superior o pestañas, alinea el borde inicial con su control o icono y el borde final con la acción principal. En móvil, el desplazamiento horizontal queda dentro de la tabla.
- Conserva la base visual de Nuxt UI: tipografía, separadores y colores semánticos del tema, en claro y oscuro. Usa espaciado normal en listados operativos y compacto en rankings y ejemplos cortos. Las columnas de puntajes se alinean al final con números tabulares. No repliques estos estilos con colores fijos ni sobrescrituras locales innecesarias.
- Da a cada tabla un título accesible (`caption`), encabezados descriptivos y un estado vacío claro. Si una fila abre un detalle, conserva un enlace enfocable. Reutiliza los componentes de Nuxt UI para estados y acciones.
- La prueba `tests/ui-table-standard.test.mjs` revisa todas las fuentes de interfaz y guía incluidas en CI; detecta tablas HTML y Markdown escritas a mano. El ancho, la alineación y los estados visuales se verifican además en navegador al modificar una vista.

## Controles de listados operativos

- Usa `CustomTable` para no duplicar `UTable`, `UCheckbox`, `UTooltip`, `UPagination`, `UModal` y `UTabs`. Los botones de la barra superior derecha muestran solo íconos, con tooltip y nombre accesible.
- Si hay un título visible para la tabla, pásalo a `title` de `CustomTable`: título a la izquierda y acciones a la derecha en el mismo encabezado. No agregues un segundo encabezado en el contenedor.
- Cuando una tabla permita elegir columnas, activa el selector de `CustomTable` y marca la columna de navegación con `enableHiding: false`. La visibilidad no cambia qué campos se exportan.
- Pagina de 10 en 10. El pie muestra el rango o la selección a la izquierda y el paginador a la derecha. El checkbox de cabecera afecta solo la página actual; la selección sigue entre páginas del mismo filtro, pero se quitan las filas que dejan de coincidir.
- El botón de filtros abre un modal: una pestaña por filtro aplicable, con borrador hasta que se pulse **Aplicar filtros**. Si se cancela, no cambia el filtro aplicado.
- El botón de exportar abre un modal para descargar Excel (`.xlsx`) o PDF (`.pdf`). Exporta la selección o, si no hay selección, toda la consulta filtrada ya cargada, no solo la página. No añadas consultas, datos ocultos, identificadores internos ni fórmulas. Conserva los permisos y límites existentes.

- No pongas acciones destructivas en las filas de una tabla. Ofrécelas en la ficha del registro, con icono, tooltip, nombre accesible y confirmación.

## Paneles de pestañas

- Usa `CustomTabs` para paneles de navegación de vistas y de diálogos. El componente reutiliza `UTabs`, centraliza altura, desplazamiento horizontal, navegación por teclado y barra fija de las vistas. Los selectores segmentados que no cambian de panel, como la frecuencia de precios, pueden usar `UTabs` directamente.
- Usa `#actions` de `CustomTabs` para la acción principal de la vista, alineada a la derecha de las pestañas. No crees otra fila ni uses Teleport para ubicar el botón. La tabla conserva sus propios filtros y exportaciones junto a su título.

## Creación y edición de registros

- Abre los formularios de creación y edición en un modal desde el listado o la ficha. No conviertas la ficha en un formulario editable ni navegues a otra página para crear. Usa Aulas y Planes académicos como referencia; los registros activados que no se pueden editar no ofrecen esa acción.

## Organización por funcionalidades

- Usa Aulas como referencia: app/features/classrooms agrupa vistas, composables, acceso a la API y utilidades propias. Crea solo las carpetas que necesites; usa repositories en plural.
- Mantén las rutas y sus metadatos en app/pages, los endpoints en server/api y los componentes reutilizables en app/components. Una vista no debe importar código interno de otra funcionalidad. Coloca recursos de uso transversal fuera de las features.
- Al migrar una funcionalidad, conserva rutas, permisos y contratos. Verifica el flujo existente y las pruebas antes y después; separa los cambios funcionales del refactor.


- En Perfil, listado y detalle de Aulas, usa el modo dashboard-aligned de CustomTabs. El centro del primer icono debe coincidir con el del botón que colapsa la barra lateral en ambos estados. No ajustes por separado el margen de cada vista.
- En las barras de acciones del detalle, usa iconos sin texto visible, con tooltip y nombre accesible. En detalles, usa CustomBreadcrumb justo debajo de la barra superior. El breadcrumb y las pestañas quedan visibles al desplazar el contenido, sin superponerse. El enlace del breadcrumb reemplaza el botón Atrás y devuelve al mismo filtro y página de origen. A la derecha, anterior y siguiente siguen ese orden, incluso entre páginas, y se desactivan en los extremos.
- En el detalle de Aulas, pon Editar y la acción de estado en el extremo derecho de la barra superior. Con matrícula abierta, la acción es Cerrar matrícula; deshabilitar solo se ofrece si ya está cerrada. El breadcrumb y anterior/siguiente mantienen su fila debajo; deshabilitar requiere confirmación y no borra datos.
