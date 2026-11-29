# CardOps 3.0 — Dark & Light Editorial V6

## Design System · Visual Specification · UI Handoff

| Campo | Valor |
|---|---|
| Producto | CardOps 3.0 — agente financiero proactivo para freelancers |
| Reto | Belo — Banca agéntica |
| Revisión visual | V6 (identificador de esta entrega; no cambia la versión funcional 3.0) |
| Fecha de aprobación de dirección | 26 de noviembre de 2026, hora de Lima |
| Estado | Dirección visual aprobada por el usuario; especificación de implementación para revisión |
| Destino | Diseño de alta fidelidad, maquetación responsive con datos sintéticos |
| Referentes | Revolut, Wise, Apple Wallet, Linear y Mercury como referencias de composición, no como diseños a copiar |
| Alcance actual | UI y UX; no backend, integración financiera, ejecución real ni especificación agéntica interna |

> Este documento transforma la dirección visual aprobada en un contrato de implementación. Los valores CSS definidos aquí tienen prioridad sobre los píxeles aproximados de una imagen conceptual. La dirección está aprobada; los detalles no visibles en las imágenes —pestañas adicionales, estados, accesibilidad y comportamiento— son propuestas de handoff que deben comprobarse antes de congelar la implementación.

## 0. Paquete de referencia y precedencia

| Archivo | Uso |
|---|---|
| `Referencia_aprobada_Dark.png` | Última imagen conceptual oscura que aprobó el usuario. 1448 × 1086 px. |
| `Referencia_aprobada_Light.png` | Última imagen conceptual clara que aprobó el usuario. 1448 × 1086 px. |
| `CardOps_V6_Render_dark.png` | Captura real del HTML de referencia; seis vistas, tokens de superficie aplicados. |
| `CardOps_V6_Render_light.png` | Captura equivalente en modo claro. |
| `CardOps_V6_Referencia_HTML.html` | Lámina interactiva autocontenida para consultar estilos y probar pestañas, tema, desglose y detalles locales. No es la aplicación completa. |
| `CardOps_V6_tokens.css` | Variables CSS semánticas reutilizables. Aplicar `data-cardops-theme` al contenedor raíz del futuro producto. |
| Este Markdown | Especificación normativa para diseñadores y desarrolladores de interfaz. |

Documentos de producto consultados: `CardOps_v3.0_Documento_Maestro_de_Producto.md`, `CardOps_v3.0_Especificacion_Funcional_PRD.md` (especialmente §§4, 7–12), `CardOps_v3.0_UX_Flows_y_Arquitectura_de_Informacion.md` (especialmente §§2–8), y la referencia HTML Editorial V5. Las reglas nuevas de esta conversación actualizan la estética y navegación anteriores, no las necesidades financieras ni los requisitos de aprobación del PRD.

### 0.1 Orden de autoridad

1. Reglas de negocio y seguridad del PRD: nunca subordinarlas a un dibujo, un color o una animación.
2. Últimas decisiones explícitas del usuario: superficies V6, tipografía V5, cuatro destinos, pestañas segmentadas, listas agrupadas, botones compactos.
3. Este contrato: tokens, medidas, componentes, reglas de layout y criterios de aceptación.
4. HTML y PNG renderizados: comprobación de estilos e interacciones de referencia.
5. PNG conceptuales aprobados: composición, carácter, jerarquía visual. No son una fuente de medidas exactas ni una prueba de ejecución financiera.
6. Documentos anteriores: vigentes para lo que no se actualice aquí.

### 0.2 Correcciones deliberadas a la imagen aprobada

La imagen de referencia enseña una oferta de US$ 799 con fondo de US$ 720 y saldo libre de US$ 35. La suma es US$ 755, no US$ 799. Faltan US$ 44. Aunque el concepto gráfico muestra un botón «Autorizar» activo, **esa acción es incorrecta y no se implementará**. El estado correcto muestra «Seguir buscando» como acción secundaria, «Ver condiciones» como acción de texto y una brecha explícita; no hay compra autorizable.

Asimismo, la referencia de Movimientos mezcla obligaciones futuras, una reserva y un posible cargo duplicado bajo «Actividad». En la implementación, Actividad muestra movimientos registrados; Compromisos, obligaciones futuras y reserva; Por revisar, anomalías y oportunidades de optimización. Un cargo sospechoso se llama «Posible duplicado», no «Cargo duplicado» confirmado. Las ilustraciones de dispositivos, marcas de agua, encabezados de la lámina y pies de presentación no forman parte de la app. CardOps se dirige inicialmente a freelancers, no a equipos empresariales.

## 1. Identidad visual y filosofía

**Menos peso. Más claridad.** CardOps debe sentirse como un instrumento financiero preciso que trabaja a favor de las metas del usuario. No parecer un generador de tarjetas con IA ni una aplicación que empuja compras. El saldo es legible, el contexto puede consultarse y las decisiones son deliberadas. Las alertas sobresalen por su significado, no por saturación de color.

- Fondo neutro, tarjetas un nivel por encima del lienzo. Las tarjetas no deben verse hundidas.
- Jerarquía por tamaño, peso, posición y espacio; no por añadir contornos o colores.
- Una familia tipográfica coherente y cifras tabulares.
- Componentes con información telegráfica en listas; explicación ampliada al tocar.
- Una acción prioritaria por superficie de decisión. El blanco/negro de alto contraste se reserva para confirmar una operación financiera válida.
- El agente es proactivo: sus hallazgos se integran en Inicio, Metas y Movimientos. El chat no es el único acceso al agente.
- Un solo sistema de componentes con dos temas equivalentes; no rediseñar estructuras según el tema.

### 1.1 Antipatrones prohibidos

| Antipatrón | Regla exigible |
|---|---|
| Container soup | Una única superficie de agrupación por lista; ninguna tarjeta de contenido con borde anidada en otra tarjeta de contenido. Círculos de icono, chips, inputs y barra de progreso son elementos internos, no otra tarjeta. |
| Divisores repetidos | Sin `border-bottom` en cada fila; usar 20 px de gap. Borde exterior apenas visible. |
| Democracia visual | Negrita solo en título principal y Hero. Los encabezados de sección no compiten con el contenido. |
| Botonera dominante | Ningún botón de confirmación blanco a todo ancho en Inicio/Metas ni repetido en listas. |
| Iconografía ruidosa | No emojis, ilustraciones genéricas, gradientes neón ni brillos. Usar una única familia SVG. |
| Spanglish | Interfaz en español natural; conservar CardOps, Belo, nombres comerciales y siglas necesarias. |
| Datos repetidos | No duplicar monto, brecha y porcentaje en varias frases dentro de una tarjeta. No volver a mostrar una misma oferta en dos tarjetas de Inicio. |
| Happy path exclusivo | Carga, vacío, error, desactualizado, bloqueado, vencido, rechazado y resultado incierto son parte del diseño. |
| Confusión financiera | Saldo previsto ≠ saldo acreditado; ahorro potencial ≠ realizado ≠ aportado; autorización ≠ ejecución confirmada. |

## 2. Tokens de superficies y temas (normativos)

Los valores en las siguientes tablas son colores sRGB. Usar variables semánticas (`--surface`, `--text`, etc.) en los componentes, nunca duplicar un valor literal en cada pantalla.

