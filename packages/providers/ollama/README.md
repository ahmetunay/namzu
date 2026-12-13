# @namzu/ollama

The Ollama provider for the Namzu SDK. It runs open models on your own hardware.

## Install

```sh
npm i @namzu/ollama @namzu/sdk
```

## Usage

```ts
import { ProviderRegistry } from '@namzu/sdk'
import { registerOllama } from '@namzu/ollama'

// Once, at startup.
registerOllama()

const { provider } = ProviderRegistry.create({
  type: 'ollama',
  model: 'llama3.2', // default; overridable per call
})

for await (const chunk of provider.chatStream({
  model: 'llama3.2',
  messages: [{ role: 'user', content: 'Hello' }],
})) {
  if (chunk.delta.content) process.stdout.write(chunk.delta.content)
}
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See the [repository](https://github.com/bahadirarda/namzu).
