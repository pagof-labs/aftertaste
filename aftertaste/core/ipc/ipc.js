const { LogLevel } = require("../../brew/engine/utils/log");
const { uid } = require("../../brew/engine/utils/uid");
const { Message } = require("./message");

exports.IPC = class {
  other;
  listeners = {};
  // the invokes waiting for a reply, by multiplex: { resolve, reject }
  pending = new Map();
  log;

  constructor(log) {
    this.log = log;
  }

  receiveMessage(event) {
    return new Message(event.data);
  }

  handle(message) {
    if (message.reply) {
      this._settle(message);
      return;
    }

    // copied, because a listener may remove itself
    const callbacks = [...(this.listeners[message.channel] ?? [])];
    if (callbacks.length === 0) {
      this.log(LogLevel.WARNING, `No listeners found for channel ${message.channel}`);
    }

    if (message.multiplex) {
      this._answer(message, callbacks);
    } else {
      callbacks.forEach((callback) => this._notify(message, callback));
    }
  }

  /** Runs the listener of a `send`. Nobody waits for the result, so an error can only be logged */
  async _notify(message, callback) {
    try {
      await callback(...message.data);
    } catch (error) {
      this.log(LogLevel.ERROR, `Error in a listener of ${message.channel}:`, error);
    }
  }

  /** Runs the handler of an `invoke`, and always replies: with its result, or with the error */
  async _answer(message, callbacks) {
    try {
      if (callbacks.length === 0) throw new Error(`No handler for ${message.channel}`);
      const [value] = await Promise.all(callbacks.map(async (callback) => callback(...message.data)));
      // this fails too, if the value cannot be cloned
      this._send(Message.reply(message, { ok: true, value }));
    } catch (error) {
      const { name = "Error", message: text = String(error), stack } = error ?? {};
      this._send(Message.reply(message, { ok: false, error: { name, message: text, stack } }));
    }
  }

  _settle({ multiplex, reply }) {
    const invoke = this.pending.get(multiplex);
    if (!invoke) return;
    this.pending.delete(multiplex);
    if (reply.ok) {
      invoke.resolve(reply.value);
    } else {
      const { name, message, stack } = reply.error;
      const error = new Error(message);
      error.name = name;
      // where it happened, on the other side
      if (stack) error.stack = stack;
      invoke.reject(error);
    }
  }

  _send(msg) {
    this.log(LogLevel.LOWER, "Sending", msg);
    if (this.other) {
      this.other.postMessage(msg);
    } else {
      postMessage(msg);
    }
  }

  send(channel, ...data) {
    this._send(Message.simple(channel, ...data));
  }

  /** Resolves with the value returned by the handler. Rejects if it throws, or if there is no handler */
  invoke(channel, ...data) {
    return new Promise((resolve, reject) => {
      const multiplex = uid();
      this.pending.set(multiplex, { resolve, reject });
      try {
        this._send(Message.multiplex(channel, multiplex, ...data));
      } catch (error) {
        this.pending.delete(multiplex);
        reject(error);
      }
    });
  }

  on(channel, callback) {
    if (!this.listeners[channel]) {
      this.listeners[channel] = [];
    }
    this.listeners[channel].push(callback);
  }

  off(channel, callback) {
    const remaining = (this.listeners[channel] ?? []).filter((c) => c !== callback);
    if (remaining.length > 0) {
      this.listeners[channel] = remaining;
    } else {
      delete this.listeners[channel];
    }
  }
};
