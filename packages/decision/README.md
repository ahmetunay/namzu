# @namzu/decision

Fast, non-generative decision models for the Namzu SDK: yes/no, choice and score decisions with typed probabilities, behind a provider-agnostic interface. This package is internal and is not published to npm.

## Install

This package is internal to the repository and is not published to npm.

## Usage

```ts
import { createDecisionModel, createDecisionTool } from '@namzu/decision'

// Pick a driver by provider. Azure AI Foundry takes a host-supplied Entra
// bearer via `getToken` (no Azure SDK dependency); the HTTP driver speaks the
// same wire to a local or self-hosted server and is keyless by default.
const model = createDecisionModel({
  provider: 'azure',
  endpoint: 'https://my-resource.services.ai.azure.com',
  deployment: 'decision-1',
  getToken: async () => process.env.AZURE_FOUNDRY_TOKEN ?? '',
})

const { p } = await model.yesno('The build is red.', 'Should we page the owner?')

// Or hand it to an agent as one optional tool. A host that configures no
// decision model simply does not create it, so the agent never sees it.
const decide = createDecisionTool(model)
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See the [repository](https://github.com/bahadirarda/namzu).
