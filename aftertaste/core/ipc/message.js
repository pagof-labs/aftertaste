class Message {
  constructor(obj) {
    this._channel = obj._channel;
    this._multiplex = obj._multiplex;
    this._data = obj._data;
    this._reply = obj._reply;
  }

  get channel() {
    return this._channel;
  }

  get multiplex() {
    return this._multiplex;
  }

  get data() {
    return this._data;
  }

  /** Only in the replies to an invoke: { ok: true, value } or { ok: false, error: { name, message, stack } } */
  get reply() {
    return this._reply;
  }

  static reply(message, reply) {
    return new Message({
      _channel: message.channel,
      _multiplex: message.multiplex,
      _data: [],
      _reply: reply,
    });
  }

  static multiplex(channel, multiplex, ...data) {
    return new Message({
      _channel: channel,
      _multiplex: multiplex,
      _data: data,
    });
  }

  static simple(channel, ...data) {
    return new Message({
      _channel: channel,
      _multiplex: null,
      _data: data,
    });
  }
}

exports.Message = Message;
