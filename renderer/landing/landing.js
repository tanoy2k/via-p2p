/* Vía — Instant 1-Click Hero Entry, Gamified Live Network & Tactile Micro-Demos */

const COPY = {
  es: {
    docTitle: 'Vía — Internet ya no es privado. Tus chats sí.',
    navPqc: 'Post-Cuántico',
    navCases: 'Casos de uso',
    navBenefits: 'Ventajas',
    navDemo: 'Probar',
    navDownloads: 'Apps',
    navTech: 'GitHub',
    navTry: 'Entrá ahora',
    heroKicker: 'Privado desde el primer mensaje · Sin número de teléfono',
    betaNote: 'Vía 0.15 está en beta pública: puede tener errores y cambiar entre versiones.',
    cmpColVia: 'Vía 0.15 Beta',
    heroTitle: 'Internet ya no es privado. <span class="lp-h1-accent">Tus chats sí.</span>',
    heroLead: 'Chateá y compartí fotos, videos, historias, música y PDFs directo entre tus equipos, con cifrado de punta a punta. Si no hay ruta directa, un relay coordina la entrega: no es un archivo de tus chats.',
    heroEnterBtn: 'Entrá ahora',
    heroDropQuick: 'Subir archivo con QR temporal',
    heroDlQuick: 'Descargar Vía (Mac, Windows, Android)',
    heroDlShort: 'Descargar app',
    netStatus: 'Cifrado de punta a punta entre tus equipos',
    scTabChat: 'Chats y Stickers',
    scTabVideo: 'Videos e Historias',
    scTabMusic: 'Música',
    scTabPdf: 'PDF y QR',
    scTabRender: 'Renders 4K',
    scCipherPill: 'Privado de punta a punta',
    chipNoComp: '0% compresión',
    casesKicker: 'CASOS DE USO REALES',
    casesTitle: 'Para qué usa Vía la gente todos los días',
    casesSub: 'Desde mandar un render 4K del estudio al celular hasta pasar un contrato confidencial sin subirlo jamás a un servidor de terceros.',
    c1Tag: 'CREADORES Y ESTUDIOS',
    c1Title: 'Renders 4K, historias y fotos RAW sin compresión',
    c1Desc: 'Editás un reel o un video de 4 GB en tu compu y lo pasás directo al celular por tu Wi-Fi a toda velocidad — sin subir a Drive, sin WeTransfer y sin que nadie arruine la calidad.',
    c2Tag: 'LEGAL, FINANZAS Y SALUD',
    c2Title: 'PDFs, contratos y estudios que nunca tocan la nube',
    c2Desc: 'Mandá recibos, escrituras, presupuestos o resultados médicos con cifrado privado, QR temporal de 15 minutos o modo 1 sola vista para que nadie los archive en un servidor ajeno.',
    c3Tag: 'AMIGOS, MÚSICA Y GRUPOS',
    c3Title: 'Chat privado, música original y links sin espías',
    c3Desc: 'Compartí demos en FLAC/WAV, historias de Instagram o hilos de X sin rastreadores, chateá usando solo tu @apodo y armá grupos con videollamadas privadas.',
    c4Tag: 'AGENTES IA Y GOBERNANZA (MIT)',
    c4Title: 'Canales cifrados para agentes IA y Book de aprobaciones',
    c4Desc: 'Un agente puede registrar un canal cifrado vía MCP para reportar avances, compartir evidencia y solicitar aprobación humana. Cada decisión y su firma quedan en el Book, sin depender de plataformas propietarias.',
    pqcBadge: 'POST-CUÁNTICO, CON LÍMITES CLAROS',
    pqcTitle: 'Cifrado híbrido post-cuántico entre tus apps.',
    pqcLead: 'Cada sesión por internet entre apps actualizadas (escritorio, Android y web) combina P-256 con ML-KEM-768 (NIST FIPS 203) de forma automática: para leer el tráfico habría que romper los dos. Con versiones viejas la sesión sigue siendo clásica. En tu misma Wi-Fi la conexión va por TLS con certificados P-256 fijados.',
    pqcPill1Title: 'Híbrido P-256 + ML-KEM-768',
    pqcPill1: 'Por defecto en las apps actualizadas; sin vuelta atrás una vez negociado',
    pqcPill2Title: 'Llaves en el equipo nativo',
    pqcPill2: 'Keychain o Android Keystore en las apps. En el navegador no hay biometría.',
    pqcPill3Title: 'Cifrado E2EE · 0 rastreadores',
    pqcPill3: 'Sin telemetría. El relay guarda el directorio de @apodos (nombre y claves públicas) y, sellado, el buzón.',
    pqcP1Title: 'Sin número de teléfono ni correo',
    pqcP1Desc: 'Tu identidad es un @apodo y un Pasaporte QR. La biometría (Touch ID, Face ID o huella) existe solo en las apps de escritorio y Android.',
    pqcP2Title: 'Presencia privada por defecto',
    pqcP2Desc: 'Nadie ve cuándo estás conectado ni registra tus hábitos, salvo que vos elijas compartirlo.',
    pqcP3Title: 'Directo por tu Wi-Fi o internet',
    pqcP3Desc: 'En tu misma Wi-Fi los archivos vuelan directo entre dispositivos sin tocar la nube ni pagar almacenamiento.',
    archKicker: 'PROTOCOLO BINARIO via.v2 & GOBERNANZA AGÉNTICA (MIT)',
    archReadSpec: 'Ver spec técnica en GitHub ↗',
    cr1Title: 'P-256 + ML-KEM-768 (NIST FIPS 203)',
    cr1Desc: 'Por defecto en cada sesión por el relay, en escritorio, Android y web. Los dos secretos se combinan con HKDF-SHA-256 y cada sobre va cifrado con AES-256-GCM.',
    cr2Title: 'Buzón: X25519 + ML-KEM-768',
    cr2Desc: 'Lo que no se entrega en vivo queda sellado a la clave de buzón del equipo destino, con AES-256-GCM y firma Ed25519, hasta 7 días.',
    cr3Title: 'Contra repeticiones',
    cr3Desc: 'Cada sobre lleva hora e identificador al azar: se descarta si tiene más de 120 segundos o si ya se vio. No hay 0-RTT ni relleno de tamaño: el relay ve tamaños y horarios.',
    cr4Title: 'Canales cifrados para agentes y decisiones en el Book',
    cr4Desc: 'Un agente reporta avances, adjunta evidencia y pide aprobación humana; cada decisión y su firma quedan en el Book sin plataformas propietarias.',
    advKicker: 'POR QUÉ VÍA',
    advTitle: 'Todo lo que hoy buscás en una app, sin ceder tu privacidad',
    advSub: 'Pensada para la velocidad real del día a día: pasar archivos pesados, ver reels sin trackers, hacer videollamadas privadas y conectar agentes de IA bajo tu control.',
    adv1Title: 'QR automático en 15 min y calidad original',
    adv1Desc: 'Soltás cualquier foto, video 4K o ZIP y al instante tenés un enlace temporal con QR listo para escanear sin cuentas ni compresión, o envío directo P2P a un chat o canal.',
    adv2Title: 'Videollamadas E2EE con PiP',
    adv2Desc: 'Llamadas P2P cifradas de punta a punta y ventana Picture-in-Picture flotante que te sigue al cambiar de escritorio.',
    adv3Title: 'Visor QuickLook y enlaces sin rastreadores',
    adv3Desc: 'Abrí enlaces de sitios con contenido de videos o multimedia (fotos, música, series y otros) con relacionados, subtítulos CC y limpieza automática de parámetros espía (utm, igsh).',
    adv4Title: 'Grupos y canales con gobernanza real',
    adv4Desc: 'Roles de Propietario y Sustitutos (Admins) con transferencia segura de propiedad, sincronización E2EE en tiempo real entre Mac, Android y Web, y avatares con recorte circular.',
    adv5Title: 'Agentes IA (MCP) y Book de aprobaciones (HITL)',
    adv5Desc: 'Un agente registra un canal cifrado para reportar avances, adjuntar evidencia y pedir aprobación humana. Las decisiones y sus firmas quedan en el Book, sin depender de plataformas propietarias.',
    adv6Title: 'Una sola app coherente en todos tus equipos',
    adv6Desc: 'Mac, Windows, Android (app.via) y Web con el mismo diseño nativo, modo claro/oscuro WCAG AAA, caché offline y actualizaciones al vuelo.',
    hitlKicker: 'GOBERNANZA AGÉNTICA · MCP + HITL + BOOK (MIT)',
    hitlTitle: 'Un agente reporta avances, comparte evidencia y vos firmás la decisión',
    hitlSub: 'Cada canal cifrado aísla permisos del agente. Las decisiones humanas y sus firmas criptográficas quedan en el Book, sin depender de plataformas propietarias.',
    hitlScope: 'Canal cifrado E2EE · MCP aislado',
    hitlRole: 'Agente · MCP',
    hitlMsg1: 'Compilé los binarios de la nueva versión y pasé la suite de tests (10/10 OK). Adjunto evidencia verificable antes de publicar.',
    hitlGateTag: 'SOLICITUD DE APROBACIÓN HUMANA (HITL)',
    hitlGateAction: 'Publicar la nueva versión en GitHub Releases',
    hitlReject: 'Rechazar',
    hitlApprove: 'Aprobar y firmar',
    hitlBookWait: 'Book en espera · Tocá «Aprobar y firmar» o «Rechazar» para ver el registro firmado',
    hitlBookApproved: 'BOOK #0419 · APROBADO Y FIRMADO POR HUMANO',
    hitlBookApprovedHash: 'Ed25519:3d9a…e71c · evidencia: sha256:9f4c…8b1a · prev: sha256:4a91… · 0 SaaS propietario',
    hitlBookRejected: 'BOOK #0419 · RECHAZADO Y REGISTRADO EN AUDITORÍA',
    hitlBookRejectedHash: 'Acción bloqueada · Ed25519:7c12…b04f · evidencia preservada en Book · 0 SaaS propietario',
    cmpTitle: 'Vía frente a la mensajería tradicional en la nube',
    cmpColFeature: 'Qué te importa hoy',
    cmpColOther: 'Apps en nube',
    cmpR1: 'Sin dar tu número de teléfono ni tu correo',
    cmpR2: 'Transferencia directa por LAN o Wi-Fi cuando los equipos se ven',
    cmpR3: 'Fotos, videos 4K y archivos sin compresión ni servidores intermedios',
    cmpR4: 'Enlace y código QR temporal automático para compartir sin cuenta',
    cmpR5: 'Limpieza automática de rastreadores en links de X e Instagram',
    cmpR6: 'Asistentes de IA aislados solo al canal que vos autorices',
    m0Big: 'Día Cero',
    m0: 'Post-cuántico en sesiones y buzón',
    nerdBadge: 'SPEC TÉCNICA',
    nerdTitle: 'Cifrado Post-Cuántico, E2EE y arquitectura P2P al detalle',
    nerdSub: 'P-256 + ML-KEM-768 · Ed25519 · AES-256-GCM · LAN Gigabit / WebRTC · MCP aislado con 2FA.',
    nerd1Title: 'Sesión híbrida post-cuántica',
    nerd1Desc: 'Cada sesión por el relay combina ECDH P-256 con ML-KEM-768 vía HKDF-SHA-256, en escritorio, Android y web. Una vez que un equipo habló post-cuántico, se rechaza volver al modo clásico.',
    nerd2Title: 'Cifrado autenticado de extremo a extremo',
    nerd2Desc: 'Por el relay, mensajes y archivos van con AES-256-GCM y claves efímeras de cada conexión. El buzón usa una clave de larga duración, sin secreto hacia adelante. El relay no lee el contenido, pero ve tamaños, horarios y quién habla con quién.',
    nerd3Title: 'Identidad criptográfica sin teléfono',
    nerd3Desc: 'La identidad es un par Ed25519. En macOS y Android puede quedar en Keychain o Keystore. En la web las llaves de la sesión no salen a un llavero del sistema y no hay bloqueo biométrico.',
    nerd4Title: 'Enrutamiento en 3 niveles',
    nerd4Desc: 'Prioriza la LAN directa (HTTPS y mDNS). Si hace falta, pasa a WebRTC o al relay. El relay ve metadatos de conexión, no el contenido: si el destinatario está desconectado, el mensaje espera sellado en su buzón hasta 7 días. La velocidad depende de tu red: no hay un mínimo garantizado.',
    nerd5Title: 'Gobernanza agéntica y Book firmado (MIT)',
    nerd5Desc: 'Un agente registra un canal cifrado para reportar avances, compartir evidencia y solicitar aprobación humana. Las decisiones y sus firmas Ed25519 + SHA-256 quedan en el Book sin plataformas propietarias.',
    nerd6Title: 'Higiene de enlaces',
    nerd6Desc: 'Elimina parámetros espía (utm, igsh, fbclid) antes de resolver las vistas previas de enlaces.',
    nerdGithub: 'Auditar arquitectura y código en GitHub ↗',
    nerdDisclaimer: 'La criptografía de Vía no tiene auditoría externa. El detalle de qué cubre y qué no está en <a href="https://github.com/tanoy2k/via-p2p/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer">SECURITY.md</a>.',
    netScoreSuffix: 'envíos al toque',
    nodeCompu: 'Tu Compu',
    nodeSofi: '@sofi · en línea',
    nodeCelu: 'Tu Celu',
    nodeNico: '@nico · amigos',
    netHint: 'Tocá para probar:',
    actPhoto: '📸 Pasar foto original',
    actChat: '💬 Mandar mensaje',
    actBurn: '💣 Foto de 1 vista',
    actClip: '📋 Copiar al celu',
    b1Tag: 'MODO 1 SOLA VISTA',
    b1Title: 'Mandás un link, lo abren una vez y el enlace se quema',
    b1Reset: 'Probar otra vez',
    b1Meta: 'Calidad original · Se borra apenas la abren',
    b1Action: 'Abrir archivo',
    b1BurnedTitle: 'Listo: el enlace ya no se puede abrir',
    b1BurnedSub: 'El manifiesto queda marcado como quemado. Si el archivo pasó por un almacenamiento de terceros, esa copia no se borra desde acá.',
    b2Tag: 'COPIAR Y PEGAR MÁGICO',
    b2Title: 'Copiás en el celu, pegás en la compu',
    b2Btn: 'Pasar',
    b2Wait: 'Enviando…',
    b2Copied: '849 201 · Pegado',
    b3Kicker: 'LINKS LIMPIOS Y REACCIONES',
    b3Title: 'Compartí reels y links sin rastreadores',
    b3CleanBtn: 'Ver con trackers',
    b3Cleaned: 'Auto-limpio (opt-in)',
    m1Big: 'Original',
    m1: 'Fotos y videos sin compresión',
    m2Big: 'E2EE',
    m2: 'Cifrado de punta a punta en el protocolo nativo',
    m3Big: 'Solo @apodo',
    m3: 'Sin dar tu número de teléfono',
    dlTitle: 'Descargá la última versión de Vía en tu celu o compu (beta pública)',
    dlSub: 'Binarios app.via sin firma de desarrollador, con verificación SHA-256 cuando el release la publique. También podés usarla en el navegador.',
    dlMacSub: 'Apple Silicon · .dmg',
    dlWinSub: 'Windows 10 / 11 · .exe',
    dlAndSub: 'app.via · APK + OTA',
    dlWebTitle: 'Entrar vía Web',
    dlWebSub: 'iPhone · Mac · PC · Sin instalar',
    trustSummary: '¿Aviso de "desarrollador no verificado" al abrir por primera vez?',
    faqKicker: 'FAQ',
    faqTitle: 'Preguntas frecuentes y primeros pasos',
    faqWikiAll: 'Ver Wiki Técnica completa ↗',
    faq1Q: '¿Cómo creo mi usuario / @apodo sin dar mi número de teléfono?',
    faq1A: '<p>Al abrir Vía por primera vez se genera automáticamente tu identidad criptográfica <code>Ed25519</code> en tu equipo, sin mail ni teléfono. Podés elegir o cambiar tu <code>@apodo</code> y tu avatar en <strong>Ajustes → Mi cuenta</strong>, y compartir tu <strong>Pasaporte QR</strong> cuando quieras. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#1-create-your-account" target="_blank" rel="noopener noreferrer">Ver paso a paso en la Wiki ↗</a></p>',
    faq2Q: '¿Cómo activo la biometría del teléfono (Face ID / Huella / Touch ID) o 2FA?',
    faq2A: '<p>En las apps de macOS y Android las claves pueden quedar en Keychain o Android Keystore, y el bloqueo biométrico depende del sistema. <strong>La web no tiene biometría ni frase de respaldo en pantalla.</strong> Chatear, agregar contactos y armar grupos no requiere 2FA. Activarlo (TOTP, Touch ID o Windows Hello) reserva tu @nick y te da la insignia ✓; la aprobación de agentes sigue exigiéndolo. <a href="https://github.com/tanoy2k/via-p2p/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer">Ver el modelo de seguridad ↗</a></p>',
    faq3Q: '¿Cómo agrego contactos a mi agenda o vinculo mis propios equipos?',
    faq3A: '<p>Tocá <strong>Contactos → Conectar</strong> (o el botón <code>+</code> en Chats): podés escanear el <strong>QR con cámara en vivo</strong>, pegar el <code>@apodo</code> / enlace de invitación de otra persona, o conectar en 1 toque tus equipos detectados automáticamente en el mismo Wi-Fi. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#3-add-contacts" target="_blank" rel="noopener noreferrer">Ver paso a paso en la Wiki ↗</a></p>',
    faq4Q: '¿Cómo creo un grupo o canal privado y sumo integrantes?',
    faq4A: '<p>Desde <strong>Chats</strong> tocá <code>+</code> → <strong>Nuevo grupo / canal</strong>, elegí nombre, foto circular y visibilidad (privado E2EE o con enlace de invitación). Después sumás contactos desde tu agenda local o compartiendo el QR del grupo, con roles de Propietario y Administradores. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#7-groups-and-channels" target="_blank" rel="noopener noreferrer">Ver guía de grupos en la Wiki ↗</a></p>',
    faq6Q: '¿Cómo envío archivos pesados, notas de voz / video corto o comparto desde Android?',
    faq6A: '<p>Arrastrá archivos al chat o tocá <strong>Compartir → Vía</strong> desde cualquier app de Android para elegir el chat destino. El botón derecho alterna <strong>Micrófono ↔ Video corto</strong> con vista previa antes de enviar y gesto <code>↑</code> para manos libres. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#5-messages-voice-notes-and-short-videos" target="_blank" rel="noopener noreferrer">Ver guía multimedia en la Wiki ↗</a></p>',
    faq7Q: '¿Cómo hago llamadas, videollamadas o comparto pantalla?',
    faq7A: '<p>Toque corto en <strong>Llamar</strong> inicia voz; mantener apretado inicia videollamada P2P. En Mac/Windows podés elegir pantalla completa o ventana, y en Android usa llamadas nativas <code>CallStyle</code> sobre pantalla bloqueada con respuestas rápidas. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#8-calls-video-and-screen-sharing" target="_blank" rel="noopener noreferrer">Ver guía de llamadas en la Wiki ↗</a></p>',
    faq5Q: '¿Cómo conecto agentes de IA vía MCP y uso el Book de aprobaciones?',
    faq5A: '<p>En <strong>Ajustes → Agentes e integraciones (MCP)</strong> creás un token acotado para los canales que autorices y lo cargás en tu cliente MCP (<code>node app/mcp.js</code>). El agente reporta avances, comparte evidencia y solicita aprobación humana (<code>send_decision</code>); cada firma queda en el <strong>Book</strong>. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/mcp.md" target="_blank" rel="noopener noreferrer">Ver guía técnica MCP en la Wiki ↗</a></p>',
    trustBody: '<p><strong>macOS:</strong> <em>Clic derecho → Abrir</em> en <code>Via.app</code>. <strong>Windows:</strong> <em>Más información → Ejecutar</em>. <strong>Sin carteles:</strong> entrá directo desde el navegador. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/maintainers/releasing.md" target="_blank" rel="noopener noreferrer">Ver verificación SHA-256 y releases en la Wiki ↗</a></p>',
    footerBrand: 'Vía · Gratis y de código abierto',
    footerTech: 'Arquitectura y detalle técnico en GitHub ↗',
    pauseMotion: 'Pausar animación',
    playMotion: 'Reanudar animación',
    nickPlaceholder: 'tu-apodo',
    packets: {
      photo: { label: '📸 foto_playa.heic · Original', pop: '✨ ¡Sin perder calidad!' },
      chat: { label: '💬 "¿Sale asado hoy? 🥩"', pop: '🔥 ¡De una!' },
      reply: { label: '💬 "¡Llevo helado! 🍦"', pop: '❤️' },
      video: { label: '🎬 recital_4k.mov', pop: '⚡ ¡Llegó volando!' },
      burn: { label: '💣 secreto.jpg · 1 vista', pop: '💨 ¡Visto y borrado!' },
      clip: { label: '📋 Clave 849 201', pop: '✅ ¡Pegado!' },
    },
  },
  en: {
    docTitle: 'Vía — The internet isn’t private anymore. Your chats are.',
    navPqc: 'Post-Quantum',
    navCases: 'Use Cases',
    navBenefits: 'Advantages',
    navDemo: 'Demos',
    navDownloads: 'Apps',
    navTech: 'GitHub',
    navTry: 'Open the app',
    heroKicker: 'Private from second one · Zero cloud · No phone number',
    betaNote: 'Vía 0.15 is in public beta: expect bugs and changes between versions.',
    cmpColVia: 'Vía 0.15 Beta',
    heroTitle: 'The internet isn’t private anymore. <span class="lp-h1-accent">Your chats are.</span>',
    heroLead: 'Chat and share photos, videos, stories, music, and PDFs directly between your devices, end-to-end encrypted. When there is no direct path, a relay coordinates delivery. It is not an archive of your chats.',
    heroEnterBtn: 'Open the app',
    heroDropQuick: 'Drop a file for an instant QR link',
    heroDlQuick: 'Download Vía (Mac, Windows, Android)',
    heroDlShort: 'Download app',
    netStatus: 'Direct between your screens · E2E encrypted',
    scTabChat: 'Chats & Stickers',
    scTabVideo: 'Videos & Stories',
    scTabMusic: 'Music',
    scTabPdf: 'PDFs & QR',
    scTabRender: '4K Renders',
    scCipherPill: 'End-to-end private',
    chipNoComp: '0% compression',
    casesKicker: 'REAL-WORLD USE CASES',
    casesTitle: 'How people use Vía every single day',
    casesSub: 'From sending a 4K studio render to your phone to sharing confidential contracts without ever uploading them to a third-party server.',
    c1Tag: 'CREATORS & STUDIOS',
    c1Title: '4K renders, stories & RAW photos with zero compression',
    c1Desc: 'Export a 4 GB reel or render on your laptop and send it straight to your phone over your Wi-Fi at full speed — no Drive, no WeTransfer, no compression.',
    c2Tag: 'LEGAL, FINANCE & HEALTH',
    c2Title: 'PDFs, contracts & medical files that never touch the cloud',
    c2Desc: 'Share sensitive documents privately with an automatic 15-minute QR link or 1-view self-destruct so no third-party server ever stores a copy.',
    c3Tag: 'FRIENDS, MUSIC & GROUPS',
    c3Title: 'Private chat, original music & tracker-free social links',
    c3Desc: 'Send FLAC/WAV demos, Instagram stories, or X threads stripped of spy trackers, chat with just your @handle, and run private video calls.',
    c4Tag: 'WORK & TEAMS',
    c4Title: 'Cross-device clipboard & AI assistants under your control',
    c4Desc: 'Beam snippets, keys, and screenshots between Mac, Windows, and Android instantly, and connect AI assistants strictly to the channels you approve.',
    pqcBadge: 'POST-QUANTUM, WITH CLEAR LIMITS',
    pqcTitle: 'Hybrid post-quantum encryption between your apps.',
    pqcLead: 'Every internet session between up-to-date apps (desktop, Android and web) automatically combines P-256 with ML-KEM-768 (NIST FIPS 203): reading the traffic would require breaking both. Sessions with older versions stay classical. On the same Wi-Fi the connection uses TLS with pinned P-256 certificates.',
    pqcPill1Title: 'Hybrid P-256 + ML-KEM-768',
    pqcPill1: 'Default in up-to-date apps; no downgrade once negotiated',
    pqcPill2Title: 'Keys on native apps',
    pqcPill2: 'Keychain or Android Keystore in the apps. The browser has no biometrics.',
    pqcPill3Title: 'E2EE · 0 Trackers',
    pqcPill3: 'Your content end-to-end encrypted, no telemetry',
    pqcP1Title: 'No phone number or email',
    pqcP1Desc: 'Your identity is just your @handle and a QR Passport protected by Touch ID / Face ID.',
    pqcP2Title: 'Private presence by default',
    pqcP2Desc: 'Nobody sees when you are online or logs your habits unless you explicitly turn it on.',
    pqcP3Title: 'Direct over your Wi-Fi or internet',
    pqcP3Desc: 'On local Wi-Fi, files fly straight between devices without touching the cloud or paying for storage.',
    archKicker: 'via.v2 BINARY PROTOCOL & AGENTIC GOVERNANCE (MIT)',
    archReadSpec: 'Read technical spec on GitHub ↗',
    cr1Title: 'P-256 + ML-KEM-768 (NIST FIPS 203)',
    cr1Desc: 'Default for every relay session on desktop, Android and web. Both secrets are combined with HKDF-SHA-256 and each envelope is encrypted with AES-256-GCM.',
    cr2Title: 'Mailbox: X25519 + ML-KEM-768',
    cr2Desc: 'What cannot be delivered live is sealed to the recipient device’s mailbox key, with AES-256-GCM and an Ed25519 signature, for up to 7 days.',
    cr3Title: 'Replay protection',
    cr3Desc: 'Each envelope carries a timestamp and a random id: it is dropped if it is more than 120 seconds off or was already seen. No 0-RTT and no size padding: the relay sees sizes and timing.',
    cr4Title: 'Encrypted agent channels & signed Book decisions',
    cr4Desc: 'An agent reports progress, shares evidence, and requests human approval; decisions and signatures live in the Book with zero proprietary lock-in.',
    advKicker: 'WHY VÍA',
    advTitle: 'Everything people expect today, without giving up privacy',
    advSub: 'Engineered for real everyday speed: lossless 4K drops, tracker-free social previews, private video calls, and isolated AI agents under your control.',
    adv1Title: 'Instant 15-min QR links & original quality',
    adv1Desc: 'Drop any photo, 4K video, or ZIP to get a scannable temporary QR link with zero accounts or compression, or send P2P directly to any chat or channel.',
    adv2Title: 'E2EE video calls with floating PiP',
    adv2Desc: 'End-to-end encrypted P2P calls and a movable Picture-in-Picture window that follows you across desktops.',
    adv3Title: 'QuickLook viewer & tracker-free links',
    adv3Desc: 'Open links from video and multimedia sites (photos, music, series & more) in QuickLook with related content, auto-CC subtitles, and automatic tracker stripping (utm, igsh).',
    adv4Title: 'Groups & channels with real governance',
    adv4Desc: 'Owner & Deputy Admin roles with safe ownership transfer, real-time E2EE sync across Mac, Android, and Web, plus circular-crop avatars.',
    adv5Title: 'Isolated AI agents (MCP) with human 2FA',
    adv5Desc: 'Connect AI assistants strictly to channels you authorize with scoped, revocable tokens and human approval. Never pre-installed by default.',
    adv6Title: 'One cohesive app across all your devices',
    adv6Desc: 'Mac, Windows, Android (app.via), and Web sharing the exact native design, WCAG AAA light/dark themes, offline cache, and live updates.',
    hitlKicker: 'AGENTIC GOVERNANCE · MCP + HITL + BOOK (MIT)',
    hitlTitle: 'An agent reports progress, shares evidence, and you sign the decision',
    hitlSub: 'Each encrypted channel scopes agent permissions. Human decisions and cryptographic signatures live in the Book — zero proprietary approval lock-in.',
    hitlScope: 'E2EE encrypted channel · Scoped MCP',
    hitlRole: 'Agent · MCP',
    hitlMsg1: 'Built the new release binaries and passed the full test suite (10/10 OK). Attaching verifiable evidence before release.',
    hitlGateTag: 'HUMAN-IN-THE-LOOP APPROVAL REQUEST (HITL)',
    hitlGateAction: 'Publish the new release to GitHub Releases',
    hitlReject: 'Reject',
    hitlApprove: 'Approve & sign',
    hitlBookWait: 'Book standby · Click "Approve & sign" or "Reject" to record a signed entry',
    hitlBookApproved: 'BOOK #0419 · APPROVED & SIGNED BY HUMAN',
    hitlBookApprovedHash: 'Ed25519:3d9a…e71c · evidence: sha256:9f4c…8b1a · prev: sha256:4a91… · zero proprietary SaaS',
    hitlBookRejected: 'BOOK #0419 · REJECTED & LOGGED IN AUDIT BOOK',
    hitlBookRejectedHash: 'Action blocked · Ed25519:7c12…b04f · evidence preserved in Book · zero proprietary SaaS',
    cmpTitle: 'Vía vs. traditional cloud messaging',
    cmpColFeature: 'What matters today',
    cmpColOther: 'Cloud apps',
    cmpR1: 'Use without giving up your phone number or email',
    cmpR2: 'Direct LAN/Wi-Fi transfer without uploading to middleman servers',
    cmpR3: 'Photos, 4K videos & files without compression or middleman servers',
    cmpR4: 'Automatic temporary link & QR code to share without an account',
    cmpR5: 'Automatic tracker stripping on X & Instagram links',
    cmpR6: 'AI assistants isolated strictly to the channels you approve',
    m0Big: 'Hybrid',
    m0: 'Post-quantum sessions and mailbox',
    nerdBadge: 'TECH SPEC',
    nerdTitle: 'Post-quantum crypto, E2EE & P2P architecture under the hood',
    nerdSub: 'P-256 + ML-KEM-768 · Ed25519 · AES-256-GCM · Gigabit LAN / WebRTC · Scoped MCP with 2FA.',
    nerd1Title: 'Hybrid post-quantum session',
    nerd1Desc: 'Every relay session combines ECDH P-256 with ML-KEM-768 via HKDF-SHA-256, on desktop, Android and web. Once a device has spoken post-quantum, falling back to classical is refused.',
    nerd2Title: 'Authenticated End-to-End Encryption (E2EE)',
    nerd2Desc: 'Through the relay, messages and files use AES-256-GCM with ephemeral keys for each connection. The mailbox uses a long-term key, without forward secrecy. The relay cannot read content, but sees sizes, timing and who talks to whom.',
    nerd3Title: 'Identity without a phone number',
    nerd3Desc: 'Identity is an Ed25519 keypair. macOS and Android can keep it in Keychain or Keystore. The web session does not use a system keystore, and there is no biometric lock.',
    nerd4Title: 'Three-level routing',
    nerd4Desc: 'Prefers direct LAN (HTTPS and mDNS), then WebRTC or the relay. The relay sees connection metadata, not content: if the recipient is offline, the message waits sealed in its mailbox for up to 7 days. Speed depends on your network. There is no guaranteed minimum.',
    nerd5Title: 'Channel-Isolated AI Agents (MCP)',
    nerd5Desc: 'Scoped per-channel tokens revocable in one click, SHA-256 hash-chained local audit ledger, and mandatory human 2FA approval for sensitive actions.',
    nerd6Title: 'Zero-Tracker Link Sanitizer',
    nerd6Desc: 'Strips tracking params (utm, igsh, fbclid) client-side before resolving link previews.',
    nerdGithub: 'Audit architecture & source on GitHub ↗',
    nerdDisclaimer: 'Vía’s cryptography has no external audit yet. What it covers and what it does not is in <a href="https://github.com/tanoy2k/via-p2p/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer">SECURITY.md</a>.',
    netScoreSuffix: 'instant drops',
    nodeCompu: 'Your Laptop',
    nodeSofi: '@sofi · online',
    nodeCelu: 'Your Phone',
    nodeNico: '@nico · friends',
    netHint: 'Tap to play:',
    actPhoto: '📸 Send original photo',
    actChat: '💬 Send message',
    actBurn: '💣 1-view secret photo',
    actClip: '📋 Copy to laptop',
    b1Tag: '1-VIEW SELF-DESTRUCT',
    b1Title: 'Send a link — opened once, gone forever',
    b1Reset: 'Try again',
    b1Meta: 'Original quality · Wiped the moment they open it',
    b1Action: 'Open file',
    b1BurnedTitle: 'Viewed once and gone forever',
    b1BurnedSub: 'Nobody can open this link ever again.',
    b2Tag: 'MAGIC COPY & PASTE',
    b2Title: 'Copy on your phone, paste on your laptop',
    b2Btn: 'Send',
    b2Wait: 'Sending…',
    b2Copied: '849 201 · Pasted',
    b3Kicker: 'CLEAN LINKS & REACTIONS',
    b3Title: 'Share reels & links without spy trackers',
    b3CleanBtn: 'Show raw link',
    b3Cleaned: 'Auto-clean (opt-in)',
    m1Big: 'Original',
    m1: 'Photos & videos without compression',
    m2Big: 'E2EE',
    m2: 'End-to-end encryption on the native protocol',
    m3Big: '@handle only',
    m3: 'No phone number required',
    dlTitle: 'Download the latest Vía on your phone or computer (public beta)',
    dlSub: 'Unsigned app.via builds. Check SHA-256 when a release publishes checksums, or use it in the browser.',
    dlMacSub: 'Apple Silicon · .dmg',
    dlWinSub: 'Windows 10 / 11 · .exe',
    dlAndSub: 'app.via · APK + OTA',
    dlWebTitle: 'Open on the Web',
    dlWebSub: 'iPhone · Mac · PC · Zero install',
    trustSummary: 'Seeing an "unverified developer" prompt on first launch?',
    faqKicker: 'FAQ',
    faqTitle: 'Frequently asked questions & getting started',
    faqWikiAll: 'Open full Technical Wiki ↗',
    faq1Q: 'How do I create my @handle without giving my phone number?',
    faq1A: '<p>The first time you open Vía, your <code>Ed25519</code> cryptographic identity is generated locally — no email or phone number needed. Pick or update your <code>@handle</code> and avatar anytime in <strong>Settings → Account</strong> and share your <strong>QR Passport</strong>. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#1-create-your-account" target="_blank" rel="noopener noreferrer">Read Wiki guide ↗</a></p>',
    faq2Q: 'How do I enable phone biometrics (Face ID / Fingerprint / Touch ID) or local 2FA?',
    faq2A: '<p>Private keys are sealed in device hardware (macOS Keychain, Android Keystore). Chatting, adding contacts and groups need no 2FA. In <strong>Settings → Security</strong>, enabling <strong>local 2FA</strong> reserves your @nick, adds the ✓ badge and signs agent approvals in the Book. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#2-protect-your-account-optional-recommended" target="_blank" rel="noopener noreferrer">Read security guide ↗</a></p>',
    faq3Q: 'How do I add contacts or pair my own devices?',
    faq3A: '<p>Open <strong>Contacts → Connect</strong> (or <code>+</code> in Chats): scan a <strong>live camera QR</strong>, paste a friend\'s <code>@handle</code> / invite link, or pair your own devices discovered automatically on local Wi-Fi in one tap. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#3-add-contacts" target="_blank" rel="noopener noreferrer">Read Wiki guide ↗</a></p>',
    faq4Q: 'How do I create a private group or channel and add members?',
    faq4A: '<p>In <strong>Chats</strong>, click <code>+</code> → <strong>New group / channel</strong>, set a name, circular avatar, and visibility (private E2EE or invite link). Add contacts from your local list or share the group QR with Owner and Admin roles. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#7-groups-and-channels" target="_blank" rel="noopener noreferrer">Read groups guide ↗</a></p>',
    faq6Q: 'How do I send large files, voice/short video notes, or share from Android?',
    faq6A: '<p>Drag files into any chat or tap <strong>Share → Vía</strong> from any Android app to pick the target chat. The right-side composer button toggles <strong>Mic ↔ Short Video</strong> with inline preview before sending and swipe <code>↑</code> hands-free lock. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#5-messages-voice-notes-and-short-videos" target="_blank" rel="noopener noreferrer">Read media guide ↗</a></p>',
    faq7Q: 'How do P2P calls and screen sharing work?',
    faq7A: '<p>Short tap <strong>Call</strong> for voice; hold for video. macOS/Windows let you pick a full screen or window, and Android uses native <code>CallStyle</code> lockscreen calls with quick replies. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/getting-started.md#8-calls-video-and-screen-sharing" target="_blank" rel="noopener noreferrer">Read calls guide ↗</a></p>',
    faq5Q: 'How do I connect AI agents via MCP and use the signed approval Book?',
    faq5A: '<p>In <strong>Settings → Agents & MCP</strong>, generate a scoped token for the exact channels you authorize and configure <code>node app/mcp.js</code> in your MCP client. Agents report progress, attach evidence, and request human sign-off (<code>send_decision</code>) recorded in the <strong>Book</strong>. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/mcp.md" target="_blank" rel="noopener noreferrer">Read MCP guide in Wiki ↗</a></p>',
    trustBody: '<p><strong>macOS:</strong> <em>Right-click → Open</em> on <code>Via.app</code>. <strong>Windows:</strong> <em>More info → Run anyway</em>. <strong>Zero prompts:</strong> jump right in from your browser. <a href="https://github.com/tanoy2k/via-p2p/blob/main/docs/maintainers/releasing.md" target="_blank" rel="noopener noreferrer">Read SHA-256 verification in Wiki ↗</a></p>',
    footerBrand: 'Vía · Free & Open Source',
    footerTech: 'Architecture & technical docs on GitHub ↗',
    pauseMotion: 'Pause animation',
    playMotion: 'Resume animation',
    nickPlaceholder: 'your-handle',
    packets: {
      photo: { label: '📸 beach_trip.heic · Original', pop: '✨ Full quality!' },
      chat: { label: '💬 "Pizza tonight? 🍕"', pop: '🔥 In!' },
      reply: { label: '💬 "Bringing gelato! 🍦"', pop: '❤️' },
      video: { label: '🎬 concert_4k.mov', pop: '⚡ Instant!' },
      burn: { label: '💣 secret.jpg · 1 view', pop: '💨 Viewed & gone!' },
      clip: { label: '📋 Code 849 201', pop: '✅ Pasted!' },
    },
  },
};

