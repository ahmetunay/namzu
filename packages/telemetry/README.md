# @namzu/telemetry

An OpenTelemetry exporter pipeline for the Namzu SDK: OTLP traces and metrics, resource attributes and platform metrics. It is separate so that consumers who never emit telemetry do not install the OpenTelemetry Node SDK.

## Install

```sh
npm i @namzu/telemetry @namzu/sdk
```

## Usage

```ts
import { registerTelemetry } from '@namzu/telemetry'

await registerTelemetry({
  serviceName: 'my-agent-host',
  exporterType: 'otlp',
  otlpEndpoint: 'http://localhost:4318',
})
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See [LICENSE.md](LICENSE.md).
