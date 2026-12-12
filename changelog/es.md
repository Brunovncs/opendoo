# Changelog

## Sin publicar

- Antes de abrir cualquier página de internet, la IA te muestra la dirección y espera a que la permitas.
- "Ver mi PC ahora" muestra el panorama de la computadora sin necesitar una IA, desde la primera pantalla.
- Los scripts que necesitan administrador se ejecutan con un botón, con el aviso del propio Windows, sin pegar comandos.
- Las páginas y los subtítulos de YouTube ahora los lee el propio OpenDoo, sin descargar nada, y las direcciones de tu red local se rechazan.
- El pronóstico del tiempo ahora viene directo de OpenDoo, sin descargar nada: las 5 acciones del clima ya no piden el consentimiento de herramienta de la comunidad.
- El historial de conversaciones ahora se guarda en archivos en tu computadora, sin el límite de espacio de antes.
- Compartir una colección genera un enlace del sitio, que muestra las acciones y cómo instalar OpenDoo. Los códigos antiguos siguen funcionando.
- **OpenDoo ya no instala Cursor.** Cursor no publica un código para comprobar la descarga; la pantalla ahora lleva directo al sitio de Cursor, y OpenDoo lo encuentra una vez instalado.
- Correcciones y mejoras de rendimiento.

## 0.6.4

- OpenDoo ahora habla francés, chino simplificado y japonés. Elígelo en Configuración.
- "Informar un problema", en Configuración o debajo de un error, envía lo que pasó directo a quienes hacen OpenDoo, con el diagnóstico si quieres.
- Una vez al día OpenDoo envía una señal anónima: versión, idioma, Windows y cuántas acciones se ejecutaron o fallaron. Nunca lo que pediste, las respuestas ni tus archivos. Puedes desactivarla en Configuración.
- Correcciones y mejoras de rendimiento.

## 0.6.3

- Ninguna acción pide ya instalar Node.js: OpenDoo descarga lo que necesita por su cuenta, la primera vez.
- Preparar o actualizar una IA abre una ventana con el avance y el botón Cancelar. El resto de la app espera hasta que termine la instalación.
- Correcciones y mejoras de rendimiento.

## 0.6.2

- "Encontrar archivos duplicados" muestra las copias en bloques para marcar y dice cuál se queda.
- "¿Este boleto es verdadero?" comprueba los números del boleto.
- "Organizar mis gastos" y "Suscripciones que estoy pagando" muestran el total de cada categoría y los cobros de todos los meses.
- "¿Mi compañía de internet me da lo que pago?" mide tres veces y compara con la regla de Anatel.
- Correcciones y mejoras de rendimiento.

## 0.6.1

- La barra lateral se puede contraer: queda solo con el logo y los íconos, y el nombre de cada uno aparece al pasar el mouse. Ábrela y contráela con el botón junto al nombre, con el logo o con Ctrl+B. OpenDoo recuerda tu elección.
- Íconos nuevos en toda la app, más livianos y del mismo dibujo.
- Botones, enlaces y tarjetas reaccionan al instante al pasar el mouse, y las sugerencias de la barra lateral aparecen casi sin espera.

## 0.6.0

