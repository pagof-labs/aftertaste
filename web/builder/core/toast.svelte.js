const DURATION = 4000;
// more would cover the page, e.g. when the keys of undo are held down
const MAX_MESSAGES = 5;

/** Short messages at the top of the page, for something which worked: the errors are shown with alert */
class Toast {
  // from the oldest, which is at the top. Each message is a new object, also with the same text: it is shown again
  messages = $state.raw([]);

  /** @param {string} icon - Of Bootstrap, without "bi-" */
  show(icon, text) {
    const message = { icon, text };
    this.messages = [...this.messages, message].slice(-MAX_MESSAGES);
    setTimeout(() => this.dismiss(message), DURATION);
  }

  /** Does nothing if the message is no longer there */
  dismiss(message) {
    if (this.messages.includes(message)) this.messages = this.messages.filter((other) => other !== message);
  }
}

export const toast = new Toast();
