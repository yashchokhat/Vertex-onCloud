import { Events, Window } from "@wailsio/runtime";
import { Bootstrap } from "../bindings/vertex.local/oncloud/desktop";
import { launch, type Send } from "./launch";
import Button from "@cloudscape-design/components/button";
import "@cloudscape-design/global-styles/index.css";
declare const PREVIEW: boolean;
const send: Send = async (q) => {
  const reply = await Bootstrap.Dispatch(
    q as unknown as Parameters<typeof Bootstrap.Dispatch>[0],
  );
  if (reply.Error) throw Error(reply.Error);
  return reply.Data;
};
Events.On("vertex:closing", async () => {
  if (
    !window.confirm("Stop safely and close? Cancel to keep running minimized.")
  ) {
    await Window.Minimise();
    return;
  }
  window.dispatchEvent(new Event("vertex-close"));
});
window.addEventListener("vertex-stopped", () => void Window.Close());
void launch(send, PREVIEW, ({ run, children }) => (
  <Button variant="primary" onClick={run}>
    {children}
  </Button>
));
