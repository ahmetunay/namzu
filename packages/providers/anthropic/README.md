# @namzu/anthropic

The Anthropic provider for the Namzu SDK. It uses the Messages API with streaming, tool use and extended thinking.

## Install

```sh
npm i @namzu/anthropic @namzu/sdk
```

## Usage

```ts
import { ProviderRegistry, collectChatCompletion } from '@namzu/sdk'
import { registerAnthropic } from '@namzu/anthropic'

// Once, at startup. Module augmentation extends the config union, so the
// call below is fully type-narrowed on `type: 'anthropic'`.
registerAnthropic()

const { provider } = ProviderRegistry.create({
  type: 'anthropic',
  apiKey: process.env.ANTHROPIC_API_KEY,
  model: 'claude-sonnet-5-5',
})

const response = await collectChatCompletion(
  provider.chatStream({
    model: 'claude-sonnet-5-5',
    messages: [{ role: 'user', content: 'Hello' }],
  }),
)
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See the [repository](https://github.com/bahadirarda/namzu).
