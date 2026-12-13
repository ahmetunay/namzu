# @namzu/live

A transport-agnostic live agent runtime for Namzu, with pluggable speech, turn-detection and audio-output drivers.

## Install

```sh
npm i @namzu/live @namzu/sdk
```

## Usage

```ts
import { LiveAgent, LiveSession, type NamzuQueryConfig, NamzuModel } from '@namzu/live'

declare const queryConfig: NamzuQueryConfig

const session = new LiveSession()
await session.start(
  new LiveAgent({
    instructions: 'Be concise.',
    model: new NamzuModel({ createQueryParams: () => queryConfig }),
  }),
)

const result = await session.run({ userInput: 'What changed?' }).wait()
console.log(result.message?.content)
await session.close()
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See [LICENSE.md](LICENSE.md).