| Token semántico | Light Editorial | Dark Editorial | Aplicación |
|---|---|---|---|
| `--bg` | `#F2F2F7` | `#09090B` | Canvas, zona de scroll, espacio entre tarjetas |
| `--surface` | `#FFFFFF` | `#16161A` | Tarjetas y grupos de lista |
| `--card-line` | `rgba(0,0,0,0.04)` | `rgba(255,255,255,0.07)` | Borde exterior 1 px |
| `--card-shadow` | `0 1px 2px rgba(0,0,0,0.03)` | `none` | Elevación imperceptible; en modo claro puede omitirse si basta el borde |
| `--raised` | `#FFFFFF` | `#18181D` | Bottom sheet |
| `--sheet-line` | `rgba(0,0,0,0.04)` | `rgba(255,255,255,0.10)` | Borde superior de sheet |
| `--scrim` | `rgba(0,0,0,0.40)` | `rgba(0,0,0,0.40)` | Fondo atenuado detrás de sheet |
| `--nav-bg` | `#FFFFFF` | `#121215` | Barra inferior |
| `--nav-line` | `rgba(0,0,0,0.06)` | `rgba(255,255,255,0.08)` | Borde superior de barra |
| `--button-bg` | `#F2F2F7` | `#222228` | Píldoras secundarias y chips neutros |
| `--button-border` | `rgba(0,0,0,0.06)` | `#34343B` | Borde de acción compacta |
| `--text` | `#111113` | `#F4F4F5` | Títulos, montos, texto de acción |
| `--section` | `#71717A` | `#A1A1AA` | Etiquetas de sección y enlaces secundarios |
| `--section-canvas` | `#696970` | `#A1A1AA` | Etiqueta de sección y enlace sobre canvas |
| `--meta` | `#696970` | `#A1A1AA` | Metadato pequeño legible |
| `--icon-bg` | `#F2F2F7` | `#222228` | Círculo neutro del icono |
| `--icon-neutral` | `#3F3F46` | `#E4E4E7` | Icono neutro |
| `--accent` | `#111113` | `#FFFFFF` | CTA de confirmación financiera |
| `--accent-ink` | `#FFFFFF` | `#111113` | Texto del CTA |
| `--blocked-bg` | `#E7E7EA` | `#25252B` | CTA realmente deshabilitado |
| `--track` | `#E4E4E7` | `#2B2B30` | Fondo de progreso |
| `--segment-bg` | `#E8E8ED` | `#16161A` | Control segmentado |
| `--segment-active` | `#FFFFFF` | `#2B2B32` | Segmento seleccionado (sin blanco sólido en dark) |
| `--segment-line` | `rgba(0,0,0,0.04)` | `rgba(255,255,255,0.08)` | Borde opcional del control |
| `--focus` | `#3730A3` | `#A5B4FC` | Contorno de foco por teclado 2 px |

La versión conceptual oscura muestra un segmento seleccionado blanco. La propuesta de implementación utiliza carbón elevado para conservar el blanco como señal de confirmación financiera. Este ajuste es un detalle propuesto, no un cambio del lenguaje aprobado. Si el usuario prefiere el segmento blanco de la imagen, podrá utilizarse como estado de selección (no como botón de autorización); nunca debe aparecer como CTA financiero fuera de los modales.

### 2.1 Color semántico

| Categoría | Light: círculo / icono | Dark: círculo / icono | Texto de estado Light / Dark |
|---|---|---|---|
| Normal, servicios, ofertas | `#F2F2F7` / `#3F3F46` | `#222228` / `#E4E4E7` | `#696970` / `#A1A1AA` |
| Precaución, cobro retrasado | `#FEF3C7` / `#D97706` | `rgba(245,158,11,0.15)` / `#F59E0B` | `#A84B08` / `#F59E0B` |
| Riesgo, posible duplicado | `#FEE2E2` / `#DC2626` | `rgba(239,68,68,0.15)` / `#F87171` | `#B91C1C` / `#F87171` |
| Meta, reserva protegida, operación confirmada | `#D1FAE5` / `#059669` | `rgba(16,185,129,0.15)` / `#10B981` | `#047857` / `#10B981` |

Los colores de icono no se trasladan automáticamente al texto pequeño: el texto usa los tonos de estado de mayor contraste. Evitar verde para el simple hecho de haber encontrado una oferta; una oferta puede no ser viable. No usar el rojo como única señal de bloqueo ni como confirmación de fraude. Añadir siempre una etiqueta comprensible: «Por renovar», «Verificar», «Protegida», «Fondos insuficientes».

### 2.2 Accesibilidad de color

Texto normal con contraste objetivo mínimo 4,5:1 sobre su fondo real, texto grande mínimo 3:1, componentes e iconos informativos mínimo 3:1 cuando sean necesarios para distinguir el control. No utilizar `#8E8E93` como texto pequeño sobre blanco, ni `#52525B` como texto pequeño sobre negro. `#696970` se conserva de V5 para metadatos claros. `#71717A` se mantiene sobre tarjeta blanca (4,83:1), pero solo alcanza 4,33:1 sobre canvas `#F2F2F7`. Se utiliza `--section-canvas: #696970` sobre el lienzo (4,88:1). En oscuro, `#A1A1AA` sobre `#16161A` alcanza 7,04:1. No confundir contraste de un icono decorativo con el de su etiqueta. Verificar los colores en temas, estados hover, disabled, backdrop y controles reales durante QA.

## 3. Tipografía y formato financiero

Familia preferida: Geist Sans. Alternativa: Plus Jakarta Sans; fallback de referencia Inter y `system-ui`. Elegir una única familia efectiva al implementar; no mezclar entre vistas. Los archivos de fuentes no se distribuyen en este paquete. El HTML declara la cadena de fuentes, no contiene una fuente embebida. En la renderización local se dispone de Inter, no se certifica que se haya usado Geist. La futura app debe instalar o cargar la fuente elegida por un medio autorizado y comprobar su métrica real. No convertir texto a imágenes.

| Rol | Tamaño / altura de línea | Peso | Tracking | Color |
|---|---|---:|---|---|
| Screen title | 28 / 34 px | 700 | -0.035em | text |
| Hero amount | 38 / 44 px (rango autorizado 36–40) | 700 | -0.03em | text |
| Sheet title | 24 / 29 px | 500 | -0.02em | text |
| Section label | 13 / 18 px | 500 | 0 | section-canvas / section |
| Row title | 15 / 20 px | 500 | 0 | text |
| Row amount | 15 / 20 px | 400–500 (500 por defecto) | 0 | text |
| Row metadata | 13 / 18 px | 400 | 0 | meta |
| State label | 13 / 18 px | 400–500 | 0 | semantic |
| Key/value label | 14 / 19 px | 400 | 0 | section |
| Key/value amount | 14 / 19 px | 500 | 0 | text |
| Compact button | 13 / 16 px | 600 | -0.01em | text |
| Confirmation button | 14 / 20 px | 600 | -0.01em | accent-ink |
| Ghost / link | 13 / 18 px | 400–500 | 0 | meta / text |
| Tab control | 12–13 / 18 px | 500 | -0.01em | text / meta |
| Bottom nav label | 11 / 15 px | 400–500 | 0 | text / meta |
| Demo chip | 10 / 14 px | 500 | 0.06em | meta |