function detectDefaultLang() {
  try {
    const saved = localStorage.getItem('via_lp_lang');
    if (saved === 'es' || saved === 'en') return saved;
  } catch {}
  // The product speaks Rioplatense Spanish. English only if the person chooses it.
  return 'es';
}

const state = {
  lang: detectDefaultLang(),
  burned: false,
  urlCleaned: true,
  motionPaused: false,
  netCount: 18,
};

function t(key) {
  return (COPY[state.lang] || COPY.es)[key] || COPY.es[key] || key;
}

function cleanNick(v) {
  return String(v || '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 24);
}

function getExistingSessionToken() {
  try {
    return sessionStorage.getItem('via_v2_owner_token')
      || localStorage.getItem('via_v2_owner_token')
      || sessionStorage.getItem('via-session')
      || localStorage.getItem('via-session')
      || '';
  } catch {
    return '';
  }
}

/* Direct 1-Click Real Account Entry (Registers real @nick on Vía Relay — no Demo Mode!) */
async function enterViaNow({ drop = false } = {}) {
  const inputEl = document.getElementById('lp-ob-nick');
  const submitBtn = document.getElementById('lp-hero-submit');
  const inputVal = cleanNick(inputEl?.value || '');
  let remembered = '';
  try { remembered = cleanNick(localStorage.getItem('via_last_nick') || ''); } catch {}
  const existingTok = getExistingSessionToken();

  // If user already has an active real session and didn't type a different @nick, enter directly
  if (existingTok && (!inputVal || inputVal === remembered)) {
    location.href = `/v2/${drop ? '?drop=1' : ''}#session=${encodeURIComponent(existingTok)}`;
    return;
  }

  const nick = inputVal || remembered || `via-${Math.floor(1000 + Math.random() * 9000)}`;
  if (submitBtn) submitBtn.disabled = true;
  try {
    const { address } = await window.ViaWebKey.get();
    const tryRegister = async (handle) => {
      const proof = await window.ViaWebKey.registerProof(handle);
      const r = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ person: handle, handle, device: 'Vía Web', ...proof }),
      });
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, data };
    };
    let reg = await tryRegister(nick);
    if (!reg.ok && reg.status === 409 && !inputVal) {
      reg = await tryRegister(`${nick.slice(0, 18)}-${String(address).slice(0, 4)}`);
    }
    if (reg.ok && reg.data?.token) {
      const tok = reg.data.token;
      const finalNick = reg.data.nick || nick;
      try {
        sessionStorage.setItem('via_v2_owner_token', tok);
        localStorage.setItem('via_v2_owner_token', tok);
        localStorage.setItem('via-session', tok);
        localStorage.setItem('via_last_nick', finalNick);
        localStorage.setItem('via_local_identity', JSON.stringify({ person: finalNick, handle: finalNick, device: 'Vía Web' }));
      } catch {}
      location.href = `/v2/${drop ? '?drop=1' : ''}#session=${encodeURIComponent(tok)}`;
      return;
    }
    if (reg.status === 409 && inputEl) {
      inputEl.setCustomValidity(reg.data?.error || (state.lang === 'en' ? `@${nick} is already taken. Try another handle.` : `El apodo @${nick} ya está en uso. Probá otro.`));
      inputEl.reportValidity();
      inputEl.addEventListener('input', () => inputEl.setCustomValidity(''), { once: true });
      return;
    }
  } catch {} finally {
    if (submitBtn) submitBtn.disabled = false;
  }
  const qp = new URLSearchParams({ nick, autostart: '1' });
  if (drop) qp.set('drop', '1');
  location.href = `/v2/?${qp.toString()}`;
}

