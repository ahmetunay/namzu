# @namzu/sandbox

Pluggable sandboxes for the Namzu SDK. Process-level isolation (bubblewrap on Linux, Seatbelt on macOS) suits developer machines; container-level isolation, with an HTTP worker and an egress proxy, suits multi-tenant production. The backend is chosen at construction time and the SDK uses both through one interface.

## Install

```sh
npm i @namzu/sandbox @namzu/sdk
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See [LICENSE.md](LICENSE.md).
