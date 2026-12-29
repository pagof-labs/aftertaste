const { test } = require("node:test");
const assert = require("node:assert/strict");
const { IPC } = require("../aftertaste/core/ipc/ipc");
const { LogLevel } = require("../aftertaste/brew/engine/utils/log");

function connect() {
  const errors = [];
  const log = (level, ...values) => level === LogLevel.ERROR && errors.push(values);
  const [a, b] = [new IPC(log), new IPC(log)];
  const deliverTo = (ipc) => ({
    postMessage(message) {
      const data = structuredClone(message);
      setImmediate(() => ipc.handle(ipc.receiveMessage({ data })));
    },
  });
  a.other = deliverTo(b);
  b.other = deliverTo(a);
  return { a, b, errors };
}

test("invoke resolves with the value, whatever it is", async () => {
  const { a, b } = connect();
  b.on("echo", async (value) => value);
  for (const value of [undefined, null, false, "text", [], [1, 2], [[1]], { x: 1 }]) {
    assert.deepEqual(await a.invoke("echo", value), value);
  }
});

test("simultaneous invokes on a channel get their own replies", async () => {
  const { a, b } = connect();
  b.on("wait", (ms) => new Promise((resolve) => setTimeout(() => resolve(ms), ms)));
  assert.deepEqual(await Promise.all([20, 1, 10].map((ms) => a.invoke("wait", ms))), [20, 1, 10]);
});

test("invoke rejects when the handler throws, also synchronously", async () => {
  const { a, b } = connect();
  b.on("async", async () => { throw new TypeError("boom"); });
  b.on("sync", () => { throw new Error("bang"); });
  await assert.rejects(a.invoke("async"), { name: "TypeError", message: "boom" });
  await assert.rejects(a.invoke("sync"), { message: "bang" });
});

test("invoke rejects without a handler", async () => {
  await assert.rejects(connect().a.invoke("nothing"), /No handler for nothing/);
});

test("invoke rejects when the arguments or the result cannot be sent", async () => {
  const { a, b } = connect();
  b.on("function", () => () => {});
  await assert.rejects(a.invoke("function"), { name: "DataCloneError" });
  await assert.rejects(a.invoke("function", () => {}), { name: "DataCloneError" });
  assert.equal(a.pending.size, 0);
});

test("an error in a listener of send is logged and does not stop the others", async () => {
  const { a, b, errors } = connect();
  b.on("event", () => { throw new Error("boom"); });
  const received = new Promise((resolve) => b.on("event", resolve));
  a.send("event", 1);
  assert.equal(await received, 1);
  assert.equal(errors.length, 1);
});