function withViewTransition(fn) {
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return document.startViewTransition(fn);
  }
  fn();
  return null;
}

function renderBurnDemo() {
  const cap = document.getElementById('demo-burn-capsule');
  const resetBtn = document.getElementById('demo-burn-reset');
  if (!cap) return;
  if (resetBtn) resetBtn.hidden = !state.burned;
  if (state.burned) {
    cap.classList.add('is-burned');
    cap.innerHTML = `
      <div class="lp-file-meta">
        <span class="lp-file-ext">💨</span>
        <div>
          <strong>${t('b1BurnedTitle')}</strong>
          <small>${t('b1BurnedSub')}</small>
        </div>
      </div>
    `;
  } else {
    cap.classList.remove('is-burned');
    cap.innerHTML = `
      <div class="lp-file-meta">
        <span class="lp-file-ext" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.5"/><path d="m21 15-4.5-4.5L9 18"/></svg></span>
        <div>
          <strong>foto_fiesta.jpg</strong>
          <small>${t('b1Meta')}</small>
        </div>
      </div>
      <button type="button" class="lp-btn lp-btn-primary lp-magnetic" id="demo-burn-trigger">${t('b1Action')}</button>
    `;
  }
}

function syncMotionButtonLabel() {
  const btn = document.getElementById('lp-motion-toggle');
  const icon = document.getElementById('lp-motion-icon');
  if (!btn || !icon) return;
  const label = state.motionPaused ? t('playMotion') : t('pauseMotion');
  btn.setAttribute('aria-label', label);
  btn.setAttribute('title', label);
  icon.innerHTML = state.motionPaused
    ? '<polygon points="6 4 20 12 6 20 6 4"/>'
    : '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>';
}

