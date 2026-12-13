# @namzu/lmstudio

The LM Studio provider for the Namzu SDK. It uses the official LM Studio SDK for local models, with chat and streaming.

## Install

```sh
npm i @namzu/lmstudio @namzu/sdk
```

## Usage

```ts
import { ProviderRegistry } from '@namzu/sdk'
import { registerLMStudio } from '@namzu/lmstudio'

registerLMStudio()

const { provider } = ProviderRegistry.create({
  type: 'lmstudio',
  host: 'ws://localhost:1234',
})
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See the [repository](https://github.com/bahadirarda/namzu).
