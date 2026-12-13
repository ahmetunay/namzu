# @namzu/bedrock

The AWS Bedrock provider for the Namzu SDK. It uses the Converse API with streaming and tool use.

## Install

```sh
npm i @namzu/bedrock @namzu/sdk
```

## Usage

```ts
import { ProviderRegistry } from '@namzu/sdk'
import { registerBedrock } from '@namzu/bedrock'

registerBedrock() // once, at startup

const { provider } = ProviderRegistry.create({
  type: 'bedrock',
  region: 'us-east-1',
})

for await (const chunk of provider.chatStream({
  model: 'us.anthropic.claude-sonnet-4-5-20250929-v1:0',
  messages: [{ role: 'user', content: 'Hello' }],
})) {
  if (chunk.delta.content) process.stdout.write(chunk.delta.content)
}
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See the [repository](https://github.com/bahadirarda/namzu).