- El siguiente paso al final de un análisis dice lo que agrega la otra acción y tiene el botón "Empezar ahora". Después del clic, la misma tarjeta muestra el avance y, al final, el veredicto de la otra conversación, con el camino hasta ella. La conversación empezada así tiene arriba el enlace de vuelta.
- Los nombres largos de procesador y tarjeta de video en "Analizar mi PC" ya no se cortan: el modelo aparece completo, y el fabricante va a la etiqueta.
- Con Gemini, los bloques, gráficos y listas vuelven a aparecer: "Liberar espacio en mis carpetas" mostraba solo un párrafo, sin el bloque para marcar.
- Los bloques ya no se salen de la tarjeta con nombres de archivo largos. Cada archivo grande muestra la carpeta donde está, para distinguir dos archivos con el mismo nombre, y los muy pequeños aparecen como "< 1 MB".
- Los archivos más grandes ya no muestran piezas de programas guardadas en tus carpetas, como las DLL de un entorno de Python o los paquetes de un proyecto. Mandar una de ellas a la Papelera de reciclaje rompía el programa.
- Gemini y los otros agentes de su tipo reciben las herramientas de OpenDoo solo para leer hasta que confirmes un cambio. Antes, un "Permitir todo" en una lectura también permitía mandar archivos a la Papelera de reciclaje.
- Gemini ya no pide permiso solo para leer: medir las carpetas, ver el disco y las otras lecturas de las acciones pasan directo. Los cambios siguen pidiendo tu sí.
- "Encontrar un archivo perdido" busca en toda tu carpeta de usuario y en la Papelera de reciclaje, por el nombre, el tipo y la época, sin distinguir tildes ni mayúsculas. Cada archivo encontrado tiene los botones Mostrar en la carpeta y Abrir.
- "Organizar mis Descargas" se convirtió en bloques: cada tipo de archivo aparece con su tamaño y la carpeta a la que va, un botón guarda lo que marcaste y otro lo deshace. Nada se borra ni se sobrescribe.
- "Copia de seguridad antes de formatear" muestra tus carpetas para marcar, si caben en el disco de destino, los discos conectados y lo que vive fuera de las carpetas, como las contraseñas del navegador y WhatsApp. Un botón copia lo que marcaste.
- Internet: el camino de tu PC hasta los sitios muestra dónde se corta la conexión (Wi-Fi, router, proveedor o DNS), el Wi-Fi se convierte en un panel con señal, banda y velocidad del enlace, y la velocidad medida aparece en la misma escala que tu plan.
- "Analizar mi PC" muestra el resumen de la máquina (disco SSD o HD, cuánto tiempo lleva encendida) y un botón para la acción que resuelve lo que encontró. Las pantallas azules y los apagados aparecen en una línea de tiempo, con los códigos de error explicados.
- El chequeo de seguridad muestra un marcador de la protección y lo que no se pudo revisar sin administrador. Los drivers se convierten en una tabla con la antigüedad de cada uno, y las apps que vinieron con Windows separan lo que nadie pidió de lo que tal vez uses.
- Cuando hay pasos que solo tú puedes hacer, como reiniciar el router, aparecen como una lista para marcar, con los botones "Sí, se resolvió" y "No se resolvió".
- OpenDoo vuelve a abrir en el idioma elegido en el instalador, y los mensajes que vienen de la propia app siguen el idioma de la pantalla. Desde la 0.4.0 esa elección se ignoraba.
- Detener una conversación justo al principio, mientras la IA todavía se prepara, ahora la detiene de verdad.
- Una limpieza u organización ya hecha ya no vuelve a ofrecer el botón después de reabrir la app con el historial lleno.
- Las conversaciones largas ya no ponen lenta la app mientras la IA escribe: cada conversación se guarda por separado. Una conversación que no se puede leer queda fuera sola, sin arrastrar a las demás.
- Las herramientas de una acción están listas más rápido, mandar muchos archivos a la Papelera de reciclaje de una vez también, y la búsqueda en Mis acciones y en la Tienda ya no distingue tildes.
- Abrir OpenDoo de nuevo trae al frente la ventana que ya está abierta, en vez de abrir otra. F5, Ctrl+R y F12 ya no recargan la ventana en medio de una conversación.
- Cuando algo sale mal, la conversación dice el motivo con palabras simples y muestra el botón que lo resuelve: iniciar sesión de nuevo, elegir otro modelo, poner créditos, usar otra IA o intentar de nuevo.
- Con el proveedor sobrecargado o internet inestable, OpenDoo vuelve a intentar solo, hasta dos veces, y muestra la espera en la conversación.
- Una respuesta cortada a la mitad, interrumpida o bloqueada por el proveedor se avisa, y lo que pedía hacer no se ejecuta. Con la IA local, el aviso sugiere darle más memoria a la conversación.
- Un agente que pasa minutos sin dar señales, o repite el mismo paso que falla, se detiene con el motivo, en vez de dejar la conversación trabada.
- Puedes escribir mientras la IA trabaja: el mensaje espera a que termine la respuesta actual. Con una tarjeta de confirmación abierta, escribir responde "no permitir" y envía lo que escribiste. Solo el clic aprueba.
- Con OpenDoo en segundo plano, un aviso de Windows te dice cuando una conversación pide tu confirmación o termina, y al hacer clic se abre la conversación. Se puede desactivar en Configuración.
- Cuando se acaba el plan de Claude, OpenDoo dice a qué hora vuelve y ofrece usar otra IA.
- Con tu propia clave de API, aparece el gasto estimado del mes, según el precio público de OpenRouter y siempre marcado como estimado.
- Si un agente no puede retomar una conversación, recibe un resumen de lo que ya se habló, en vez de empezar de cero.
- "Copiar diagnóstico", en Configuración y en los errores, arma un informe sin contraseñas ni claves para pedir ayuda. OpenDoo guarda un registro solo en tu computadora, sin el contenido de las conversaciones.
- Las versiones de agente con un defecto conocido se saltan al instalar, y un agente que instalaste en una de ellas recibe un aviso.
- OpenDoo no se reinicia para actualizar en medio de una conversación, y avisa si una actualización no terminó. Una versión antigua abierta después de una más nueva no escribe encima de tu historial.
- Los detalles técnicos muestran cuánta memoria de la conversación ya se usó, y las conversaciones largas con IA en la nube también se resumen para que quepan. Una herramienta de la comunidad que los modelos no aceptan queda fuera con un aviso, en vez de tumbar la conversación.