function applyLanguage() {
  document.documentElement.lang = state.lang;
  document.title = t('docTitle');
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-lp-lang]').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.lpLang === state.lang);
  });
  const nickInput = document.getElementById('lp-ob-nick');
  if (nickInput) nickInput.placeholder = t('nickPlaceholder');
  const urlBadge = document.getElementById('demo-url-badge');
  if (urlBadge) urlBadge.textContent = state.urlCleaned ? t('b3Cleaned') : t('b3CleanBtn');
  renderBurnDemo();
  syncMotionButtonLabel();
}

/* Gamified Live Network Engine: Files & Chats Flying Back & Forth */
const ROUTES = [
  { from: 'celu', to: 'compu', kind: 'photo' },
  { from: 'celu', to: 'sofi', kind: 'chat' },
  { from: 'sofi', to: 'celu', kind: 'reply' },
  { from: 'nico', to: 'compu', kind: 'video' },
  { from: 'celu', to: 'nico', kind: 'burn' },
  { from: 'compu', to: 'celu', kind: 'clip' },
];

const popTimers = new Map();

function getNodeCenter(canvas, key) {
  const el = canvas.querySelector(`[data-node="${key}"]`);
  if (!el) return { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 };
  return { x: el.offsetLeft, y: el.offsetTop };
}