No usar 700 en nombres de comercios, montos secundarios, porcentajes, etiquetas de sección, tablas clave-valor, estados ni títulos de sheet. Los títulos principales en una lámina de presentación externa no son componentes de la app. Cada pantalla tiene como máximo cuatro niveles de jerarquía visual percibidos; los roles pequeños no necesitan añadir nuevos tamaños para diferenciarse.

### 3.1 Cifras y unidades

- `font-variant-numeric: tabular-nums lining-nums;` en montos, porcentajes, tasas y fechas alineadas. No sustituir por monoespaciada toda la interfaz.
- Separar código de moneda e importe con un espacio no separable: `US$ 799`, `US$ 15/mes`. Para cantidades enteras de UI se omite `,00`; cuando existe fracción, mostrar dos decimales: `US$ 15,50`. Separador de miles punto: `US$ 1.220`. Aplicar a todo el flujo y ambos temas. Si un recibo exige precisión adicional, mantenerla en el detalle y no modificar los datos subyacentes.
- Progreso mostrado como entero redondeado: 720/850 → 85%; 735/850 → 86%. La barra utiliza la proporción exacta, no el porcentaje redondeado; limitar visualmente a 100% y explicar excedentes en detalle.
- Montos a la derecha con una columna de ancho automático estable. No truncar importes monetarios, tasas o estados críticos para ahorrar espacio. A 320 px, acortar el texto descriptivo antes que perder cifras.
- No mezclar monedas mediante un símbolo ambiguo. `US$` en la demo de equivalencias; en escenarios multidivisa indicar código y cotización/fecha si existe. No equiparar automáticamente USDC, USD, ARS o PEN.
- `US$ 35` en Hero no significa saldo total: significa saldo libre operativo después de compromisos y reserva. No sumar fondos separados al disponible ni ingresos esperados a los fondos propios.

## 4. Espaciado, geometría, ritmo y responsive

| Token | Valor | Uso |
|---|---:|---|
| space-1 | 4 px | Título y metadato |
| space-2 | 8 px | Ajuste de elementos internos en pantallas estrechas |
| space-3 | 12 px | Separación entre icono y texto, cards prioritarias |
| space-4 | 16 px | Padding de tarjetas/listas |
| space-5 | 20 px | Separación entre filas; margen horizontal normal |
| space-6 | 24 px | Separación de control segmentado y contenido |
| space-8 | 32 px | Separación entre secciones principales |
| radius-card | 16 px | Tarjetas y listas agrupadas |
| radius-pill | 999 px | Acción compacta, chips |
| radius-sheet | 22 px | Esquinas superiores de hojas |
| radius-cta | 12 px | CTA de modal |
| radius-segment | 14 px | Contenedor de pestañas |
| radius-segment-active | 11 px | Selección |
| row-min | 52 px | Fila financiera interactiva |
| icon-circle | 40 px | Listas, metas, compromisos |
| icon-svg | 18 px | SVG interior, stroke 1,75 px |
| pill-height | 32 px | Alto visual del botón de feed |
| cta-height | 48 px | Confirmación financiera |
| scroll-padding | 104 px | Espacio inferior mínimo si hay barra fija |

Canvas sin borde en una app real. Los marcos de teléfono son exclusivos de la presentación. Pantallas móviles: referencia 390 × 844 CSS px, margen horizontal 20 px (16 px en anchos menores, 13 px de emergencia en 320 px). Las referencias HTML usan un frame de 920 px de altura para presentar las seis vistas completas, no una altura obligatoria de viewport. Las listas se adaptan a ancho disponible, no a un tamaño fijo de tarjeta. En viewport pequeño preservar el scroll vertical, evitar el horizontal; los títulos pueden truncarse con nombre completo en el detalle accesible. Los importes y acciones deben permanecer visibles. A 200% de texto o zoom, permitir wrapping y crecimiento vertical; no forzar que una fila de dos líneas permanezca a 52 px si pierde contenido.

Barra inferior fija con espacio para zona segura: `padding-bottom: max(104px, calc(80px + env(safe-area-inset-bottom)))` en el contenido desplazable. Altura visual orientativa 64–72 px más safe area. No sumar 104 px dos veces. En escritorio, sidebar con cuatro destinos y etiquetas, ancho propuesto 216–240 px, área principal centrada, ancho de lectura financiero 560–880 px; panel de agente opcional separado solo cuando se diseñe la experiencia de escritorio. Mantener las mismas rutas y semántica. No estirar listas móviles a todo el ancho de 1440 px; no inventar dashboards densos.

### 4.1 Reglas de superficie

Una lista agrupada es un único contenedor de `--surface`, con padding 16, radio 16, separación de filas 20, sin divisores ni borde de fila. El borde exterior y la sombra especificada por tema son los únicos elementos de elevación. Los espacios entre secciones muestran el canvas. Evitar una tarjeta envolviendo todas las tarjetas de Inicio. Una prioridad accionable puede ser una tarjeta propia; si hay muchas alertas, usar una lista agrupada y no una pila infinita de cards.

## 5. Iconografía

Última indicación explícita de V5: círculo de 40 × 40 px, SVG interior de 18 × 18 px y trazo 1,75 px. Se preserva esa medida frente a la exploración V4 de iconos rellenos de 16 px. Para mantener el carácter editorial, utilizar una familia coherente de iconos de contorno (ej. estilo Phosphor regular) y permitir la variante rellena del mismo símbolo únicamente para navegación seleccionada o cuando mejore el reconocimiento. El HTML utiliza SVG locales de trazo; no afirma instalar Phosphor o Heroicons. La selección final de librería de iconos queda para la maquetación, respetando la geometría. No mezclar familias por sección.

| Elemento | Icono sugerido | Tratamiento |
|---|---|---|
| Inicio | Casa | Neutro; relleno activo opcional |
| Movimientos | Flechas de transferencia | Neutro, etiqueta obligatoria |
| Metas | Diana | Neutro en navegación |
| Agente | Burbuja de conversación | No robot caricaturesco |
| Cobro retrasado | Reloj o exclamación | Ámbar |
| Posible duplicado | Escudo con alerta | Coral |
| Reserva | Candado | Verde si está protegida |
| Laptop | Computadora | Verde si es meta; neutro si es gasto profesional |
| Oferta | Etiqueta | Neutro; el estado financiero va en el texto |
| Suscripción | Flechas de recurrencia | Neutro; renovación próxima en texto ámbar |
| Servicios | Wifi, casa, monitor | Neutro |
| Notificación | Campana | Neutro; indicador pequeño solo si hay novedades |

Los iconos complementan el texto, no lo sustituyen. Las decoraciones SVG dentro de una fila etiquetada usan `aria-hidden="true"`. Los botones de solo icono tienen nombre accesible y objetivo táctil real de 44 × 44 px.

## 6. Navegación: cuatro destinos y pestañas contextuales

Esta sección sustituye la arquitectura de cinco destinos de PRD §7.1 y UX §2.1. **No se eliminan funcionalidades ni flujos.** Ofertas deja de ser una pestaña inferior pero conserva acceso directo mediante Inicio y Metas.

