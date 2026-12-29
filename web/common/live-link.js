// Connects the builder and the game which it opened in another tab, for the live mode. Each session has its own key

/** Locks need a secure page: HTTPS, or localhost */
export const isLiveLinkSupported = () => typeof BroadcastChannel === "function" && Boolean(navigator.locks);

/** The name of the tab of the game: "Play" and "Debug" use the same one */
export const GAME_TAB = "aftertaste-game";

/** The name which the tab of the builder has during a session */
export const getBuilderTab = (key) => `aftertaste-builder-${key}`;

/**
 * Goes to a tab which is already open, without loading it again. To be called after a click, or the browser refuses it.
 * Chrome ignores `opener.focus()`, so the tab is found by its name
 */
export const showTab = (name) => window.open("", name);

const getLockName = (role, key) => `aftertaste-live-${role}-${key}`;

/**
 * The builder must open its side before the tab of the game.
 * Each side holds a lock as long as it is connected. The browser releases it also if the tab is closed or crashes, and the
 * other side, which is waiting for it, knows it at once.
 * @param {Object} options
 * @param {number|string} options.key - Of the session
 * @param {"builder"|"game"} options.role - Which side this is
 * @param {(message: Object) => void} options.onMessage
 * @param {() => void} options.onClosed - Called once, if the other side ends the session or disappears
 * @returns {Promise<{ send: (message: Object) => void, close: () => void }>}
 */
export async function openLiveLink({ key, role, onMessage, onClosed }) {
  const waiting = new AbortController();
  let isOpen = true;
  let isWaiting = false;
  let release;

  await new Promise((resolve, reject) => {
    const hold = () => {
      resolve();
      return new Promise((resolveHold) => (release = resolveHold));
    };
    navigator.locks.request(getLockName(role, key), hold).catch(reject);
  });

  const channel = new BroadcastChannel(`aftertaste-live-${key}`);

  function finish() {
    isOpen = false;
    channel.close();
    waiting.abort();
    release();
  }

  function handleClosed() {
    if (!isOpen) return;
    finish();
    onClosed();
  }

  function waitForOther() {
    if (isWaiting) return;
    isWaiting = true;
    const other = role === "game" ? "builder" : "game";
    navigator.locks.request(getLockName(other, key), { signal: waiting.signal }, handleClosed).catch((error) => {
      if (error.name !== "AbortError") throw error;
    });
  }

  channel.onmessage = ({ data }) => {
    if (!isOpen) return;
    if (data.type === "end") return handleClosed();
    // now the game exists, and has its lock
    waitForOther();
    onMessage(data);
  };
  if (role === "game") waitForOther();

  return {
    send(message) {
      if (isOpen) channel.postMessage(message);
    },
    close() {
      if (!isOpen) return;
      channel.postMessage({ type: "end" });
      finish();
    },
  };
}