function popNodeBadge(key, text) {
  const pop = document.getElementById(`pop-${key}`);
  const node = document.querySelector(`[data-node="${key}"]`);
  if (!pop || !node) return;
  pop.textContent = text;
  pop.classList.add('is-visible');
  node.classList.add('is-hit');
  clearTimeout(popTimers.get(key));
  popTimers.set(key, setTimeout(() => {
    pop.classList.remove('is-visible');
    node.classList.remove('is-hit');
  }, 1150));
}

function bumpNetScore() {
  state.netCount += 1;
  const countEl = document.getElementById('lp-net-count');
  const badgeEl = document.getElementById('lp-net-score');
  if (countEl) countEl.textContent = String(state.netCount);
  if (badgeEl) {
    badgeEl.classList.remove('is-pop');
    void badgeEl.offsetWidth;
    badgeEl.classList.add('is-pop');
    setTimeout(() => badgeEl.classList.remove('is-pop'), 260);
  }
}

function fireNetworkPacket({ from, to, kind, userInitiated = false } = {}) {
  const canvas = document.getElementById('lp-net-canvas');
  const layer = document.getElementById('lp-packets-layer');
  if (!canvas || !layer) return;

  const dict = (COPY[state.lang] || COPY.es).packets || COPY.es.packets;
  const pkt = dict[kind] || dict.photo;

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (userInitiated) {
      popNodeBadge(to, pkt.pop);
      bumpNetScore();
    }
    return;
  }

  const p0 = getNodeCenter(canvas, from);
  const p1 = getNodeCenter(canvas, to);
  const cx = canvas.clientWidth * 0.5;
  const cy = canvas.clientHeight * 0.5;
  const mx = ((p0.x + p1.x) * 0.5 + cx) * 0.5;
  const my = ((p0.y + p1.y) * 0.5 + cy) * 0.5 - 14;

  const pill = document.createElement('div');
  pill.className = 'lp-fly-pill';
  pill.textContent = pkt.label;
  const dur = userInitiated ? 1250 : 2600;
  pill.style.setProperty('--fx0', `${Math.round(p0.x)}px`);
  pill.style.setProperty('--fy0', `${Math.round(p0.y)}px`);
  pill.style.setProperty('--fxm', `${Math.round(mx)}px`);
  pill.style.setProperty('--fym', `${Math.round(my)}px`);
  pill.style.setProperty('--fx1', `${Math.round(p1.x)}px`);
  pill.style.setProperty('--fy1', `${Math.round(p1.y)}px`);
  pill.style.setProperty('--fly-dur', `${dur}ms`);

  layer.appendChild(pill);
  if (userInitiated) {
    setTimeout(() => {
      popNodeBadge(to, pkt.pop);
      bumpNetScore();
    }, Math.round(dur * 0.84));
  }
  setTimeout(() => pill.remove(), dur + 80);
}