## 0.5.5

- "Liberar espacio en mis carpetas" también se convirtió en bloques: los instaladores viejos de Descargas y tus archivos más grandes aparecen del tamaño que ocupan, y un botón manda a la Papelera de reciclaje lo que marcaste. Solo los instaladores (.exe y .msi) vienen marcados.

## 0.5.4

- Cuando pides liberar espacio, OpenDoo muestra bloques del tamaño de cada cosa que puede salir: lo que es seguro ya viene marcado, lo que cuesta volver a descargar queda para que elijas, y tus archivos nunca vienen marcados. Un botón libera lo que marcaste, sin necesidad de escribir nada.
- Privacidad, programas que abren con Windows, apps que vinieron de fábrica y los otros ajustes se convierten en una lista para marcar y aplicar de una vez. Lo que vale para todos aparece una sola vez, y solo lo que pide cuidado lleva una etiqueta.
- Al terminar, la conversación resume en una línea lo que se hizo, como "Se liberaron 12,1 GB · 8 cambios hechos", y muestra el comando para ejecutar lo que quedó como script.
- Con Claude Code, ChatGPT (Codex) y los otros agentes, los gráficos, las listas y los bloques aparecen igual que con los otros modelos, en lugar de solo texto.

## 0.5.3

- Después de actualizar, OpenDoo muestra las novedades de la versión nueva, y de todas las que te saltaste.
- El aviso de actualización se convirtió en una barra en la parte superior de la ventana: muestra la versión nueva, las novedades antes de descargar, el progreso de la descarga y el botón para reiniciar.
- Instalar Gemini ya no se detiene en "El servidor del fabricante pidió esperar un poco": cuando GitHub limita las consultas (algo común en internet móvil o de empresa, donde mucha gente comparte la misma dirección), OpenDoo descarga desde la página del lanzamiento, comprobando el mismo hash.
- Cuando la sesión de una IA vence (en ChatGPT aparecía "failed to refresh token: 401 Unauthorized"), la conversación avisa en tu idioma y muestra el botón "Iniciar sesión de nuevo". La IA queda desconectada hasta que vuelvas a iniciar sesión, aunque su programa todavía diga que está conectado.

## 0.5.2

