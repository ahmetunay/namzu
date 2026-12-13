# @namzu/sdk

The Namzu SDK is an AI agent kernel for TypeScript. It runs an agent as supervised turns of a session, with an identity, a token budget, a permission gate, scheduled tool calls and a durable session log. It renders no UI, hosts no service and has no preferred model vendor.

## Install

```sh
npm i @namzu/sdk
```

## Usage

```ts
import { ProviderRegistry, runAgent } from '@namzu/sdk'

const { provider } = ProviderRegistry.create({ type: 'mock', responseText: 'Paris.' })
const { output } = await runAgent({
  provider,
  model: 'mock-model',
  prompt: 'What is the capital of France?',
})

console.log(output) // Paris.
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See [LICENSE.md](LICENSE.md).
