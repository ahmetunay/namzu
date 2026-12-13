# @namzu/http

A provider for the Namzu SDK that talks to any HTTP endpoint implementing the Chat Completions or Messages dialect.

## Install

```sh
npm i @namzu/http @namzu/sdk
```

## Usage

```ts
import { ProviderRegistry } from '@namzu/sdk'
import { registerHttp } from '@namzu/http'

registerHttp() // once, at startup

const { provider } = ProviderRegistry.create({
  type: 'http',
  baseURL: 'http://localhost:8000/v1',
  apiKey: process.env.INFERENCE_TOKEN ?? '',
  dialect: 'openai',
})

for await (const chunk of provider.chatStream({
  model: 'my-served-model',
  messages: [{ role: 'user', content: 'Hello' }],
})) {
  if (chunk.delta.content) process.stdout.write(chunk.delta.content)
}
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See the [repository](https://github.com/bahadirarda/namzu).