### 6.1 Navegación global inferior

| Orden | Destino | Pregunta principal | Contenido |
|---|---|---|---|
| 1 | Inicio | ¿Qué debo revisar hoy y cuánto puedo gastar? | Disponible, prioridades, meta principal, actividad proactiva |
| 2 | Movimientos | ¿Qué ocurrió, qué debo pagar y qué puedo optimizar? | Actividad, compromisos, ingresos pendientes, suscripciones, anomalías y alternativas |
| 3 | Metas | ¿Qué quiero conseguir y qué oportunidades encontró CardOps? | Metas, ofertas, búsqueda periódica, aportes |
| 4 | Agente | ¿Qué quiero pedir, modificar o entender? | Conversación, intención estructurada, contexto y propuestas |

Cuatro columnas iguales, icono de 21–22 px, etiqueta de una palabra cuando sea posible (Movimientos es el nombre aprobado), estado seleccionado por color/peso/forma de icono, sin píldora verde sólida. Cada destino tiene área mínima 48 × 48 px. Mantener estado de pestañas secundarias y posición de scroll cuando se retorna a un destino. En el nivel global no usar swipe horizontal entre destinos: evita navegación accidental mientras se revisa dinero. En escritorio replicar los cuatro destinos como navegación lateral.

### 6.2 Control segmentado interno

Inspiración: control Category / Merchant / Country de la referencia de Revolut compartida. No añadir controles por estética; solo cuando las pestañas cambien de forma clara el contenido dentro del mismo destino.

| Destino | Segmentos exactos propuestos | Contenido de cada segmento |
|---|---|---|
| Movimientos | `Actividad` · `Compromisos` · `Por revisar` | Actividad: hechos registrados, ingresos acreditados y movimientos históricos. Compromisos: obligaciones futuras, reserva y cobros esperados claramente separados. Por revisar: posibles duplicados, renovaciones, sugerencias de planes y acciones pendientes. |
| Metas | `Mis metas` · `Ofertas` | Mis metas: objetivo, progreso, seguimiento y oferta relevante como anticipo. Ofertas: resultados para objetivos activos, condiciones, vigencia y búsqueda. |
| Inicio | Sin pestañas internas en M0 | Mantener resumen único de atención; no ocultar el saldo ni las prioridades. |
| Agente | Sin pestañas internas en M0 | Conversación única; historial y preferencias mediante acceso secundario. |

El HTML de referencia inicia Movimientos en Compromisos para mostrar la conciliación de US$ 465. En una app real, el destino puede abrir Actividad por defecto para un primer acceso; si se llega desde «Ver desglose» o alerta de cobro, abrir Compromisos o el detalle correspondiente. Si se llega desde una anomalía, abrir Por revisar. Metas abre Mis metas salvo deep link de oferta. Estas rutas contextuales son propuestas de UX de implementación, no operaciones bancarias.

Segmentos: contenedor de 48 px mínimo, padding interior 3 px, dos o tres celdas del mismo ancho, radio externo 14, radio activo 11, gap 2, texto 12–13 px y peso 500, superficie `--segment-bg`, activo `--segment-active`. Alto táctil de cada segmento al menos 44 px. No usar badge coloreado en cada segmento. El indicador de selección debe ser visible y accesible. Si la etiqueta larga no cabe a 320 px, usar 11–12 px antes de truncar o reducir touch target; no permitir que los textos se superpongan. En contenido más complejo, usar pestañas desplazables únicamente si la nueva necesidad lo justifica.

### 6.3 Deslizamiento y accesibilidad

Permitir pulsación y swipe horizontal solo dentro del panel de contenido tabulado. Umbral propuesto: 60 px de desplazamiento horizontal y predominio sobre el vertical de 1,5×; no activar sobre botones, enlaces, inputs, controles financieros, modales o gestos de zoom. No circular de última a primera mediante swipe. Mantener scroll vertical y gesto del sistema operativo. El HTML implementa este comportamiento táctil básico; falta prueba en dispositivos físicos.

En web: `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, `role="tabpanel"`, foco roving, flechas izquierda/derecha, Home/End. Los paneles no seleccionados no participan del foco ni del árbol accesible. No cambiar saldo o ejecutar acciones al cambiar pestaña. Transición discreta 120–180 ms; con `prefers-reduced-motion`, eliminar la transición. Guardar filtro activo, scroll y estado de lectura al volver; no restaurar una autorización caducada.

### 6.4 Arquitectura y rutas propuestas

Rutas conceptuales, independientes de framework: `/inicio`, `/movimientos?tab=actividad|compromisos|revision`, `/metas?tab=metas|ofertas`, `/agente`. Detalles: `/movimientos/ingresos/:id`, `/movimientos/recurrentes/:id`, `/movimientos/anomalias/:id`, `/metas/:id`, `/metas/:id/ofertas/:ofertaId`, `/notificaciones`, `/historial`, `/ajustes`, `/tarjetas` (condicionado). Una sheet conserva la ruta origen y su scroll. Volver, cerrar o descartar no cambia los saldos. Enlaces desde notificaciones apuntan a objeto/contexto; si está vencido mostrar estado actualizado y no reconstruir autorización.

## 7. Componentes principales: contrato visual y funcional

### 7.1 AppShell / ScreenHeader

Estructura: cabecera, contenido scrollable, barra global, overlay de detalle cuando proceda. Cabecera alineada horizontalmente: título 28/700, herramientas a la derecha, campana con nombre accesible y DEMO discreto únicamente en modo prueba. No subtítulo genérico debajo de «Movimientos» ni «Metas». El título de pantalla puede ser «CardOps.» en Inicio (identidad), y el destino seguirá identificado como Inicio en la barra. No usar una cabecera diferente por tema. Back en detalles; cierre en sheet. Evitar títulos enormes que ocupen la mitad de pantalla.

### 7.2 HeroBalance

En Inicio: etiqueta «Disponible para gastar» y enlace «Ver desglose ›», en una fila; abajo US$ 35 en 38/700. No poner el Hero dentro de una tarjeta de borde grueso. No mostrar junto al monto las métricas US$ 465 y US$ 720: se trasladan al desglose. El contexto de dinero se comprende desde el enlace; si hay datos antiguos, añadir texto de actualización y bloquear acciones financieras, no esconder la advertencia para preservar minimalismo.

Desglose (sheet expandible, excepción al máximo tres filas de decisión): saldo operativo US$ 500; obligaciones esenciales −US$ 350; reserva −US$ 100; renovación −US$ 15; disponible US$ 35; fondo de meta independiente US$ 720; cobro US$ 600 pendiente, no disponible. El desglose permite explicar la fórmula completa, no es una orden de pago. No usa CTA de confirmación blanca. Cierre accesible y restauración de foco. No utilizar el saldo pendiente en un cálculo de capacidad de compra.

### 7.3 PriorityCard (feed contextual)

`[IconCircle] [TextStack flex-1 min-w-0] [CompactButton]` en una fila horizontal, radio exterior 16 px, padding 12–16 px, min-height 52 px del interior, gap 10–12 px. Icono 40, título 15/500 y metadato 13/400, cuatro px entre ambos. Acción visual 32 px, padding horizontal 14 px (9 px en viewport estrecho si es necesario), fondo `--button-bg`, borde 1 px `--button-border`, radius 999 px, texto centrado 13/600. Área táctil real 44 px mediante padding de hit area sin solapar otros controles. No anidar `<button>` dentro de otro `<button>`: si la tarjeta y el CTA actúan igual, la fila no necesita una segunda acción accesible. Evitar que un clic en un metadato altere un monto.

Casos: «Cobro retrasado» / «US$ 600 pendientes» / «Ver plan»; «Oferta Lenovo» / «Faltan US$ 44» / «Ver oferta». El importe US$ 799 se consulta en detalle, no esconderlo permanentemente. Si el texto se trunca por espacio, la explicación completa está en el detalle. No mostrar la oferta de Lenovo nuevamente en Actividad del agente de Inicio.

### 7.4 ListGroup y ListRow

```css
.list-group { display: flex; flex-direction: column; gap: 20px;
  padding: 16px; border-radius: 16px; background: var(--surface);
  border: 1px solid var(--card-line); box-shadow: var(--card-shadow); }