- Respuestas más fáciles de leer: la IA empieza con un resumen, pone en una tabla lo que tiene los mismos datos, y lo que pide tu atención aparece en una lista con etiquetas de colores ("Corregir", "Actualizar", "Se puede ignorar"). Los enlaces a sitios se convierten en botones que abren el navegador.
- Las tarjetas de confirmación muestran cada cambio con un título corto, el efecto y avisos como "Pide reiniciar" o "Necesita administrador". Los comandos y textos técnicos quedan guardados en "Detalles técnicos", y la lista de cambios ya no se repite en el texto de la respuesta.
- Los pedidos que solo leen llevan la etiqueta "Solo mira". Los botones se hicieron más cortos: "Permitir las próximas iguales" y "Permitir todo".
- Las herramientas de la comunidad piden permiso en una sola tarjeta, diciendo para qué sirve cada una.
- En los agentes, las búsquedas en la web se convierten en un grupo ("Buscó en la web 10 veces"), sin comillas ni códigos, los pasos internos desaparecen y los errores técnicos en inglés se convierten en "no respondió".
- Mientras la IA trabaja en una conversación, una onda fina color vainilla corre encima del campo de texto, en lugar de las líneas que corrían debajo. Las líneas que aparecían al permitir un cambio se quitaron.
- Las teclas y los botones tienen bordes y sombras más limpios.

## 0.5.1

- Las versiones nuevas y las actualizaciones automáticas pasan a venir del repositorio principal de OpenDoo en GitHub, junto con el código.

## 0.5.0

- Inicio nuevo: "Seguir donde lo dejaste" muestra la conversación que te espera, y puedes permitir ahí mismo cuando el cambio es pequeño. El acceso rápido se convirtió en teclas, y los números del 1 al 9 inician las acciones.
- La Tienda empieza por el problema: cuenta lo que está pasando o elige uno de los problemas comunes. También trae las acciones populares y kits listos.
- Mis acciones se convirtió en un teclado: arrastra una acción a la primera fila para ponerla en el acceso rápido.
- Configuración bajó al pie de la barra lateral. El eslogan salió de la barra y de la pantalla de bienvenida, que ahora va directo al grano: conectar la IA que ya usas.

## 0.4.1

- OpenDoo tiene un color, la vainilla. Solo aparece donde algo pasa: los botones para iniciar una acción y para permitir un cambio, que ahora parecen teclas.
- Las acciones se convierten en teclas que se hunden al presionarlas. Permitir un cambio puede hacer un clic de tecla; actívalo en Configuración.
- El color de acento predeterminado pasa a ser neutro. Quien ya había elegido otro color lo conserva.
- Líneas paralelas: se dibujan en la pantalla de bienvenida, corren mientras la IA trabaja y se convierten en una marca de verificación cuando permites un cambio.
- El aviso de actualización muestra teclas presionándose mientras descarga, y el instalador tiene líneas animadas durante la instalación.

## 0.4.0

- Doable ahora se llama OpenDoo. El ícono sigue siendo el mismo. La actualización quita el Doable instalado y trae consigo el historial, la configuración, las herramientas instaladas y las claves de API. Los códigos de colección generados antes siguen valiendo.
- La app y el instalador existen en inglés, portugués y español. El instalador empieza con la elección del idioma, y la app abre en él.
- El tema oscuro es el predeterminado.
- El código es abierto, bajo la licencia MIT.

## 0.3.0

