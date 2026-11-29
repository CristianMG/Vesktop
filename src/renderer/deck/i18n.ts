/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2026 Vendicated and Vesktop contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const en = {
    home: "Home",
    directMessages: "Direct messages",
    noDMs: "No conversations yet",
    channels: "Channels",
    noChannels: "No channels you can see here",
    select: "Select",
    back: "Back",
    open: "Open",
    write: "Write",
    keyboard: "Keyboard",
    edited: "edited",
    reply: "Reply",
    react: "React",
    actions: "Actions",
    menu: "Menu",
    mute: "Mute",
    unmute: "Unmute",
    deafen: "Deafen",
    undeafen: "Undeafen",
    disconnect: "Disconnect",
    join: "Join",
    joinVoice: "Join voice",
    scroll: "Scroll",
    servers: "Servers",
    page: "Page",
    send: "Send",
    cancel: "Cancel",
    messagePlaceholder: "Message {0}",
    replyingTo: "Replying to {0}",
    typing: "{0} is typing…",
    typingMany: "Several people are typing…",
    loadingMessages: "Loading messages…",
    beginning: "This is the beginning of #{0}",
    loadOlder: "Load older messages",
    jumpToPresent: "Jump to present",
    viewImage: "View image",
    connectedTo: "Connected to",
    voiceConnected: "Voice connected",
    inVoice: "{0} in voice",
    classicUi: "Classic Discord UI",
    classicUiHint: "Use the regular Discord interface. Press View + Menu (or F9) to come back.",
    discordSettings: "Discord settings",
    deckSettings: "Gamepad UI settings",
    exitHint: "Gamepad UI",
    scale: "Interface size",
    haptics: "Vibration",
    glyphs: "Button icons",
    glyphsAuto: "Match controller",
    toasts: "Mention and DM pop-ups",
    autoKeyboard: "Open the Steam keyboard when writing",
    focusLayout: "Hide channels while reading",
    on: "On",
    off: "Off",
    mode: "Start in gamepad UI",
    modeAuto: "Only in Game Mode",
    modeAlways: "Always",
    modeNever: "Never",
    close: "Close",
    dialogOpen: "Discord opened a dialog. Use the controller or the touch screen.",
    newMessage: "New message",
    mentionedYou: "mentioned you",
    sendFailed: "Could not send the message",
    noController: "No controller detected",
    controllerHelp:
        "In Game Mode, set the controller layout of Vesktop to a Gamepad template so the controller reaches the app.",
    voice: "Voice",
    participants: "Participants",
    nobodyHere: "Nobody here yet",
    textChannel: "Text channel",
    unsupportedChannel: "This kind of channel is only available in the classic UI",
    openInClassic: "Open in classic UI",
    quickReactions: "Quick reactions",
    status: "Status",
    folder: "Folder",
    friendsOnline: "{0} online",
    controllerSettings: "Controller settings",
    controllerStep2: "Current layout ▸ Templates",
    controllerStep3: "Choose “Gamepad” (or “Gamepad with joystick trackpad”) and apply",
    crashed: "The gamepad UI ran into a problem and switched to the classic UI"
};

type Strings = typeof en;

const es: Strings = {
    home: "Inicio",
    directMessages: "Mensajes directos",
    noDMs: "Aún no hay conversaciones",
    channels: "Canales",
    noChannels: "No hay canales visibles aquí",
    select: "Seleccionar",
    back: "Atrás",
    open: "Abrir",
    write: "Escribir",
    keyboard: "Teclado",
    edited: "editado",
    reply: "Responder",
    react: "Reaccionar",
    actions: "Acciones",
    menu: "Menú",
    mute: "Silenciar",
    unmute: "Activar micro",
    deafen: "Ensordecer",
    undeafen: "Activar audio",
    disconnect: "Desconectar",
    join: "Unirse",
    joinVoice: "Unirse a voz",
    scroll: "Desplazar",
    servers: "Servidores",
    page: "Página",
    send: "Enviar",
    cancel: "Cancelar",
    messagePlaceholder: "Mensaje en {0}",
    replyingTo: "Respondiendo a {0}",
    typing: "{0} está escribiendo…",
    typingMany: "Varias personas están escribiendo…",
    loadingMessages: "Cargando mensajes…",
    beginning: "Este es el principio de #{0}",
    loadOlder: "Cargar mensajes anteriores",
    jumpToPresent: "Ir al presente",
    viewImage: "Ver imagen",
    connectedTo: "Conectado a",
    voiceConnected: "Voz conectada",
    inVoice: "{0} en voz",
    classicUi: "Interfaz clásica de Discord",
    classicUiHint: "Usa la interfaz normal de Discord. Pulsa Vista + Menú (o F9) para volver.",
    discordSettings: "Ajustes de Discord",
    deckSettings: "Ajustes de la interfaz de mando",
    exitHint: "Interfaz de mando",
    scale: "Tamaño de la interfaz",
    haptics: "Vibración",
    glyphs: "Iconos de botones",
    glyphsAuto: "Según el mando",
    toasts: "Avisos de menciones y MD",
    autoKeyboard: "Abrir el teclado de Steam al escribir",
    focusLayout: "Ocultar canales al leer",
    on: "Sí",
    off: "No",
    mode: "Iniciar en interfaz de mando",
    modeAuto: "Solo en Modo Juego",
    modeAlways: "Siempre",
    modeNever: "Nunca",
    close: "Cerrar",
    dialogOpen: "Discord ha abierto un diálogo. Usa el mando o la pantalla táctil.",
    newMessage: "Mensaje nuevo",
    mentionedYou: "te ha mencionado",
    sendFailed: "No se pudo enviar el mensaje",
    noController: "No se detecta ningún mando",
    controllerHelp:
        "En Modo Juego, pon como configuración del mando de Vesktop una plantilla de Mando (Gamepad) para que el mando llegue a la app.",
    voice: "Voz",
    participants: "Participantes",
    nobodyHere: "Aún no hay nadie",
    textChannel: "Canal de texto",
    unsupportedChannel: "Este tipo de canal solo está disponible en la interfaz clásica",
    openInClassic: "Abrir en la interfaz clásica",
    quickReactions: "Reacciones rápidas",
    status: "Estado",
    folder: "Carpeta",
    friendsOnline: "{0} en línea",
    controllerSettings: "Configuración del mando",
    controllerStep2: "Configuración actual ▸ Plantillas",
    controllerStep3: "Elige «Mando» (Gamepad) y aplica",
    crashed: "La interfaz de mando tuvo un problema y se ha cambiado a la interfaz clásica"
};

const tables: Record<string, Strings> = { en, es };

let localeSource: () => string = () => navigator.language;

/** The UI follows the language of the chat service when it has one */
export function setLocaleSource(source: () => string) {
    localeSource = source;
}

function currentLocale() {
    try {
        return (localeSource() || navigator.language).split("-")[0];
    } catch {
        return navigator.language.split("-")[0];
    }
}

export type StringKey = keyof Strings;

export function t(key: StringKey, ...args: (string | number)[]) {
    const table = tables[currentLocale()] ?? en;
    let s = table[key] ?? en[key];
    args.forEach((a, i) => (s = s.replace(`{${i}}`, String(a))));
    return s;
}