.list-row { display: grid; grid-template-columns: 40px minmax(0,1fr) auto;
  gap: 12px; align-items: center; min-height: 52px; width: 100%;
  padding: 0; background: transparent; border: 0; text-align: start; }
.row-text, .row-value { display: grid; gap: 4px; min-width: 0; }
.row-value { text-align: end; white-space: nowrap;
  font-variant-numeric: tabular-nums lining-nums; }
.row-icon { width: 40px; height: 40px; border-radius: 50%;
  display: grid; place-items: center; background: var(--icon-bg); }
.row-icon svg { width: 18px; height: 18px; stroke-width: 1.75; }
```

Título izquierda una línea, metadato telegráfico debajo, monto derecha primera línea, estado corto debajo si aporta valor. No chevron final, no caja individual y no separador horizontal interno. Si el estado está vacío, no renderizar texto inventado ni reservar espacio cuando no se necesita. Fila clicable con botón semántico y foco visible; accesible como «Alquiler, esencial, US$ 250». Hover en escritorio sutil (superficie de baja opacidad), pressed leve sin reducir contraste. No usar el color para distinguir débito/crédito sin texto o signo. El saldo no es necesariamente una transacción; el objeto determina el componente.

### 7.5 GoalCard / ProgressBar

Fila de meta: icono verde, «Nueva laptop», «US$ 720 / US$ 850», 85% a la derecha; barra horizontal de 6–8 px, track `--track`, fill `--ok`, radio completo. La barra no es un control deslizable; tiene nombre y valor accesibles. En Inicio no duplicar la brecha objetivo de US$ 130. En detalle: plazo 3 meses, seguimiento activo, precio deseado vs máximo, edición, pausa, ofertas. No confundir 85% de la meta de US$ 850 con posibilidad de comprar la oferta US$ 799.

Estados: borrador, activa, búsqueda pausada, parcial, financiada, completada, cancelada, datos incompletos. Pausar seguimiento no retira fondos. Completar meta no implica compra ejecutada si solo se ha financiado. La acción de aportar dinero abre una sheet de revisión; no convierte un toque en una transferencia.

### 7.6 OfferCard / SearchStatus / OfferDetail

Oferta de ejemplo: Lenovo, 16 GB RAM, SSD 512 GB, comercio demo B; precio total US$ 799, no financiable en B. Estado de seguimiento separado: «Próxima búsqueda: esta noche». El detalle presenta precio, requisitos, proveedor, fecha/vigencia, costo total y disponibilidad. Condiciones y garantía se consultan en vista expandida. Si la oferta tiene impuestos/envío desconocidos: «Costo por verificar», no mostrar como financiable. Si no coincide con requisitos estrictos, no recomendar automáticamente. Si vence, invalidar acción y mantener seguimiento. No declarar descuento sobre un precio anterior no verificado. En MVP catálogo ficticio claramente identificado.

### 7.7 Suscripción y optimización

ListRow con comercio o alias, periodicidad, renovación estimada y costo. Detalle muestra si el gasto fue clasificado por el usuario o inferido, estado y opciones. Comparador de planes: precio actual, costo inicial alternativo, costo en horizonte equivalente, diferencias de prestaciones, fecha de promoción, elegibilidad y posible ahorro. Plan anual más barato no implica que sea viable en liquidez actual. Botones: «Ver opciones», «Ver condiciones», «Confirmar cambio». Cancelar en el comercio es distinto de pausar tarjeta. No registrar ahorro realizado hasta tener evidencia pertinente. «Posible ahorro» permanece separado de «Aportado a metas».

### 7.8 FinancialDecisionSheet / CTA hierarchy

Bottom sheet sobre contexto atenuado: fondo `--raised`, radio superior 22, borde superior 1 px `--sheet-line`, backdrop 40%. Indicador de arrastre de 32 × 4 px, cabecera de cierre 44 px, padding horizontal 20, título 24/500, hero 38/700, estado breve, hasta tres filas clave-valor en la revisión inicial y acciones al pie. Alto adaptable al contenido, normalmente 45–65% del viewport; puede crecer o usar scroll interno si el texto se amplía, las condiciones son largas o el teclado ocupa espacio. No recortar datos críticos para cumplir el 65%. El modal de desglose y las condiciones ampliadas pueden tener más filas. Bloquear scroll del fondo, foco inicial seguro, focus trap, Escape/cierre y retorno de foco. Al cerrar no ejecutar ni aprobar. No permitir swipe horizontal de pestañas cuando esté abierto.

| Variante de acción | Estilo | Ejemplo |
|---|---|---|
| Compacta de feed | 32 px visual, 13/600, radio 999, fondo secundario, texto centrado, sin flecha | Ver plan / Ver oferta |
| Secundaria de pantalla | 40 px visual, 14/600, radio 10, fondo secundario; hit ≥44 px | Editar meta |
| Confirmación válida en sheet | 48 px, ancho total, 14/600, radio 12, blanco en dark/negro en light | Autorizar |
| Bloqueada en sheet | 48 px, fondo bloqueado, texto meta, `disabled` real | Autorizar |
| Acción no financiera de sheet | 48 px, fondo secundario, texto normal, no color de confirmación | Seguir buscando |
| Ghost debajo de CTA | 40 px visual mínimo, hit ≥44, 13/500, transparente, centrado | No autorizar / Editar monto |
| Enlace | 13 px, discreto; acción semántica | Ver desglose / Ver condiciones |

Máximo dos palabras en botones de uso repetido; excepciones justificadas cuando dos palabras no permiten entender la acción. `Ver condiciones`, `Seguir buscando`, `No autorizar`, `Editar monto` son válidos. No utilizar flechas a la derecha dentro de botones de confirmación. El enlace de desglose sí puede tener un pequeño chevron. Solo una confirmación sólida por modal. En estados bloqueados, la acción alternativa recomendada debe verse clara, no parecer un botón deshabilitado adicional.

### 7.9 Agente, mensajes y propuestas

Pantalla por diseñar en alta fidelidad, no mostrada por la última lámina. Conservar título Agente 28/700, conversación desplazable, entradas del usuario en superficie secundaria, respuestas del agente sobre canvas o grupo plano. No poner todas las respuestas en cajas ni usar avatar de robot grande. El compositor tiene input de altura mínima 48, nombre accesible, botón enviar 44, zona segura y comportamiento correcto con teclado. El agente puede preguntar por marca, uso, presupuesto, fecha y restricciones; mostrar resumen editable de intención cuando estén recogidos. Las propuestas financieras aparecen como objetos estructurados con importe/estado y enlace «Revisar» a la sheet, no como un botón de transferencia dentro del mensaje. Diferenciar «buscando», «sin novedades», «encontré oferta», «revisa propuesta», «ejecutado» con estados explícitos y no con animaciones infinitas. No mostrar razonamientos internos privados; explicar motivos relevantes y verificables.

## 8. Pantallas y rutas de producción (trazabilidad PRD)

Conservar identificadores S-01…S-20 del PRD y C-01…C-30 de componentes. La navegación reorganiza su ubicación, no crea veinte páginas obligatorias. El alcance M0 incluye los esenciales; M1 condicionado no debe retrasar la primera maqueta.

| ID PRD | Superficie | Destino V6 / presentación | Qué debe aparecer |
|---|---|---|---|
| S-01 | Bienvenida y conexión | Acceso, pantalla propia | Identidad, explicación breve de datos/permiso, conexión demo, sin credenciales reales |
| S-02 | Inicio | Global Inicio | Hero US$35, cobro retrasado, oferta, meta, actividad, campana |
| S-03 | Contexto financiero | Inicio > desglose; Movimientos > Compromisos | Conciliación, ingresos acreditados/esperados, obligaciones, reserva |
| S-04 | Gastos y suscripciones | Movimientos con segmentos | Actividad registrada, compromisos y Por revisar |
| S-05 | Detalle de recurrente | Movimientos > detalle/sheet | Monto, frecuencia, estado y alternativas; confirmar cambio solo con evidencia |
| S-06 | Anomalía | Movimientos > Por revisar > detalle | Comparar movimientos; posible duplicado, resolución, acción de protección condicionada |
| S-07 | Ofertas y seguimiento | Metas > Ofertas; Inicio > oferta | Catálogo, precio, filtros relevantes, estado de búsqueda; alternativas de gastos también desde Por revisar |
| S-08 | Intención de compra | Agente > resumen editable | Marca, especificaciones, máximo/objetivo, plazo, preferencias, seguimiento |
| S-09 | Oferta de producto | Metas/Inicio > sheet | Precio US$799, fondo US$720, libre US$35, brecha US$44; Seguir buscando |
| S-10 | Comparación de planes | Movimientos > Por revisar | Costos equivalentes, condiciones, liquidez, ahorro potencial |
| S-11 | Metas | Metas > Mis metas/detalle | Progreso, monto objetivo, plazo, búsqueda, edición/pausa/aporte |
| S-12 | Agente | Global Agente | Conversación y objetos estructurados; no autorización por mensaje suelto |
| S-13 | Replanificación | Inicio > Ver plan / Compromisos | Cliente A, US$600 retrasados, obligaciones y reserva; cambio antes/después |
| S-14 | Cambio de recurrente y aporte | Por revisar > confirmar > revisar aporte | Cambio confirmado, gasto futuro liberado, propuesta independiente |
| S-15 | Notificaciones | Campana | Alertas/hallazgos, fecha, leído/no leído y deep link |
| S-16 | Autorización | Sheet de decisión | Importe, tres datos financieros, motivo breve, Autorizar/No autorizar o bloqueo |
| S-17 | Resultado y recibo | Sheet expandida o detalle | Estado verificado, referencia, importe, fecha, antes/después; demo explícita |
| S-18 | Historial e impacto | Inicio o Movimientos > historial | Propuestas, búsquedas, decisiones, operaciones, ahorro potencial vs realizado |
| S-19 | Tarjetas | Movimientos/Ajustes; M1 condicionado | Alias, últimos cuatro dígitos, estado; impacto de congelar, autorización |
| S-20 | Preferencias y permisos | Ajustes | Reglas, reserva, seguimiento, tema, privacidad, revocación; sin modificar reglas silenciosamente |

### 8.1 Composición exacta de las vistas de referencia

**Inicio, estado B:** cabecera → Hero en canvas → dos tarjetas compactas prioritarias (cobro y oferta) → etiqueta Tu meta + enlace Ver meta → tarjeta de progreso → Actividad del agente (recurrente y posible duplicado) → barra inferior. Separar secciones 32 px; tarjetas prioritarias entre sí 12 px. En la imagen, el modo claro puede mostrar menos filas por tamaño de dispositivo; el producto conserva todas mediante scroll.

**Movimientos:** cabecera → control segmentado → panel activo. Compromisos (estado B) muestra Hero «Comprometido y protegido» US$465, contexto US$500 operativos/US$35 libres, grupo de cinco filas: software US$60, internet US$40, alquiler US$250, reserva US$100, entretenimiento US$15. Actividad muestra solo registros históricos/observados; no fingir que los compromisos futuros ya fueron pagados. Por revisar muestra posible duplicado US$30, renovación prevista y acceso a alternativas. No restar el duplicado dos veces. El HTML es una muestra reducida de Actividad y Por revisar; la producción completará el contenido y los estados del PRD.

**Metas:** cabecera → Mis metas / Ofertas → tarjeta de objetivo, progreso, plazo y seguimiento → oferta compacta relevante con Ver oferta → próxima búsqueda. Ofertas presenta resultados y acciones; las alternativas a suscripciones se acceden también en Por revisar. Crear/editar objetivos desde Agente o desde Metas; en M0 una meta completa. No relegar todas las ofertas al chat.

**Hojas de decisión:** estado B oferta US$799 con falta US$44; estado C aporte elegible US$15, libre US$50→35 y fondo US$720→735, reserva US$100; estado E aporte bloqueado US$15 con libre US$10, nuevo gasto US$40, reserva US$100. No habilitar Autorizar en B ni E. El botón de C solo autoriza en el escenario; una maqueta sin backend registra una simulación o abre su descripción, no ejecuta dinero real.

## 9. Estados, microcopy y movimiento

| Estado | Patrón visual | Acción segura |
|---|---|---|
| Normal | Lista o card con datos y estado | Consultar detalle |
| Carga | Skeleton neutro, conserva altura de las filas, sin números falsos | Esperar/reintentar si falla; `aria-busy` |
| Vacío | Mensaje breve «Sin novedades» / «Sin metas activas» | Crear meta, ver seguimiento; no forzar compra |
| Error de conexión | Mensaje causal y fecha de datos anteriores | Reintentar; no autorizar sobre datos obsoletos |
| Información parcial | «Costo por verificar», «Saldo sin actualizar» | Verificar condiciones |
| Oferta vencida | Texto «Oferta vencida», precio histórico claramente identificado | Seguir buscando |
| Fondos insuficientes | Brecha en texto ámbar/rojo y CTA bloqueado o ausente | Editar monto/seguir buscando |
| Pendiente de aprobación | Importe, operación, vigencia y reglas | Revisar/autorización explícita |
| En ejecución | Estado de proceso, evitar doble envío | No repetir clic; esperar resultado en UI |
| Confirmado | Estado verde, comprobante, valores confirmados | Ver recibo |
| Rechazado/cancelado | Texto neutral «No autorizado» | Volver, crear propuesta nueva si procede |
| Fallido | Causa conocida si existe; no declarar éxito | Revalidar y reintentar solo si procede |
| Incierto | «Resultado por verificar» | Consultar estado; no repetir movimiento |

Microcopy: español natural, directo, sin paternalismo ni presión de compra. Los metadatos de lista son breves; no obligar a frases de tres palabras cuando se pierde información financiera (p. ej. «US$ 600 pendientes»). Un título y una línea de estado son suficientes en la mayoría de filas. Las condiciones y razones completas se consultan en detalle. Los textos de autorización requieren precisión aunque ocupen más líneas en dispositivos pequeños. No afirmar fraude, cancelación comercial o ahorro confirmado sin evidencia.

Animación propuesta: 120–180 ms hover/selección, 180–240 ms sheet, no rebotes; evitar animación constante. No animar el saldo como contador de casino. Skeleton estático o pulso suave, respeta movimiento reducido. Al cambiar tema no alterar dimensiones ni estado financiero. Tema claro/oscuro/sistema en ajustes, preferencia local y persistencia en futura app; HTML solo conmuta localmente sin persistir. No diseñar una paleta distinta según hora o estado de cuenta.

## 10. Contrato financiero y datos compartidos de demo

Usar un único fixture lógico del PRD §11, independiente del tema y de la pantalla. Los importes son sintéticos y están expresados en US$ equivalentes para simplificar la demo. Usuario ficticio Martín, freelancer argentino. No es una cuenta real ni una cotización comercial real.

| Estado | Operativo | Esenciales | Reserva | Recurrente | Libre | Fondo meta | Total fondos propios | Cobro esperado |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| A previsto | 500 | 350 | 100 | 15 | 35 | 720 | 1220 | 600 previsto |
| B retrasado | 500 | 350 | 100 | 15 | 35 | 720 | 1220 | 600 retrasado |
| C cancelación confirmada | 500 | 350 | 100 | 0 | 50 | 720 | 1220 | 600 retrasado |
| D aporte confirmado (simulado) | 485 | 350 | 100 | 0 | 35 | 735 | 1220 | 600 retrasado |
| E rama bloqueada desde C | 500 | 390 | 100 | 0 | 10 | 720 | 1220 | 600 retrasado |

Libre = operativo acreditado − esenciales − reserva − recurrente. Si el resultado es negativo, no presentar una cantidad negativa como dinero gastable: mostrar disponible 0 y déficit por separado. El fondo para laptop está fuera del operativo, por eso no se resta nuevamente. Las obligaciones esenciales son 250 + 40 + 60 = 350. Un duplicado histórico de 30 ya está considerado en saldo inicial si corresponde al hero; es una señal, no un nuevo débito.

Objetivo 850, máximo 1000, fondo 720, plazo tres meses, laptop Lenovo nueva para programación, 16 GB RAM mínimo, SSD 512 GB mínimo, garantía local. Oferta O-02 799 total simulado, comercio demo B. B: 720 + 35 = 755 → brecha 44. C: 720 + 50 = 770 → brecha 29. D: 735 + 35 = 770 → brecha 29; el aporte no crea recursos. E: 720 + 10 = 730 → brecha 69. Para cualquier uso de libre, requerir autorización. La cancelación confirmada libera obligación futura, no genera ingreso. No contar el ahorro futuro de 15 y el aporte de 15 como 30 de beneficio.

## 11. Hero Flow y alcance de la primera maquetación

1. Usuario escribe «Quiero una laptop Lenovo para programar» en Agente.
2. El agente solicita información faltante, presenta intención editable y crea/activa meta asociada al fondo ficticio preexistente.
3. En Metas se muestra 720/850 y seguimiento nocturno. Un evento de búsqueda demo encuentra la oferta 799; Inicio notifica.
4. Ver oferta → sheet muestra brecha 44. No permite compra. Continúa seguimiento.
5. Cliente A informa retraso del cobro 600 → Inicio muestra Ver plan → contexto financiero no utiliza dinero pendiente.
6. Movimientos > Por revisar → recurrente 15 y alternativa. Usuario confirma cambio del comercio en fixture. Estado C.
7. Propuesta de aporte 15 → revisión de tres filas → Autorizar con consentimiento explícito.
8. En simulación funcional futura, resultado D con recibo y fondo 735; en maqueta de referencia se muestra la propuesta sin ejecutar y un detalle local.
9. Rama alternativa: volver a C, aparece gasto esencial 40 → E, libre 10 → aporte 15 bloqueado; Editar monto. No modificar saldos.

El recorrido es el eje de la demo. Los módulos secundarios se diseñan sin ampliar el alcance a gestión de empleados, otras cuentas bancarias o inversiones. La búsqueda en vivo, el congelamiento real y los movimientos de alcancía dependen de capacidades habilitadas; no presumirlas en esta fase. Una interfaz navegable con fixtures es diferente de un agente funcional. No prometer que la maqueta HTML realiza búsquedas nocturnas, conecta Belo o ejecuta operaciones.

## 12. Checklist de aceptación visual, UX y seguridad

| ID | Comprobación | Resultado exigido para producción |
|---|---|---|
| VIS-01 | Canvas y cards en ambos temas | Coinciden exactamente con tokens; tarjetas elevadas |
| VIS-02 | Barra inferior y sheets | Colores y bordes correctos; no solapan acciones |
| VIS-03 | Lista de 5 filas | Un grupo, 20 px gap, 40 px círculo, sin divisores internos |
| VIS-04 | Jerarquía | 28/700 título y 38/700 Hero; secciones 13/500 y filas 15/500 |
| VIS-05 | Botones | Acción compacta 32 px, confirmación 48 px, texto centrado; ningún blanco de confirmación en feed |
| VIS-06 | Cifras | Tabulares, formato coherente, redondeo de progreso |
| VIS-07 | Contraste | Texto normal 4,5:1, estados comprensibles sin color |
| VIS-08 | Safe area | Última fila alcanzable; 104 px o cálculo de safe area |
| VIS-09 | Densidad | No hay cajas anidadas ni títulos descriptivos redundantes |
| VIS-10 | Temas | Mismo orden, dimensiones, datos y acciones |
| UX-01 | Navegación | Cuatro destinos, etiquetas visibles y destino activo inequívoco |
| UX-02 | Pestañas | Pulsación, teclado y swipe contextual; sin perder datos ni foco |
| UX-03 | Deep links | Alerta va a su detalle, oferta a su meta, sin ruta muerta |
| UX-04 | Detalles | Sheet conserva origen y scroll; cierre no ejecuta; foco restaurado |
| UX-05 | Estados | Default/loading/empty/error/stale, sin clipping y con texto adecuado |
| UX-06 | Mobile | 320, 375, 390, 430 px y alturas reducidas; scroll vertical, no desbordamiento |
| UX-07 | Desktop | 768, 1024, 1368 y 1440 px; sidebar propuesto, ancho de lectura |
| UX-08 | Accesibilidad | 44 px objetivo táctil real (48 en nav), teclado, zoom 200%, movimiento reducido |
| FIN-01 | Saldo B | 500−350−100−15=35, meta 720 separada, 600 no disponible |
| FIN-02 | Oferta B | 799−(720+35)=44; sin autorización habilitada |
| FIN-03 | Aporte C | 50→35, 720→735, reserva 100; solo autorización explícita |
| FIN-04 | Bloqueo E | Libre 10, aporte 15; `disabled`, alternativa Editar monto |
| FIN-05 | Estado D | No incrementar fondo si resultado pendiente, fallido o incierto |
| FIN-06 | Duplicado | «Posible duplicado», no afirmar fraude ni restar dos veces |
| FIN-07 | Promoción | No presentar plan barato como elegible sin costo total y liquidez |
| FIN-08 | Ahorro | No contabilizar pausa de tarjeta como cancelación o ahorro efectivo |
| FIN-09 | Demo | Datos sintéticos, no credenciales ni movimientos reales |

Comprobaciones realizadas en esta entrega: el HTML se cargó en Chromium usando su contenido local, se inspeccionaron colores computados de canvas/card/nav/sheet y escala Hero/section; ambos temas coinciden con los tokens, se comprobó ausencia de desbordamiento horizontal del documento y de etiquetas de segmentos a 320, 375, 390, 768 y 1368 px, se alternaron pestañas, tema y desglose, se verificó CTA bloqueado y ausencia de autorización en oferta insuficiente. No se observaron errores JavaScript en esas pruebas. Las dos capturas PNG renderizadas son de 2736 × 4694 px. Estas pruebas cubren la lámina de referencia, no la futura app completa. Falta auditar manualmente contraste de cada componente, zoom, lector de pantalla, foco completo, targets en dispositivos físicos, navegación global real, tamaños de viewport adicionales y gesto swipe en teléfono. La referencia HTML tiene algunas acciones que abren un detalle local y sheets de muestra; no es un prototipo completo con rutas/consentimiento ejecutable.

## 13. Handoff y siguiente fase

La dirección visual está cerrada en sus principios: no volver a discutir paleta, pesos o superficies al generar cada vista. Las decisiones de diseño no visibles deben seguir el sistema y documentarse. Priorizar ahora UI Design de alta fidelidad de las vistas que faltan, antes de desarrollar un backend. Construir la maqueta durante el periodo autorizado del hackathon; si estas referencias se elaboran antes del kickoff, verificar con la organización qué preparativos y reutilizaciones están permitidos. No asumir que un archivo de referencia preexistente puede incluirse automáticamente en la entrega de competencia.

### 13.1 Orden recomendado

| Etapa | Entrega |
|---|---|
| 1 | Conservar este design system y los PNG aprobados en `docs/design/` |
| 2 | Definir diseño de alta fidelidad de Inicio, Movimientos, Metas y Agente, usando exactamente el mismo shell |
| 3 | Diseñar Hero Flow completo: onboarding, intención, oferta, replanificación, comparación de suscripción, aporte, resultado, bloqueo |
| 4 | Diseñar estados (carga, vacío, error, vencido, bloqueado) y detalles secundarios, con variantes claro/oscuro |
| 5 | Crear componentes reutilizables: tokens → tipografía → icono → fila → grupo → card → tabs → sheet → app shell |
| 6 | Maquetación interactiva con fixtures compartidos, rutas y control de tema; validar visualmente antes de ampliar |
| 7 | Posteriormente especificación del agente, backend, modelo de datos, integración Belo, pruebas operativas y pitch |

### 13.2 Prompt maestro para la siguiente fase

```text
Implementa o diseña CardOps 3.0 siguiendo el PRD, el UX Flows y el Design System Dark & Light Editorial V6. Usa las dos referencias aprobadas únicamente como inspiración visual y los PNG renderizados/HTML/CSS como referencia medible. Respeta los tokens exactos, escala tipográfica, cuatro destinos, pestañas contextuales, listas sin divisores, iconos de 40/18 px, gap 20/32 px, botones compactos y sheets de decisión. El lienzo claro es #F2F2F7 y las cards #FFFFFF; el lienzo oscuro #09090B y las cards #16161A. No agregues cajas anidadas, gradientes, emojis, botones blancos en feed, títulos bold de fila ni textos redundantes. Todo en español. No cambies el PRD ni inventes datos. Usa fixtures A–E reconciliados. Una oferta US$799 con US$755 financiables tiene brecha US$44; nunca habilites Autorizar en esa oferta. Distingue sospecha de fraude, potencial de ahorro y aporte efectivo. Diseña los estados no felices. Mantén ambos temas estructuralmente idénticos. No integres backend real, no pidas secretos, no afirmes ejecución financiera. Antes de entregar, presenta capturas comparables de ambos temas, lista los cambios y las pruebas que sí se ejecutaron, y registra los pendientes. Si una referencia gráfica contradice el documento, conserva el contrato funcional y explica la diferencia.
```

### 13.3 Definition of Done de la siguiente fase de UI

Se consideran listas las vistas cuando un tercero puede reconstruirlas sin improvisar colores o interacciones, las veinte superficies del PRD están trazadas a rutas/paneles/estados, el Hero Flow y su rama bloqueada son navegables y los criterios VIS/UX/FIN relevantes se verifican. Las imágenes no son evidencia suficiente de navegación o seguridad. La UI debe estar preparada para recibir datos reales más adelante sin alterar jerarquía y semántica, pero en esta fase no necesita conectarlos. El acceso a Belo, fuentes comerciales y viabilidad agéntica continúan pendientes de validación independiente.

## 14. Registro de decisiones V6

| ID | Decisión | Estado |
|---|---|---|
| DS-01 | Identidad Tinta editorial en claro y oscuro | Dirección aprobada |
| DS-02 | Superficies V6 elevadas; colores exactos del usuario | Aprobado por indicación explícita |
| DS-03 | Tipografía restringida V5; Hero 38 px | Conservado |
| DS-04 | Cuatro destinos globales y tabs contextuales | Aprobación visual; rutas y semántica especificadas aquí |
| DS-05 | Ofertas dentro de Metas y acceso en Inicio | Conservado; no elimina Goal Hunter |
| DS-06 | Listas 20 px, secciones 32 px, icono 40/18 | Conservado |
| DS-07 | Estado activo de segmento dark carbón | Detalle propuesto, difiere de imagen blanca |
| DS-08 | Mantener texto de mayor contraste que #8E8E93 | Corrección de accesibilidad conservada |
| DS-09 | Oferta insuficiente sin autorización | Corrección financiera obligatoria del PRD |
| DS-10 | Separar registros, compromisos y revisión | Corrección semántica del PRD |
| DS-11 | Geist como preferida, fallback Inter; librería final de iconos | Pendiente de instalación/validación |
| DS-12 | UI antes de backend/agente interno | Orden solicitado por usuario |

Fin de especificación. No sustituir el PRD por este documento: ambos son complementarios. Mantener registro de futuras revisiones del sistema para que las siguientes fases no regresen a V1–V5 ni introduzcan excepciones de estilo sin motivo.
