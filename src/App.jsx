import { createMemo, onCleanup } from "solid-js";
import { getRequestEvent } from "@solidjs/web";

export default function App() {
  const probe = globalThis.__ssrProbe;
  onCleanup(() => {
    probe.cleanups++;
    probe.cleaned.resolve();
  });
  getRequestEvent().request.signal.addEventListener(
    "abort",
    () => probe.aborted.resolve(),
    { once: true },
  );
  probe.started.resolve();
  const held = createMemo(() => probe.pending.promise);
  return <main>{held()}</main>;
}