function setupNetworkAmbientLoop() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let idx = 0;
  const tick = () => {
    if (!state.motionPaused && !document.hidden) {
      const route = ROUTES[idx % ROUTES.length];
      idx += 1;
      fireNetworkPacket(route);
    }
  };
  setTimeout(tick, 1400);
  setInterval(tick, 4600);
}

/* Pointer Micro-Interactions: Subtle Stage Tilt, Card Spotlights & Gentle Magnetic Buttons */
function setupPointerPhysics() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches) return;

  const tiltStage = document.getElementById('lp-tilt-stage');
  if (tiltStage) {
    tiltStage.addEventListener('pointermove', ev => {
      const r = tiltStage.getBoundingClientRect();
      const nx = (ev.clientX - r.left) / r.width - 0.5;
      const ny = (ev.clientY - r.top) / r.height - 0.5;
      tiltStage.style.setProperty('--tilt-y', `${(nx * 1.5).toFixed(2)}deg`);
      tiltStage.style.setProperty('--tilt-x', `${(-ny * 1.2).toFixed(2)}deg`);
    });
    tiltStage.addEventListener('pointerleave', () => {
      tiltStage.style.setProperty('--tilt-y', '0deg');
      tiltStage.style.setProperty('--tilt-x', '0deg');
    });
  }

  document.addEventListener('pointermove', ev => {
    const spot = ev.target.closest?.('.lp-spotlight');
    if (spot) {
      const r = spot.getBoundingClientRect();
      spot.style.setProperty('--spot-x', `${Math.round(ev.clientX - r.left)}px`);
      spot.style.setProperty('--spot-y', `${Math.round(ev.clientY - r.top)}px`);
    }
    const mag = ev.target.closest?.('.lp-magnetic');
    if (mag) {
      const r = mag.getBoundingClientRect();
      const dx = (ev.clientX - (r.left + r.width / 2)) * 0.06;
      const dy = (ev.clientY - (r.top + r.height / 2)) * 0.08;
      mag.style.setProperty('--mx-shift', `${dx.toFixed(1)}px`);
      mag.style.setProperty('--my-shift', `${dy.toFixed(1)}px`);
    }
  }, { passive: true });

  document.addEventListener('pointerout', ev => {
    const mag = ev.target.closest?.('.lp-magnetic');
    if (mag && !mag.contains(ev.relatedTarget)) {
      mag.style.setProperty('--mx-shift', '0px');
      mag.style.setProperty('--my-shift', '0px');
    }
  }, { passive: true });
}

/* Fallbacks for Browsers Without Native CSS Scroll-Driven Animations */
function setupScrollFallbacks() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  if (!CSS.supports('animation-timeline', 'scroll()')) {
    const progress = document.getElementById('lp-scroll-progress');
    if (progress) {
      window.addEventListener('scroll', () => {
        const scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(1, Math.max(0, window.scrollY / scrollable));
        progress.style.transform = `scaleX(${pct})`;
      }, { passive: true });
    }
  }

  if (!CSS.supports('(animation-timeline: view()) and (animation-range: entry)')) {
    const wrapper = document.querySelector('.parallax-wrapper');
    const layers = document.querySelectorAll('.parallax-layer');
    if (wrapper && layers.length) {
      const onScroll = () => {
        const rect = wrapper.getBoundingClientRect();
        const progress = (window.innerHeight - rect.top) / (window.innerHeight + rect.height);
        const clamped = Math.min(1.2, Math.max(-0.2, progress));
        layers.forEach(layer => {
          const speed = Number(layer.dataset.parallaxSpeed || 0);
          layer.style.transform = `translateY(${(clamped - 0.5) * speed * 320}px)`;
        });
      };
      const io = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) window.addEventListener('scroll', onScroll, { passive: true });
          else window.removeEventListener('scroll', onScroll);
        });
      }, { threshold: 0 });
      io.observe(wrapper);
      onScroll();
    }

    const cardIo = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const r = entry.intersectionRatio;
        entry.target.style.opacity = String(0.25 + r * 0.75);
        entry.target.style.transform = `translateY(${(1 - r) * 18}px) scale(${0.97 + r * 0.03})`;
      }
    }, { threshold: Array.from({ length: 21 }, (_, i) => i / 20) });
    document.querySelectorAll('.lp-scroll-card').forEach(el => cardIo.observe(el));
  }
}

document.addEventListener('click', ev => {
  const langBtn = ev.target.closest('[data-lp-lang]');
  if (langBtn) {
    state.lang = langBtn.dataset.lpLang === 'en' ? 'en' : 'es';
    try { localStorage.setItem('via_lp_lang', state.lang); } catch {}
    withViewTransition(() => {
      applyLanguage();
      renderShowcase(showcaseTab);
    });
    return;
  }

  if (ev.target.closest('#lp-nav-enter') || ev.target.closest('#lp-dock-web')) {
    enterViaNow({ drop: false });
    return;
  }

  if (ev.target.closest('#lp-hero-drop')) {
    enterViaNow({ drop: true });
    return;
  }

  if (ev.target.closest('#lp-motion-toggle')) {
    state.motionPaused = !state.motionPaused;
    document.documentElement.setAttribute('data-motion-paused', String(state.motionPaused));
    syncMotionButtonLabel();
    return;
  }

  if (ev.target.closest('#lp-theme-toggle')) {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = cur === 'dark' ? 'light' : 'dark';
    withViewTransition(() => {
      document.documentElement.setAttribute('data-theme', next);
    });
    try { localStorage.setItem('via_lp_theme', next); } catch {}
    return;
  }

  const arcadeBtn = ev.target.closest('[data-fire-kind]');
  if (arcadeBtn) {
    const kind = arcadeBtn.dataset.fireKind;
    const map = {
      photo: { from: 'celu', to: 'compu', kind: 'photo' },
      chat: { from: 'celu', to: 'sofi', kind: 'chat' },
      burn: { from: 'celu', to: 'nico', kind: 'burn' },
      clip: { from: 'compu', to: 'celu', kind: 'clip' },
    };
    fireNetworkPacket({ ...(map[kind] || map.photo), userInitiated: true });
    return;
  }

  const nodeBtn = ev.target.closest('[data-node]');
  if (nodeBtn) {
    const target = nodeBtn.dataset.node;
    const from = target === 'celu' ? 'sofi' : 'celu';
    const kind = target === 'compu' ? 'photo' : target === 'nico' ? 'burn' : 'chat';
    fireNetworkPacket({ from, to: target, kind, userInitiated: true });
    return;
  }

  if (ev.target.closest('#lp-net-hub')) {
    fireNetworkPacket({ from: 'celu', to: 'sofi', kind: 'chat', userInitiated: true });
    setTimeout(() => fireNetworkPacket({ from: 'nico', to: 'compu', kind: 'video', userInitiated: true }), 180);
    return;
  }

  if (ev.target.closest('#demo-burn-trigger')) {
    state.burned = true;
    const t0 = withViewTransition(() => renderBurnDemo());
    const focusReset = () => document.getElementById('demo-burn-reset')?.focus();
    if (t0?.finished) t0.finished.finally(focusReset);
    else focusReset();
    return;
  }

  if (ev.target.closest('#demo-burn-reset')) {
    state.burned = false;
    const t0 = withViewTransition(() => renderBurnDemo());
    const focusTrig = () => document.getElementById('demo-burn-trigger')?.focus();
    if (t0?.finished) t0.finished.finally(focusTrig);
    else focusTrig();
    return;
  }

  if (ev.target.closest('#demo-clip-trigger')) {
    const spark = document.getElementById('demo-clip-spark');
    const out = document.getElementById('demo-clip-out');
    const row = document.getElementById('demo-clip-mac');
    if (spark) {
      spark.classList.remove('is-firing');
      void spark.offsetWidth;
      spark.classList.add('is-firing');
    }
    setTimeout(() => {
      if (out) {
        out.classList.remove('is-sending');
        out.textContent = t('b2Copied');
      }
      if (row) {
        row.classList.remove('is-flashed');
        void row.offsetWidth;
        row.classList.add('is-flashed');
        setTimeout(() => row.classList.remove('is-flashed'), 700);
      }
    }, 180);
    return;
  }

  const urlPill = ev.target.closest('#demo-url-toggle');
  if (urlPill) {
    state.urlCleaned = !state.urlCleaned;
    withViewTransition(() => {
      urlPill.classList.toggle('is-clean', state.urlCleaned);
      const badge = document.getElementById('demo-url-badge');
      if (badge) badge.textContent = state.urlCleaned ? t('b3Cleaned') : t('b3CleanBtn');
    });
    return;
  }

  const reactPill = ev.target.closest('[data-demo-react]');
  if (reactPill) {
    const on = reactPill.classList.toggle('is-on');
    const b = reactPill.querySelector('b');
    if (b) {
      const n = Math.max(0, (parseInt(b.textContent, 10) || 0) + (on ? 1 : -1));
      b.textContent = String(n);
    }
    return;
  }

  const resolveHitl = (approved) => {
    const gate = document.getElementById('demo-hitl-gate');
    const actions = document.getElementById('demo-hitl-actions');
    const book = document.getElementById('demo-hitl-book');
    const title = document.getElementById('demo-hitl-book-title');
    const hash = document.getElementById('demo-hitl-book-hash');
    const resetBtn = document.getElementById('demo-hitl-reset');
    if (!book) return;
    gate?.classList.add('is-resolved');
    if (actions) actions.hidden = true;
    if (resetBtn) resetBtn.hidden = false;
    book.classList.remove('is-approved', 'is-rejected');
    book.classList.add(approved ? 'is-approved' : 'is-rejected');
    if (title) title.textContent = approved ? t('hitlBookApproved') : t('hitlBookRejected');
    if (hash) hash.textContent = approved ? t('hitlBookApprovedHash') : t('hitlBookRejectedHash');
  };

  if (ev.target.closest('#demo-hitl-approve')) { resolveHitl(true); return; }
  if (ev.target.closest('#demo-hitl-reject')) { resolveHitl(false); return; }
  if (ev.target.closest('#demo-hitl-reset')) {
    const gate = document.getElementById('demo-hitl-gate');
    const actions = document.getElementById('demo-hitl-actions');
    const book = document.getElementById('demo-hitl-book');
    const title = document.getElementById('demo-hitl-book-title');
    const hash = document.getElementById('demo-hitl-book-hash');
    const resetBtn = document.getElementById('demo-hitl-reset');
    gate?.classList.remove('is-resolved');
    if (actions) actions.hidden = false;
    if (resetBtn) resetBtn.hidden = true;
    book?.classList.remove('is-approved', 'is-rejected');
    if (title) title.textContent = t('hitlBookWait');
    if (hash) hash.textContent = 'ledger: sha256:4a91…0c2e · firma local Ed25519 · sin SaaS propietario';
  }
});

