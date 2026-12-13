# @namzu/ag-ui

An adapter for the AG-UI protocol. It turns Namzu agent events into typed AG-UI event streams and serves them over Fetch-compatible HTTP handlers.

## Install

```sh
npm i @namzu/ag-ui @namzu/sdk
```

## Usage

```ts
import { AGUIAdapter, type AGUIQueryFactory } from '@namzu/ag-ui'

export function createAGUIHandler(createQuery: AGUIQueryFactory) {
  const adapter = new AGUIAdapter({ createQuery })
  return (request: Request): Promise<Response> => adapter.handle(request)
}
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See [LICENSE.md](LICENSE.md).
