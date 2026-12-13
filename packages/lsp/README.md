# @namzu/lsp

Language-server-backed code navigation for the Namzu SDK. It resolves definitions and references through a real language server over stdio, so an agent asked for call sites gets symbol resolution rather than text matches.

## Install

```sh
npm i @namzu/lsp @namzu/sdk
```

## Usage

```ts
import { RoutingCodeNavigationProvider } from '@namzu/lsp'
import { getCodeNavigationTools, toolset } from '@namzu/sdk'

const rootDir = process.cwd()

const codeNavigation = new RoutingCodeNavigationProvider({
  routes: [
    { extensions: ['.ts', '.tsx'], server: { command: 'ts-server', args: ['--stdio'], rootDir } },
    { extensions: ['.py'], server: { command: 'py-server', rootDir } },
  ],
})

const tools = toolset('lsp', getCodeNavigationTools(codeNavigation))

// …and when the session is over:
await codeNavigation.dispose()
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See [LICENSE.md](LICENSE.md).
