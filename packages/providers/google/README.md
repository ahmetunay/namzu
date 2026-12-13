# @namzu/google

The Gemini provider for the Namzu SDK. It speaks the native Gemini API and supports Gemini CLI sign-in.

## Install

```sh
npm i @namzu/google @namzu/sdk
```

## Usage

```ts
import { GoogleProvider } from '@namzu/google'

const provider = new GoogleProvider({ apiKey: process.env.GEMINI_API_KEY })
for await (const chunk of provider.chatStream({
  model: 'gemini-2.5-flash',
  messages: [{ role: 'user', content: 'Hello', timestamp: Date.now() }],
})) {
  if (chunk.delta.content) process.stdout.write(chunk.delta.content)
}
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See [LICENSE.md](LICENSE.md).