- Nada es simulado. Las acciones de demostración ahora se ejecutan de verdad, con herramientas propias de OpenDoo para PC, red, archivos, documentos, impresoras, enlaces y recordatorios. Los MCP ficticios salieron del catálogo.
- Nueva acción "Revisar los drivers": muestra los dispositivos con problemas, los drivers olvidados de programas desinstalados y la antigüedad de los drivers de video, red, audio y Bluetooth. Para los viejos, busca la versión en el sitio del fabricante.
- OpenRouter de verdad: iniciar sesión con la cuenta, ver el crédito, elegir el modelo y definir un límite de gasto por mes. Las claves de API (Anthropic, OpenAI, Google) también funcionan, guardadas en el Administrador de credenciales de Windows.
- La tienda tiene la sección "Recomendadas", con las acciones más útiles del día a día.
- Las colecciones se comparten con un código: quien lo recibe lo pega en "Importar colección".
- El menú de uso de tu IA abre en la app (antes fallaba por falta de permiso).
- Los errores que vienen de los agentes y MCP ocultan claves y tokens antes de aparecer en pantalla.
- Abierto en el navegador, OpenDoo avisa que necesita la app.
- Confirmar una lista de cambios permite solo lo que está en ella. Antes, un "sí" dejaba al agente hacer cualquier cosa durante el resto de la conversación. En Codex el modo de solo lectura nunca se desactiva, y Claude Code ya no recibe PowerShell y escritura de archivos de rebote.
- Nuevo "Permitir los próximos pedidos iguales en esta conversación": organizar 200 archivos ya no pide 200 confirmaciones. "Permitir todo" ahora vale hasta el final de la conversación, y no solo hasta el próximo mensaje.
- Los agentes instalados preguntan antes de abrir páginas y antes de leer carpetas con contraseñas y claves (.ssh, credenciales, datos de los navegadores). Las herramientas de la comunidad también piden permiso en los agentes.
- "Revisar un enlace" ya no visita el sitio: analiza la dirección, letras cambiadas, acortadores y la antigüedad del dominio. Visitar se convirtió en un paso aparte, con confirmación y sin acceso a la red de la casa.
- Copiar archivos salta las carpetas privadas y nunca escribe en la carpeta Inicio de Windows ni en carpetas del sistema. Una copia grande ya no traba las otras herramientas.
- Los archivos de OneDrive que están solo en la nube vuelven a aparecer en las búsquedas y en los duplicados, sin descargarse.
- Las hojas de cálculo y los extractos traen los totales calculados sobre todas las filas, y la IA ya no suma a mano un fragmento cortado.
- La confirmación de la limpieza del disco aparece en portugués, y solo vale la vista previa que el propio OpenDoo generó.
- 10 acciones nuevas: ¿Este boleto es verdadero?, ¿Mi compañía de internet me da lo que pago?, Entender un contrato, ¿Qué es este programa?, ¿Mi PC aguanta este juego?, Recordar IPVA, licencia de conducir y licenciamiento, Copia de seguridad antes de formatear, Suscripciones que estoy pagando, Alerta de tormenta y Revisar un enlace antes de hacer clic.
- "Wi-Fi lento" mide de verdad la señal, la banda y el canal. "¿Mi PC aguanta?" lee la tarjeta de video.
- Las acciones recomendadas y las que ya vienen en la biblioteca se ejecutan sin instalar nada. Las que necesitan Node.js lo avisan en la página de la acción.
- La limpieza del disco dice con claridad lo que se borra para siempre y pregunta antes de tocar la Papelera de reciclaje, Descargas y windows.old.
- Los errores aparecen en portugués sencillo, sin códigos.
- Un dato guardado con un defecto ya no borra favoritos, colecciones e historial: el resto se mantiene y se guarda una copia de seguridad. Con el almacenamiento lleno, las conversaciones viejas se recortan en lugar de dejar de guardarse.
- La conversación ya no arrastra la pantalla hacia abajo cuando subiste a leer. La app es más liviana mientras la IA escribe.
- "Empezar de cero" también borra las claves de API del Administrador de credenciales.
- Con el tope de gasto de OpenRouter, la conversación se detiene en cuanto se alcanza el tope.
- Las fuentes vienen con la app, sin llamar a Google cada vez que se abre.
- Un error en una pantalla muestra una página para recargar, en lugar de dejar la ventana en blanco.

## 0.2.0

- 18 acciones nuevas con MCP de verdad:
  - En internet: Buscar en internet, Verificar si una noticia es verdadera, Noticias sobre un tema, Resumir un video de YouTube, ¿Vale la pena comprarlo?, ¿Esta tienda es confiable?, Apareció un error, ¿y ahora?, Qué cocinar con lo que tengo y Armar un itinerario de paseo.
  - En Windows: Menos rastreo en Windows, Quitar los programas que vinieron con la PC, Chequeo de seguridad de la PC, Mejorar la PC para juegos, ¿Puedo borrar esta carpeta? y Deshacer un cambio.
  - En el día a día: Encontrar un archivo perdido, Qué llevar en la maleta y ¿Se puede hacer actividad al aire libre?
