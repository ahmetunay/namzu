# @namzu/browser

A Playwright-based browser host for the Namzu SDK. It gives an agent accessibility snapshots with element references, a site policy checked after every navigation, sign-in and CAPTCHA detection that hands the page to a person, and persistent profiles.

## Install

```sh
npm i @namzu/browser @namzu/sdk
```

## Usage

```ts
import { PlaywrightBrowserHost } from '@namzu/browser'
import { toolset, createBrowserTools } from '@namzu/sdk'

const host = new PlaywrightBrowserHost({
  profile: 'work',
  sites: {
    'https://github.com': 'act',
    'https://*.github.com': 'read',
    '*': 'ask',
  },
})
for (const warning of host.warnings) console.warn(warning)

const tools = toolset('browser', createBrowserTools(host))

async function shutdown(): Promise<void> {
  await host.dispose()
}
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See the [repository](https://github.com/bahadirarda/namzu).
