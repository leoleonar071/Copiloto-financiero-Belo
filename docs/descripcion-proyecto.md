CardOps 4.0 — Copiloto financiero conversacional para Belo

Las apps de finanzas te muestran cuánto tienes, pero no responden la pregunta que de verdad importa: «¿me alcanza?, ¿me conviene?, ¿qué hago hoy?». En Latinoamérica la respuesta es más difícil: varias monedas conviven (ARGt/ARS, USDT/USDC, BRL vía Pix), los ingresos suelen ser variables y las metas compiten por el mismo dinero. Al mismo tiempo, los asistentes que "ejecutan por chat" dan miedo: un mensaje mal interpretado no puede mover plata.

CardOps es una app móvil (React Native + Expo) con un copiloto que conversa por texto y voz y está conectado a las 18 herramientas del MCP de Belo. El usuario pregunta en lenguaje natural; el agente consulta saldos, rendimientos, alcancías, contactos y movimientos reales, calcula si la operación es viable y, si lo es, prepara un swap, una transferencia o un pago Pix. Nada se ejecuta por texto: cada operación nace como propuesta inmutable, se revisa en una hoja estructurada con montos, comisiones y destino, y se autoriza con el 2FA real de Belo. Después el sistema verifica el comprobante real y concilia el estado.

PROPUESTA DE VALOR

1. Decide con números, no con intuición. Un núcleo aritmético decimal (BigInt, cero punto flotante) calcula el saldo libre ejecutable: disponible − compromisos próximos − reserva protegida − guardrails. Responde si puedes comprar una notebook en 4 meses, si llegas a fin de mes o cuánto te falta para tu meta, con escenarios conservador, promedio y favorable.
2. Protege la liquidez antes de mover dinero. Reglas ejecutables (tope por operación, reserva intocable, monedas protegidas, rieles bloqueados) frenan la operación antes de tocar Belo y explican en lenguaje simple qué la detuvo.
3. Conversa de verdad. Chat y voz comparten memoria por hilo: puedes hablar desde una meta o un cobro concreto, y el agente mantiene el contexto y el perfil financiero vigente (ingresos, deudas, gastos fuera de Belo) sin volver a preguntar lo que ya sabe.
4. Es honesto con los límites. Si el MCP de Belo no permite algo (congelar una tarjeta, mover dinero dentro de un vault, transferir a CBU_USD/ACH/SEPA), lo dice claro y propone la alternativa válida en lugar de inventar.

QUÉ NOS DIFERENCIA

• Seguridad por arquitectura, no por prompt. El LLM no tiene ninguna herramienta confirm_*: es imposible ejecutar dinero desde un mensaje. Toda operación pasa por propuesta inmutable → revisión humana → 2FA de Belo → verificación del comprobante. Además, presupuesto duro de IA de US$1 y tope configurable por operación en vivo.
• El LLM redacta; el código decide. Router de intenciones determinista, motor de liquidez y de planificación, e inteligencia de movimientos que excluye swaps, transferencias propias, reembolsos y duplicados. Los números y las reglas no se improvisan.
• Integración profunda y real con Belo: previews de swap, transferencia y Pix; validación del titular de la llave Pix; redes y comisiones; alcancías en solo lectura; y conciliación durable de cada operación dentro del Durable Object.
• Multimoneda LATAM desde el día uno (ARGt, USDT/USDC con yield, BRL/Pix), no un "modo dólar" adaptado a la fuerza.
• Cloudflare-first: Workers + Agents SDK + Durable Object con SQLite por cuenta, aislamiento y privacidad de los datos, sin infraestructura adicional. Modo Demo aislado para recorrer todos los flujos sin credenciales ni fondos reales.

PARA QUIÉN ES

Freelancers, creadores y trabajadores con ingresos variables o en varias monedas que usan Belo para cobrar, ahorrar y pagar entre Argentina y Brasil. Gente que quiere entender su situación sin hojas de cálculo y sin entregarle el control de su dinero a un bot.

ESTADO

MVP funcional de punta a punta: app Expo con modo Live/Demo, Worker con Durable Object SQLite, chat y voz sobre el mismo orquestador, y 50 pruebas deterministas (33 de backend + 17 de frontend) más typecheck en verde.

En resumen: CardOps no es un chatbot bancario. Es un copiloto que te dice si puedes, cuida tu liquidez y solo mueve tu dinero cuando tú lo apruebas en Belo.