- Búsqueda en internet con DuckDuckGo, sin registro. Es un MCP de la comunidad, así que OpenDoo pide permiso antes de instalarlo.
- "Encontrar un archivo perdido" usa el servidor oficial de archivos en modo de solo lectura: ve nombres, tamaños y fechas, y no puede mover ni borrar.
- Las acciones que necesitan un enlace, una pregunta o una ciudad ahora lo piden en una caja justo al principio, también con la IA local.
- La conversación muestra lo que el agente está haciendo en portugués ("Buscando en internet") en lugar del nombre técnico de la herramienta.
- Documentos y Escritorio se encuentran aunque estén dentro de OneDrive.
- Tres colecciones nuevas: Internet sin miedo, Windows en orden y Para el día a día.
- OpenDoo revisa Node.js antes de ejecutar un MCP. Si falta o es más viejo de lo que el MCP pide, la conversación dice qué versión instalar. "Organizar mis Descargas" y "Encontrar un archivo perdido" piden Node.js 24 o más nuevo.
- La limpieza del disco y las otras acciones de agenticdisk muestran bloques visuales: lo que se puede liberar, lo que ocupa el disco y lo que la vista previa va a cambiar.
- Las respuestas dan formato a bloques de código, tablas, citas y separadores, sin acentos graves sueltos en la pantalla.
- La conversación queda centrada y muestra menos detalle técnico: sin conteo de vueltas, tokens ni nombres de herramientas.
- Más bloques: pantallas azules por mes, servicios que fallan al encender, antivirus, driver de video desactualizado, privacidad, apps que vinieron con Windows, lo que abre con Windows, "¿puedo borrar esta carpeta?" y el historial de cambios. Los nombres que agenticdisk manda en inglés aparecen en portugués.
- El marketplace muestra primero lo que toca tu computadora, después internet y día a día, y al final las acciones de demostración. Se quitaron las calificaciones y los conteos de instalación.
- Pronóstico del tiempo en un bloque: un día por línea, con el tiempo, la lluvia y el rango de temperatura de la semana.
- Resultados de la búsqueda en DuckDuckGo en una lista, con el sitio de cada uno. Cuando DuckDuckGo rechaza la búsqueda, la conversación avisa en lugar de intentar de nuevo varias veces.
- La IA local ya no se queda atascada repitiendo la misma lectura hasta el límite de vueltas: OpenDoo devuelve el resultado anterior y pide la respuesta.

## 0.1.1

- Bienvenida más simple: suscribirse a OpenDoo o conectar ChatGPT. Las otras formas quedan en "O conecta tu propio agente".
- Las acciones muestran bloques visuales en la conversación: medidores de la PC, la distribución del disco, listas y veredictos. Con la IA local, los números son los de tu computadora.
- "Ver si mis contraseñas se filtraron" revisa la contraseña de verdad en una caja protegida, sin que salga de la computadora.
- "Revisar si un mensaje es una estafa" pide el mensaje en una caja propia.
- La ventana ya no se desplaza junto con la barra lateral: solo el contenido tiene barra de desplazamiento.
- Ícono nuevo: la D con una marca de verificación, como una tecla.
- OpenDoo ahora queda en C:\Program Files\OpenDoo, y tu configuración sigue en tu carpeta de usuario. La instalación vieja, en AppData, se quita sola.
- Instalador nuevo: al final, elige si OpenDoo va al menú Inicio y al escritorio, y si se abre ahora. Reinstalar actualiza en el lugar y recuerda esas elecciones.
- Al desinstalar, elige entre conservar tus datos o quitar todo.
- El programa ahora se llama OpenDoo.exe (antes app.exe); la actualización cambia el archivo y los accesos directos sola.
- Los MCP se cierran junto con OpenDoo aunque se cierre a la fuerza, como al actualizar.

## 0.1.0

- IA local de verdad en la app de escritorio con LM Studio u Ollama: razonamiento, herramientas y estadísticas visibles en la conversación.
- MCP públicos instalados y usados de verdad por el agente (agenticdisk, Filesystem, Fetch, Open-Meteo), siempre con confirmación antes de cambiar cualquier cosa.
- Herramientas nativas para leer la PC: visión general, inicio, pantallas azules y bloqueos, carpetas grandes y red.
- Actualización automática firmada, con aviso en la barra lateral.
- El marketplace, el chat y los otros modos de ejecución siguen simulados.
