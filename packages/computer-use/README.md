# @namzu/computer-use

A computer-use host for the Namzu SDK. It takes screenshots and drives the mouse and keyboard through the platform's own tools on macOS, Linux (X11 and Wayland) and Windows.

## Install

```sh
npm i @namzu/computer-use @namzu/sdk
```

## Usage

```ts
import { SubprocessComputerUseHost } from '@namzu/computer-use'

const host = new SubprocessComputerUseHost({
  windows: {
    backend: 'auto', // or 'cua-driver' (no fallback) or 'powershell'
    download: true, // false: use a cached or configured build only
  },
})
await host.initialize()
console.log(host.backend, host.fallbackReason)
if (host.capabilities.windows) {
  const windows = await host.listWindows()
  const notepad = windows.find((window) => window.app === 'notepad')
  if (notepad) await host.focusWindow(notepad.id)
}
await host.dispose()
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See the [repository](https://github.com/bahadirarda/namzu).