document.addEventListener('input', ev => {
  if (ev.target.id === 'lp-ob-nick') {
    const nick = cleanNick(ev.target.value);
    const av = document.getElementById('lp-ob-avatar');
    if (av) {
      av.textContent = (nick.charAt(0) || 'V').toUpperCase();
      av.style.transform = 'scale(1.14)';
      setTimeout(() => { av.style.transform = ''; }, 160);
    }
  }
});

document.getElementById('lp-launch-form')?.addEventListener('submit', ev => {
  ev.preventDefault();
  enterViaNow({ drop: false });
});

/* ============================================================================
   LIVE MULTI-MEDIA SHOWCASE (Texting, Videos/Stories, Music, PDFs & 4K Renders)
   ============================================================================ */
const SHOWCASE_ORDER = ['chat', 'video', 'music', 'pdf', 'render'];
let showcaseTab = 'chat';
let showcaseTimer = null;

function buildRealisticQrSvg() {
  // Crisp 21x21 Version-1 QR matrix (proper 3 finder patterns + timing + realistic data modules)
  const N = 21;
  const grid = Array.from({ length: N }, () => Array(N).fill(0));
  const putFinder = (r0, c0) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const edge = r === 0 || r === 6 || c === 0 || c === 6;
        const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = (edge || core) ? 1 : 0;
      }
    }
  };
  putFinder(0, 0);
  putFinder(0, 14);
  putFinder(14, 0);
  for (let i = 8; i < 13; i++) {
    grid[6][i] = i % 2 === 0 ? 1 : 0;
    grid[i][6] = i % 2 === 0 ? 1 : 0;
  }
  const inReserved = (r, c) =>
    (r < 8 && c < 8) || (r < 8 && c >= 13) || (r >= 13 && c < 8) || r === 6 || c === 6;
  let seed = 0x5f3759df;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (inReserved(r, c)) continue;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      grid[r][c] = ((seed >>> 24) % 100) < 52 ? 1 : 0;
    }
  }
  let rects = '';
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c]) rects += `<rect x="${c + 2}" y="${r + 2}" width="1" height="1" rx="0.18"/>`;
    }
  }
  return `<svg viewBox="0 0 25 25" width="76" height="76" fill="#0a0f05" shape-rendering="crispEdges" aria-hidden="true"><rect width="25" height="25" fill="#ffffff" rx="2"/>${rects}</svg>`;
}

function buildAudioHistogramHtml() {
  // Real 44-bin audio amplitude histogram (normalized dB envelope)
  const bins = [
    18, 24, 32, 26, 44, 58, 72, 64, 48, 38, 52, 78, 92, 84, 62, 46, 56, 74, 88, 96, 82, 68,
    54, 72, 90, 76, 58, 42, 64, 84, 70, 52, 44, 60, 74, 62, 48, 38, 46, 54, 40, 30, 24, 16,
  ];
  const playedUntil = 21; // ~48% played
  return bins.map((h, i) => {
    const cls = i < playedUntil ? 'is-played' : (i === playedUntil ? 'is-head' : '');
    const delay = ((i % 7) * 0.11).toFixed(2);
    return `<span class="${cls}" style="--h:${h}%;--d:${delay}s"></span>`;
  }).join('');
}

