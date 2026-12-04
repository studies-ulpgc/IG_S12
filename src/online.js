/* global Peer */

export const onlineState = {
  active: false,
  isHost: false,
  playerNum: 1, // 1 = Host, 2 = Guest
  roomCode: null,
  connected: false,
  remoteTurbo: false,
  remoteMoving: false,
};

let peer = null;
let conn = null;
let callbacks = {};

export function initOnlineCallbacks(cbs) {
  callbacks = cbs;
}

function generateRoomCode() {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `billar-ar-${num}`;
}

export function getRoomFromURL() {
  const params = new URLSearchParams(window.location.search);
  return params.get("room");
}

function setRoomInURL(code) {
  const url = new URL(window.location.href);
  if (code) {
    url.searchParams.set("room", code);
  } else {
    url.searchParams.delete("room");
  }
  window.history.replaceState({}, "", url.toString());
}

export function hostOnlineRoom() {
  disconnectOnline();
  const code = generateRoomCode();
  onlineState.active = true;
  onlineState.isHost = true;
  onlineState.playerNum = 1;
  onlineState.roomCode = code;
  onlineState.connected = false;
  onlineState.remoteTurbo = false;
  onlineState.remoteMoving = false;

  setRoomInURL(code);

  const shareUrl = window.location.href;
  callbacks.onWaitingForGuest?.(shareUrl, code);

  peer = new Peer(code);

  peer.on("connection", (incomingConn) => {
    if (conn) {
      incomingConn.close();
      return;
    }
    conn = incomingConn;
    setupConnectionEvents();
  });

  peer.on("error", (err) => {
    callbacks.onError?.(`Error de conexión: ${err.type || err.message}`);
  });
}

export function joinOnlineRoom(code) {
  disconnectOnline();
  onlineState.active = true;
  onlineState.isHost = false;
  onlineState.playerNum = 2;
  onlineState.roomCode = code;
  onlineState.connected = false;
  onlineState.remoteTurbo = false;
  onlineState.remoteMoving = false;
  callbacks.onConnectingToHost?.(code);

  peer = new Peer();

  peer.on("open", () => {
    conn = peer.connect(code, { reliable: true });
    setupConnectionEvents();
  });

  peer.on("error", (err) => {
    callbacks.onError?.(`No se pudo entrar a la sala (${err.type || "desconectada"})`);
  });
}

function setupConnectionEvents() {
  if (!conn) return;

  conn.on("open", () => {
    onlineState.connected = true;
    callbacks.onConnected?.(onlineState.isHost);
  });

  conn.on("data", (msg) => {
    if (!msg || !msg.type) return;
    if (msg.type === "turbo") {
      onlineState.remoteTurbo = !!msg.active;
      return;
    }
    if (msg.type === "moving") {
      onlineState.remoteMoving = !!msg.active;
      return;
    }
    callbacks.onMessage?.(msg);
  });

  conn.on("close", () => {
    onlineState.connected = false;
    onlineState.remoteTurbo = false;
    onlineState.remoteMoving = false;
    callbacks.onDisconnected?.();
  });
}

export function sendOnlineMessage(data) {
  if (onlineState.active && onlineState.connected && conn && conn.open) {
    conn.send(data);
  }
}

export function disconnectOnline() {
  if (conn) {
    try { conn.close(); } catch (_) {}
    conn = null;
  }
  if (peer) {
    try { peer.destroy(); } catch (_) {}
    peer = null;
  }
  onlineState.active = false;
  onlineState.isHost = false;
  onlineState.playerNum = 1;
  onlineState.roomCode = null;
  onlineState.connected = false;
  onlineState.remoteTurbo = false;
  onlineState.remoteMoving = false;
  setRoomInURL(null);
}