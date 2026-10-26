# Generated SSR entry does not forward request.signal

A minimal reproduction for `@solidjs/vite-plugin@3.0.0-next.51` with Solid `2.0.0-rc.18`.

The script starts Vite with `solid({ start: true, ssr: true })` and uses its generated server entry. `src/App.jsx` reads a controlled pending promise outside a `Loading` boundary, so the first HTML cannot flush. A real Node HTTP client disconnects after the render starts. The app observes `request.signal` aborting, and the script checks whether `onCleanup` ran.

## Run

Requires Node.js 22.12 or newer. Verified on Node.js 26.8.2 and macOS with Vite 8.2.1.

```sh
npm ci
npm run repro
```

The assertion fails and the command exits with code 1:

```text
Forward request.signal: false
Response received before disconnect: false
request.signal aborted: true
onCleanup calls after disconnect: 0
disconnect should dispose the pending render

0 !== 1

onCleanup calls after releasing the read: 1
```

The script releases the pending read after measurement so the retained render can finish and the process can exit. The failure does not depend on a slow external service or a fixed delay.

## Control

```sh
npm run repro:fixed
```

This changes only the generated entry's `renderToStream` options, before JSX compilation:

```diff
 nonce: getRequestEvent()?.nonce,
+signal: getRequestEvent()?.request.signal,
```

The assertion passes and the command exits with code 0:

```text
Forward request.signal: true
Response received before disconnect: false
request.signal aborted: true
onCleanup calls after disconnect: 1
onCleanup calls after releasing the read: 1
```

Solid also reports `SSR_STREAM_ABANDONED` with reason `signal` in the control, as expected for the disconnected request. The control does not edit `node_modules` or replace the generated entry.

## Relevant next-branch code

- [Plugin SSR options and generated entries](https://github.com/solidjs/solid-vite-plugin/blob/next/src/ssr/index.ts#L976-L1045).
- [The Node adapter aborts the request signal on disconnect](https://github.com/solidjs/solid-vite-plugin/blob/next/src/http.ts#L50-L60).
- [Solid subscribes to the render options signal](https://github.com/solidjs/solid/blob/next/packages/web/src/server.ts#L3088-L3095).
- [Solid's existing pre-shell abort test](https://github.com/solidjs/solid/blob/next/packages/web/test/server/ssr-async-rejection-3569.spec.tsx#L527-L545).
