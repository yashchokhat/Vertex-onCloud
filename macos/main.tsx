import { launch, type Send } from "../desktop/frontend/src/launch";
declare const PREVIEW: boolean;
declare const webkit: {
  messageHandlers: { vertex: { postMessage: (value: string) => void } };
};
let serial = 0;
const send: Send = (q) =>
  new Promise((resolve, reject) => {
    const ID = ++serial;
    function receive(e: Event) {
      const [id, reply] = (e as CustomEvent).detail;
      if (id !== ID) return;
      clearTimeout(timer);
      window.removeEventListener("vertex", receive);
      if (reply.Error) reject(Error(reply.Error));
      else resolve(reply.Data);
    }
    const timer = setTimeout(
      () => {
        window.removeEventListener("vertex", receive);
        reject(Error("Desktop connection lost"));
      },
      ["check", "start", "status", "select", "probe"].includes(q.Method)
        ? 7000
        : 1800000,
    );
    window.addEventListener("vertex", receive);
    webkit.messageHandlers.vertex.postMessage(JSON.stringify({ ...q, ID }));
  });
void launch(send, PREVIEW, ({ run, children }) => (
  <button onClick={run}>{children}</button>
));