function renderShowcase(kind) {
  const stage = document.getElementById('lp-showcase-stage');
  if (!stage) return;
  showcaseTab = SHOWCASE_ORDER.includes(kind) ? kind : 'chat';
  const en = state.lang === 'en';
  document.querySelectorAll('[data-sc-tab]').forEach(btn => {
    const on = btn.dataset.scTab === showcaseTab;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const speedEl = document.getElementById('lp-showcase-speed');
  const routeEl = document.getElementById('lp-sc-route-label');

  const views = {
    chat: {
      speed: en ? 'Instant · Private' : 'Al instante · Privado',
      route: en ? '@ana (MacBook Pro) ↔ @sofi (Android) · Direct' : '@ana (MacBook Pro) ↔ @sofi (Android) · Directo',
      html: `
        <div class="lp-sc-chat-viewport">
          <div class="lp-sc-chat-scroll">
            <div class="lp-sc-msg is-in lp-sc-stagger-1">
              <span class="lp-sc-av">S</span>
              <div class="lp-sc-bub">
                <strong>@sofi</strong>
                <p>${en ? 'Moving our whole group here 🔥 No cloud leaks & zero phone numbers 😂🙌' : 'Pasemos todo el grupo acá 🔥 Sin filtraciones en la nube ni pedir teléfono 😂🙌'}</p>
                <div class="lp-sc-bub-foot">
                  <span class="lp-sc-rx is-pop">🔥 2</span>
                  <small>23:14 ✓✓</small>
                </div>
              </div>
            </div>

            <div class="lp-sc-msg is-out lp-sc-stagger-2">
              <div class="lp-sc-gif-frameless">
                <img src="https://media1.giphy.com/media/xT0xeJpnrWC4XWblEk/200.gif" alt="GIF en Vía" loading="eager" referrerpolicy="no-referrer">
                <span class="lp-sc-gif-badge">GIF</span>
                <span class="lp-sc-frameless-foot">23:15 ✓✓</span>
              </div>
            </div>

            <div class="lp-sc-msg is-out lp-sc-stagger-3">
              <div class="lp-sc-out-wrap">
                <div class="lp-sc-ctx-bar" aria-label="Reacciones rápidas con clic derecho">
                  <span class="lp-sc-ctx-hint" hidden></span>
                  <span class="lp-sc-ctx-em">❤️</span>
                  <span class="lp-sc-ctx-em is-hot">🔥</span>
                  <span class="lp-sc-ctx-em">😂</span>
                  <span class="lp-sc-ctx-em">👍</span>
                  <span class="lp-sc-ctx-em">🎉</span>
                </div>
                <div class="lp-sc-sticker-frameless">
                  <img src="https://fonts.gstatic.com/s/e/notoemoji/latest/1f680/512.webp" alt="Sticker animado de Vía" width="88" height="88" loading="eager">
                  <span class="lp-sc-frameless-foot"><span>🔥 1</span><span>23:15 ✓✓</span></span>
                </div>
              </div>
            </div>
          </div>
        </div>`,
    },
    video: {
      speed: '4K 60fps · 0% loss',
      route: en ? 'MacBook Pro → Android · QuickLook + Auto-CC' : 'MacBook Pro → Android · QuickLook + CC automático',
      html: `
        <div class="lp-sc-media-grid">
          <div class="lp-sc-story-card lp-sc-stagger-1">
            <div class="lp-sc-story-visual">
              <span class="lp-sc-chip-lime">4K · 60fps</span>
              <span class="lp-sc-play-btn" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><polygon points="8,5 20,12 8,19"/></svg></span>
              <div class="lp-sc-cc-bar">${en ? 'CC: “Direct P2P playback without compression…”' : 'CC: “Reproducción directa P2P sin compresión…”'}</div>
            </div>
            <div class="lp-sc-story-meta">
              <strong>Historia_Backstage_4K.mp4</strong>
              <small>${en ? '148 MB · Original bitrate · Ready for Stories' : '148 MB · Calidad original · Lista para Historias'}</small>
            </div>
          </div>
          <div class="lp-sc-side-info lp-sc-stagger-2">
            <span class="lp-sc-pill-clean">${en ? 'Trackers stripped' : 'Sin rastreadores'}</span>
            <strong>${en ? 'Reels, X & Stories without spy params' : 'Reels, X e Historias sin espías'}</strong>
            <p>${en ? 'Strips ?igsh & ?utm automatically, plays with auto-CC subtitles and floating PiP across desktops.' : 'Elimina ?igsh y ?utm al instante, reproduce con subtítulos CC y PiP flotante sobre cualquier escritorio.'}</p>
          </div>
        </div>`,
    },
    music: {
      speed: 'FLAC 24-bit · Direct',
      route: en ? 'Studio Mac → Android · Lossless Audio Stream' : 'Estudio Mac → Android · Audio Lossless sin recodificar',
      html: `
        <div class="lp-sc-audio-card lp-sc-stagger-1">
          <div class="lp-sc-audio-top">
            <button type="button" class="lp-sc-audio-play" tabindex="-1" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
            </button>
            <div class="lp-sc-audio-meta">
              <div class="lp-sc-audio-title-row">
                <strong>Master_Final_Session_04.flac</strong>
                <span class="lp-sc-chip-lime">24-bit · 96 kHz</span>
              </div>
              <small>${en ? '68.4 MB · Lossless FLAC · Sent bit-for-bit over LAN' : '68.4 MB · FLAC Lossless · Enviado bit a bit por LAN directa'}</small>
            </div>
          </div>
          <div class="lp-sc-hist" aria-hidden="true">${buildAudioHistogramHtml()}</div>
          <div class="lp-sc-audio-foot">
            <span>01:42 / 03:58</span>
            <strong>${en ? '0% re-compression · Original master' : '0% compresión · Master original'}</strong>
          </div>
        </div>`,
    },
    pdf: {
      speed: 'QR 15 min',
      route: en ? 'Encrypted Document · Auto-Expiring Temporary QR' : 'Documento privado · Enlace y QR temporal (15 min)',
      html: `
        <div class="lp-sc-pdf-card lp-sc-stagger-1">
          <div class="lp-sc-pdf-left">
            <div class="lp-sc-pdf-badge">PDF</div>
            <div class="lp-sc-pdf-info">
              <strong>Contrato_Confidencial_2026.pdf</strong>
              <small>${en ? '4.2 MB · Signed & encrypted locally · 0 cloud copies' : '4.2 MB · Cifrado local · 0 copias en servidores'}</small>
            </div>
          </div>
          <div class="lp-sc-pdf-qr-row lp-sc-stagger-2">
            <div class="lp-sc-mini-qr" aria-label="Código QR temporal">${buildRealisticQrSvg()}</div>
            <div class="lp-sc-pdf-qr-meta">
              <span class="lp-sc-chip-lime">${en ? 'Active · 15 min' : 'Activo · 15 min'}</span>
              <code>via-p2p.pages.dev/s/9k4x…</code>
              <small>${en ? 'Scan from any phone without installing an app or creating an account' : 'Escaneable desde cualquier celular sin instalar nada ni crear cuenta'}</small>
            </div>
          </div>
        </div>`,
    },
    render: {
      speed: 'LAN 94.2 MB/s',
      route: en ? 'MacBook Pro M3 → PC Windows 11 · Gigabit Direct' : 'MacBook Pro M3 → PC Windows 11 · Gigabit Directo',
      html: `
        <div class="lp-sc-render-card lp-sc-stagger-1">
          <div class="lp-sc-render-head">
            <div class="lp-sc-render-ext">MOV</div>
            <div class="lp-sc-render-meta">
              <strong>Escena_Final_4K_ProRes.mov</strong>
              <small>${en ? '3.8 GB · Direct LAN Gigabit · No WeTransfer, no limits' : '3.8 GB · Red local Gigabit · Sin WeTransfer ni topes'}</small>
            </div>
            <span class="lp-sc-chip-lime">94.2 MB/s</span>
          </div>
          <div class="lp-sc-prog-track"><div class="lp-sc-prog-fill"></div></div>
          <div class="lp-sc-render-stats">
            <span>${en ? 'Transferred: 3.1 / 3.8 GB' : 'Transferido: 3.1 / 3.8 GB'}</span>
            <strong>${en ? 'ETA: 7s · Direct Wi-Fi' : 'Restan: 7s · Wi-Fi directa'}</strong>
          </div>
        </div>`,
    },
  };

  const cur = views[showcaseTab];
  if (speedEl) speedEl.textContent = cur.speed;
  if (routeEl) routeEl.textContent = cur.route;
  stage.innerHTML = cur.html;
}

function startShowcaseLoop() {
  clearInterval(showcaseTimer);
  showcaseTimer = setInterval(() => {
    if (state.motionPaused || document.hidden) return;
    const idx = (SHOWCASE_ORDER.indexOf(showcaseTab) + 1) % SHOWCASE_ORDER.length;
    renderShowcase(SHOWCASE_ORDER[idx]);
  }, 4500);
}

document.addEventListener('click', ev => {
  const scBtn = ev.target.closest('[data-sc-tab]');
  if (scBtn) {
    renderShowcase(scBtn.dataset.scTab);
    startShowcaseLoop();
  }
});

(function init() {
  try {
    const saved = localStorage.getItem('via_lp_theme');
    if (saved) document.documentElement.setAttribute('data-theme', saved);
    const lastNick = cleanNick(localStorage.getItem('via_last_nick') || '');
    const nickIn = document.getElementById('lp-ob-nick');
    const av = document.getElementById('lp-ob-avatar');
    if (lastNick && nickIn) {
      nickIn.value = lastNick;
      if (av) av.textContent = lastNick.charAt(0).toUpperCase();
    }
  } catch {}
  applyLanguage();
  renderShowcase('chat');
  startShowcaseLoop();
  setupPointerPhysics();
  setupScrollFallbacks();
  // Install tabs: macOS and Linux run install.sh (it checks SHA256SUMS); Windows and Android download from the
  // latest GitHub release. No package-manager entries: none is published.
  const RELEASES_URL = 'https://github.com/tanoy2k/via-p2p/releases/latest';
  const SCRIPT_CMD = 'curl -fsSL https://via-p2p.pages.dev/install.sh | sh';
  const SCRIPT_ALT = 'Revisá el <a href="https://github.com/tanoy2k/via-p2p/blob/main/scripts/install.sh" target="_blank" rel="noopener">script</a> antes de ejecutarlo. Verifica cada descarga contra <code>SHA256SUMS</code> (<a href="https://github.com/tanoy2k/via-p2p/blob/main/SECURITY.md#verifying-a-release" target="_blank" rel="noopener">cómo verificar</a>).';
  const CLI_COMMANDS = {
    mac: { cmd: SCRIPT_CMD, alt: SCRIPT_ALT },
    linux: { cmd: SCRIPT_CMD, alt: SCRIPT_ALT },
    win: {
      cmd: '',
      alt: `Descargá el instalador (<code>.exe</code>) o la versión portable (<code>.zip</code>) desde la <a href="${RELEASES_URL}" target="_blank" rel="noopener">última versión en GitHub</a>. Cada archivo trae su <code>.sha256</code>.`,
    },
    android: {
      cmd: '',
      alt: `Descargá el <code>.apk</code> desde la <a href="${RELEASES_URL}" target="_blank" rel="noopener">última versión en GitHub</a> y abrilo en el teléfono.`,
    },
  };
  document.querySelectorAll('[data-cli-os]').forEach(btn => {
    btn.addEventListener('click', () => {
      const os = btn.dataset.cliOs;
      const spec = CLI_COMMANDS[os];
      if (!spec) return;
      document.querySelectorAll('[data-cli-os]').forEach(b => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      const codeEl = document.getElementById('lp-cli-code');
      const altEl = document.getElementById('lp-cli-alt');
      const rowEl = document.getElementById('lp-cli-row');
      if (codeEl) codeEl.textContent = spec.cmd;
      if (rowEl) rowEl.hidden = !spec.cmd;
      if (altEl) altEl.innerHTML = spec.alt;
    });
  });
  document.getElementById('lp-cli-copy')?.addEventListener('click', (e) => {
    const cmd = document.getElementById('lp-cli-code')?.textContent || '';
    if (!cmd) return;
    navigator.clipboard?.writeText?.(cmd).catch(() => {});
    const b = e.currentTarget;
    const copySvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
    const checkSvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
    b.classList.add('is-copied');
    b.innerHTML = checkSvg;
    b.setAttribute('aria-label', 'Copiado');
    setTimeout(() => {
      b.classList.remove('is-copied');
      b.innerHTML = copySvg;
      b.setAttribute('aria-label', 'Copiar comando');
    }, 1800);
  });

  // Hydrate Android APK direct download URL from Cloudflare Pages OTA manifest
  fetch('/downloads/update.json').then(r => (r.ok ? r.json() : null)).then(m => {
    if (m?.downloadUrl) {
      const a = document.getElementById('lp-dl-android');
      if (a) a.href = m.downloadUrl;
    }
  }).catch(() => {});
})();
