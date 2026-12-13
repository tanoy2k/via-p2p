# Vía

**Mensajería privada y directa para vos, tus equipos y tus agentes de IA.**

[![Release](https://img.shields.io/github/v/release/tanoy2k/via-p2p?include_prereleases&label=release&style=flat-square&labelColor=0D1013)](https://github.com/tanoy2k/via-p2p/releases)
[![Estado: beta](https://img.shields.io/badge/estado-beta-F59E0B?style=flat-square&labelColor=0D1013)](#estado)
[![CI](https://github.com/tanoy2k/via-p2p/actions/workflows/ci.yml/badge.svg)](https://github.com/tanoy2k/via-p2p/actions/workflows/ci.yml)
[![Plataformas](https://img.shields.io/badge/plataformas-macOS%20%C2%B7%20Windows%20%C2%B7%20Linux%20%C2%B7%20Android%20%C2%B7%20Web-38BDF8?style=flat-square&labelColor=0D1013)](#instalar)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-94A3B8?style=flat-square&labelColor=0D1013)](LICENSE)

*[Read in English](README.md)*

> **Beta pública: Vía 0.15.** Vía todavía no tiene una versión estable. Puede tener errores, y entre versiones 0.x
> puede haber cambios que rompan la compatibilidad, hasta la 1.0.0. Mirá [Estado](#estado).

Vía es un mensajero cifrado de extremo a extremo y de igual a igual (P2P). Chateás, llamás y pasás archivos entre
macOS, Windows, Linux, Android y la web: directo por tu red local cuando se puede, y a través de un relay chico cuando
no. Te registrás con un `@apodo`, no con tu número de teléfono. Y los agentes de IA pueden sumarse a tus conversaciones
por MCP o por una CLI, con permisos acotados y decisiones que aprobás desde cualquiera de tus equipos.

- **App web:** <https://via-p2p.pages.dev>
- **Descargas:** <https://github.com/tanoy2k/via-p2p/releases>
- **Documentación (en inglés):** [docs/](docs/README.md)
- **Modelo de seguridad y cómo reportar fallas:** [SECURITY.md](SECURITY.md)

## Contenido

1. [Estado](#estado)
2. [Qué hace](#qué-hace)
3. [Instalar](#instalar)
4. [Compilar desde el código](#compilar-desde-el-código)
5. [Pruebas](#pruebas)
6. [Arquitectura](#arquitectura)
7. [Modelo de seguridad](#modelo-de-seguridad)
8. [Documentación](#documentación)
9. [Cómo colaborar](#cómo-colaborar)
10. [Licencia](#licencia)

## Estado

Vía es **software en beta**, también en la versión 0.15: los protocolos, los formatos de guardado y las APIs todavía
pueden cambiar. No lo uses donde una falla de seguridad pueda lastimar a alguien.

- **Sin auditoría.** Nadie de afuera revisó todavía el código ni la criptografía.
- **Los instaladores de escritorio no están firmados.** macOS y Windows te van a avisar que el desarrollador no está
  identificado.
- **Las versiones se numeran 0.x hasta la primera estable, la 1.0.0.** Mientras la versión empiece con 0, una versión
  menor (0.15 → 0.16) puede romper la compatibilidad. Los cambios están en el [registro de cambios](CHANGELOG.md).
- **Las versiones de prueba 1.x no ven a la 0.15 en la red local.** Si usaste alguna, actualizá todos tus
  equipos juntos y reinstalá una vez la app de Android (mirá [Android](#android)).
- **La interfaz está casi toda en castellano.** La documentación está en inglés.

## Qué hace

**Mensajes**

- Chats 1 a 1 con respuestas, reacciones, mensajes fijados, notas de voz, videos cortos y vistas previas de enlaces
  (puede sacar antes los parámetros de rastreo).
- **Grupos** que son de sus miembros, no de un servidor ni de un equipo: membresía firmada, roles (dueño, admin, quien
  escribe, quien lee), hasta 25 personas, en escritorio y Android. [Cómo funcionan](docs/groups.md).
- **Canales** alojados en uno de tus equipos, con modo difusión, salas y una galería de contenido compartido.
- **Todos los equipos de tu cuenta muestran los mismos chats**, contactos, grupos y canales (hasta cinco equipos),
  sincronizados de equipo a equipo; la web refleja los chats y los contactos. Igual podés mandarle un archivo a un
  equipo en particular. [Cómo se sincroniza](docs/sync.md).
- Los mensajes para un equipo apagado esperan, sellados, en su buzón del relay hasta 7 días. [Buzón](docs/mailbox.md).

**Archivos y llamadas**

- Los archivos y carpetas van **directo por la red local** (hasta 5 GB por archivo) y se verifican con SHA-256 al
  llegar; por el relay, hoy, hasta 5 MiB por archivo.
- Enlaces temporales de solo lectura, revocables y con QR, para gente que no usa Vía.
- Llamadas de voz y video por WebRTC, compartir pantalla o ventana en macOS
  y Windows, y pantalla nativa de llamada entrante en Android.
- Compartir desde Android: desde cualquier app, directo a un chat de Vía.

**Identidad**

- Sin teléfono ni mail: tu cuenta es un par de claves y un `@apodo` en un directorio firmado.
- Segundo factor opcional (app autenticadora, Touch ID, Windows Hello) y recuperación de la cuenta con `@apodo` + frase
  de recuperación + código del autenticador. [Identidad](docs/identity.md).

**Agentes de IA e integraciones**

- Un **servidor MCP** y una **CLI** le dan a los agentes (Claude, Cursor, Codex, Gemini o cualquier cliente MCP) un
  token acotado. Los agentes publican avances y archivos, te mandan tarjetas de decisión
  que contestás desde cualquier equipo y pasan secretos de vida corta entre tus máquinas. Los agentes no pueden
  ejecutar comandos en tus máquinas. [MCP y CLI](docs/mcp.md).
- En el núcleo, todavía sin pantalla: una [API de bots](docs/bot-api.md) local,
  [puentes opcionales a Telegram y Slack](docs/channel-bridges.md) y un
  [archivo cifrado de canales en Telegram](infra/relay/TELEGRAM.md). Un [formato de temas](docs/theme-protocol.md) que
  cualquiera (o cualquier agente) puede escribir, con un validador; las apps todavía no cargan temas.

## Instalar

Todos los binarios salen de [GitHub Releases](https://github.com/tanoy2k/via-p2p/releases). Cada archivo de una
versión tiene al lado su `.sha256`, y `SHA256SUMS` los lista todos: verificá el archivo antes de abrirlo. El script
`install.sh` controla cada descarga contra `SHA256SUMS` y se detiene si algo no coincide. Los instaladores de macOS y
Windows todavía no están firmados.

### macOS (Apple Silicon)

```bash
# El script baja el .dmg, lo verifica y copia Via.app a /Applications
curl -fsSL https://via-p2p.pages.dev/install.sh | sh
```

Las versiones se compilan solo para Apple Silicon. Como la app no está firmada, la primera vez abrila con clic derecho
→ **Abrir**.

### Linux (x64)

```bash
# Script: el .deb con apt en Debian/Ubuntu; si no, el .tar.gz en ~/.local
curl -fsSL https://via-p2p.pages.dev/install.sh | sh

# O el .deb directo (Debian/Ubuntu); cambiá 0.15.2 por la última versión
curl -fsSLO https://github.com/tanoy2k/via-p2p/releases/latest/download/Via-0.15.2-linux-amd64.deb
sudo apt install ./Via-0.15.2-linux-amd64.deb
```

Vía guarda sus claves en el llavero del sistema (Secret Service, con `secret-tool`). Si no hay un llavero andando, no
arranca: prefiere eso a guardar las claves sin proteger.

### Windows 10 / 11 (x64)

Bajá `Via-<versión>-win-x64.exe` (instalador) o `Via-<versión>-win-x64.zip` (portable) de la
[última versión](https://github.com/tanoy2k/via-p2p/releases/latest) y verificalo contra su `.sha256`.
SmartScreen te va a avisar porque el instalador no está firmado. En [Vía en Windows](docs/windows.md) (en inglés)
tenés el firewall y una primera transferencia paso a paso.

### Android

Bajá `Via-<versión>-android.apk` de la [última versión](https://github.com/tanoy2k/via-p2p/releases/latest),
verificalo con su `.sha256` e instalalo (tenés que permitir instalaciones desde el navegador o el administrador de
archivos). Los APK publicados están firmados con la clave de versiones del proyecto. Los APK de las versiones
de prueba 1.x se firmaron con una clave de depuración, así que Android no instala la 0.15 encima: desinstalá
primero la de prueba. Eso borra lo que
guarda el teléfono (chats, contactos y su clave de equipo), así que después volvé a vincularlo con tus otros equipos.

### Web

Entrá a <https://via-p2p.pages.dev>. La web hace menos que las apps de escritorio y Android (chats de texto, contactos
y el espejo de la cuenta; no pasa archivos entre equipos, ni tiene grupos ni segundo factor) y tiene menos
protecciones: mirá [Platforms](docs/platforms.md) (en inglés) y el [modelo de seguridad](#modelo-de-seguridad).

## Compilar desde el código

Necesitás **Node.js 24** (el que usa CI; el núcleo y las pruebas necesitan ML-KEM-768 en `node:crypto`) y npm. Para
Android, JDK 17 y el SDK de Android.

```bash
git clone https://github.com/tanoy2k/via-p2p.git
cd via-p2p
npm ci
npm start                 # app de escritorio (Electron)
```

Otras formas de arrancar:

```bash
npm run dev               # núcleo sin ventana + la pantalla en tu navegador (claves de desarrollo, SIN protección del sistema)
npm run web               # plataforma web local en 127.0.0.1 (misma advertencia)
npm run cli -- --help     # la CLI; ver docs/mcp.md
npm run mcp               # el servidor MCP (necesita --data-dir y un token; ver docs/mcp.md)
```

Paquetes:

```bash
npm run dist:mac                                   # .dmg y .zip
npx electron-builder --win nsis zip --x64          # .exe (NSIS) y .zip, igual que el workflow de versiones
npm run dist:linux                                 # .deb y .tar.gz
cd android && ./gradlew assembleProdDebug          # APK de Android (firmado para depuración)
```

Los paquetes de escritorio incluyen `cloudflared`, de Cloudflare, desde `vendor/cloudflared/` (los binarios no están
en Git; mirá [PROVENANCE.md](vendor/cloudflared/PROVENANCE.md)). La firma y la notarización están en
[Releasing](docs/maintainers/releasing.md).

## Pruebas

```bash
npm test                  # pruebas de Node: lógica, cripto, vectores compartidos, fallas inyectadas, chequeos de seguridad
npm run test:java         # el núcleo Java de Android contra el de Node y los vectores compartidos (JDK 17)
npm run eval:canary       # evals de punta a punta contra el relay de la red de pruebas (no bloquean un PR)
```

`npm test` y `npm run test:java` corren sin red y son obligatorias en cada pull request. Las evals levantan tres
núcleos en la red de pruebas, que está separada, y revisan el directorio, los contactos, los mensajes, la pantalla real
en Chrome sin ventana, los grupos, el segundo factor y el espejo de la cuenta; mirá
[Test network](docs/test-network.md).

## Arquitectura

```mermaid
flowchart LR
    subgraph Devices["Tus equipos"]
      D["Escritorio · núcleo Node en Electron"]
      A["Android · núcleo Java"]
      W["Web · núcleo en el navegador"]
    end
    S["Pantalla (renderer/v2), la misma en todas las plataformas"]
    R["Relay · Cloudflare Worker\nsobres sellados · directorio de @apodos · buzón · estado de grupos"]

    S --- D
    S --- A
    S --- W
    D <-->|"LAN, TLS"| A
    D <-->|"sellado"| R
    A <-->|"sellado"| R
    W <-->|"sellado"| R
```

- **Los núcleos** tienen las claves, el estado y la red: Node (`core/`) en escritorio, en la CLI y en el servidor MCP;
  Java en Android (`android/`); y un núcleo en el navegador para la web. Lo que tiene que coincidir byte a byte entre
  lenguajes se prueba con vectores compartidos.
- **Una sola pantalla** (`renderer/v2`) corre en todos lados y le habla a su núcleo.
- **Rutas:** primero la red local (HTTPS con certificados fijados), después sesiones selladas por el relay, y el buzón
  para los equipos apagados. Las llamadas van por WebRTC.
- **El relay** (`infra/relay`) es un Cloudflare Worker con Durable Objects. Verifica firmas, reenvía sobres sellados y
  aloja el directorio, el buzón, el estado de los grupos y la señalización de llamadas.

Más detalle en [Architecture](docs/architecture.md), [Connectivity](docs/connectivity.md) y
[Cryptography](docs/cryptography.md).

## Modelo de seguridad

Esto es un resumen. La referencia es [SECURITY.md](SECURITY.md); leelo antes de reportar una vulnerabilidad.

**Qué busca proteger Vía**

- El contenido de mensajes y archivos entre tus equipos y los de tus contactos: TLS con certificados fijados y pedidos
  firmados en la red local, sesiones selladas por el relay (ECDH P-256 firmado con Ed25519, AES-256-GCM, más
  ML-KEM-768 cuando los dos equipos lo soportan) y sobres sellados (X25519 + ML-KEM-768) en el buzón.
- Tu identidad sin número de teléfono: claves Ed25519, un mapa de equipos firmado por la clave de tu cuenta y un
  directorio de `@apodos` que solo acepta cambios de la misma cuenta.
- Lo que hacen los agentes: tokens acotados que el núcleo revisa en cada pedido, tu aprobación para lo que un agente
  pide hacer (con un segundo factor reciente para las operaciones sensibles), y ninguna forma de que un agente ejecute
  comandos.
- Las claves guardadas: Llavero en macOS, DPAPI en Windows, Secret Service en Linux (sin alternativa en texto plano),
  y una clave del Keystore de Android. En la web, las claves viven en el navegador, sin llavero del sistema ni
  biometría.

**Límites conocidos hoy**

- **Sin auditoría** externa.
- **El primer contacto se confía al primer uso.** Vía confía en las claves que devuelve el directorio cuando agregás a
  alguien, no te avisa si después un `@apodo` pasa a otra cuenta y no ofrece comparar un número de seguridad, así que
  alguien que controle el directorio podría hacerse pasar por una persona que agregás.
- **La protección post-cuántica es parcial.** Las sesiones por el relay y el buzón usan ML-KEM-768, pero en la red
  local depende del TLS de la plataforma, las sesiones con versiones viejas quedan clásicas, alguien que controle el
  relay puede dejar clásica una primera sesión, y las firmas de identidad no son post-cuánticas.
- **Metadatos:** el relay ve direcciones IP, direcciones de equipo (hashes de claves públicas), quién habla con quién,
  tamaños y horarios, y los saludos de sesión llevan en claro el nombre del equipo, tu nombre y tu `@apodo`. También
  los llevan los anuncios en la red local y el descubrimiento de equipos cercanos (que pasa por el relay). Ese
  descubrimiento agrupa los equipos por dirección IP pública, así que detrás de un CGNAT o de una VPN compartida puede
  mostrarle tu equipo y tu dirección local a desconocidos, y sus entradas no están firmadas.
- **La señalización de llamadas no se autentica** con las claves de los equipos: cualquiera con el token público del
  relay y tu `@apodo` puede hacer sonar tus equipos con cualquier nombre y leer la preparación de la llamada. Las
  llamadas usan solo STUN, sin relay TURN.
- **Recuperación:** el relay guarda tanto el secreto del autenticador como tu clave de cuenta envuelta con la frase,
  así que frente al relay a tu clave la protege solo la frase. Usá una larga. Una cuenta creada en la web no tiene
  copia de recuperación y vive solo en ese navegador.
- **Datos web viejos:** el texto, los contactos, las listas de canales y las bóvedas de frase semilla que versiones
  viejas de la web guardaron en el relay ya no se entregan, y el relay los borra (ver [SECURITY.md](SECURITY.md)).
- **El registro de aprobaciones (HITL)** es un registro local de la app de escritorio: cada decisión va firmada con la
  clave del equipo y `verifyChain` revisa las firmas, pero quien controle el equipo lo puede reescribir. No le prueba
  nada a nadie más.
- **Enlaces para compartir:** sirven a quien los tenga hasta que vencen. Los enlaces por Internet pasan por un túnel
  rápido de Cloudflare, donde Cloudflare termina el TLS.
- **El token de acceso al relay que traen los clientes es público:** limita el uso, pero no es un secreto.
- **Distribución:** los instaladores de macOS y Windows no están firmados. `install.sh` controla las descargas contra
  el `SHA256SUMS` de la versión, que prueba que el archivo está entero, no de dónde viene.
- No hay contramedidas específicas contra ataques de tiempo (timing), ni protección frente a un equipo comprometido.

## Documentación

La documentación está en inglés.

| | |
| --- | --- |
| [Getting started](docs/getting-started.md) | Cuentas, contactos, equipos, archivos, grupos, llamadas |
| [Architecture](docs/architecture.md) · [Connectivity](docs/connectivity.md) · [Cryptography](docs/cryptography.md) | Cómo funciona |
| [Identity](docs/identity.md) · [Sync](docs/sync.md) · [Groups](docs/groups.md) · [Mailbox](docs/mailbox.md) · [Protocol](docs/protocol.md) | Especificaciones |
| [MCP and CLI](docs/mcp.md) · [Agent host](docs/agent-host.md) · [Bot API](docs/bot-api.md) · [Channel bridges](docs/channel-bridges.md) · [Themes](docs/theme-protocol.md) | Agentes e integraciones |
| [Test network](docs/test-network.md) · [Releasing](docs/maintainers/releasing.md) | Para quienes colaboran y mantienen |

## Cómo colaborar

Son bienvenidos los reportes de errores, los arreglos, las traducciones y las revisiones. Antes, leé
[CONTRIBUTING.md](CONTRIBUTING.md). Las fallas de seguridad reportalas en privado como explica
[SECURITY.md](SECURITY.md), no en issues públicos.

## Licencia

[MIT](LICENSE) © Fabio Italiano.
