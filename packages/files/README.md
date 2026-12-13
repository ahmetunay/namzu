# @namzu/files

Provider-agnostic file registry contracts for Namzu runtimes.

## Install

```sh
npm i @namzu/files
```

## Usage

```ts
import { InMemoryBlobStore } from '@namzu/files/inmem'
import { LocalFsBlobStore } from '@namzu/files/local'

const temporary = new InMemoryBlobStore()
const onDisk = new LocalFsBlobStore({ root: '/var/lib/namzu/files' })
```

## Repository

<https://github.com/bahadirarda/namzu>

## License

FSL-1.1-MIT. See [LICENSE.md](LICENSE.md).
