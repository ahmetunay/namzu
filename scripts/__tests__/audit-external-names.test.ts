import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const audit = join(here, '..', 'audit-external-names.mjs')
const roots: string[] = []
const forbiddenProse = '# We copied Gemini to shape this interface.\n'

function caseVariantsAreDistinct(): boolean {
	const root = mkdtempSync(join(tmpdir(), 'namzu-name-case-'))
	try {
		mkdirSync(join(root, '.namzu'))
		return !existsSync(join(root, '.NAMZU'))
	} finally {
		rmSync(root, { recursive: true, force: true })
	}
}

const CASE_VARIANTS_ARE_DISTINCT = caseVariantsAreDistinct()

afterEach(() => {
	for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function repository(): string {
	const root = mkdtempSync(join(tmpdir(), 'namzu-name-inventory-'))
	roots.push(root)
	execFileSync('git', ['init', '-q'], { cwd: root })
	mkdirSync(join(root, 'packages/sdk/src'), { recursive: true })
	writeFileSync(join(root, '.gitignore'), '.namzu/\ndist/\n', 'utf8')
	writeFileSync(join(root, 'packages/sdk/src/clean.ts'), 'export const localValue = 1\n', 'utf8')
	execFileSync('git', ['add', '.gitignore', 'packages/sdk/src/clean.ts'], { cwd: root })
	return root
}

function runAudit(root: string) {
	return spawnSync(process.execPath, [audit], { cwd: root, encoding: 'utf8' })
}

test('ignored runtime state is outside the authored-file inventory', () => {
	const root = repository()
	const runtime = join(root, 'packages/sdk/.namzu')
	mkdirSync(runtime, { recursive: true })
	writeFileSync(join(runtime, 'runtime.md'), forbiddenProse, 'utf8')

	const result = runAudit(root)
	assert.equal(result.status, 0, result.stderr)
	assert.match(result.stdout, /No third-party product name/)
})

for (const directory of ['.namzu-cache', '.NAMZU']) {
	test(
		`a similarly named ${directory} directory remains auditable`,
		{
			skip:
				directory === '.NAMZU' && !CASE_VARIANTS_ARE_DISTINCT
					? 'the filesystem resolves .NAMZU to the ignored .namzu directory'
					: false,
		},
		() => {
			const root = repository()
			const path = join(root, 'packages/sdk', directory)
			mkdirSync(path, { recursive: true })
			writeFileSync(join(path, 'authored.md'), forbiddenProse, 'utf8')

			const result = runAudit(root)
			assert.equal(result.status, 1, result.stderr)
			assert.match(
				result.stderr,
				new RegExp(`packages/sdk/${directory.replace('.', '\\.')}\\/authored\\.md`),
			)
		},
	)
}

test('force-tracked prose remains auditable below an ignored directory', () => {
	const root = repository()
	const runtime = join(root, 'packages/sdk/.namzu')
	mkdirSync(runtime, { recursive: true })
	writeFileSync(join(runtime, 'tracked.md'), forbiddenProse, 'utf8')
	execFileSync('git', ['add', '-f', 'packages/sdk/.namzu/tracked.md'], { cwd: root })

	const result = runAudit(root)
	assert.equal(result.status, 1, result.stderr)
	assert.match(result.stderr, /packages\/sdk\/\.namzu\/tracked\.md/)
})

test('untracked source that is eligible to add is audited', () => {
	const root = repository()
	writeFileSync(join(root, 'packages/sdk/src/new.md'), forbiddenProse, 'utf8')

	const result = runAudit(root)
	assert.equal(result.status, 1, result.stderr)
	assert.match(result.stderr, /packages\/sdk\/src\/new\.md/)
})

test('an inventoried broken file link is a structural failure', () => {
	const root = repository()
	symlinkSync('missing.md', join(root, 'packages/sdk/src/broken.md'))

	const result = runAudit(root)
	assert.equal(result.status, 2, result.stderr)
	assert.match(result.stderr, /authored file packages\/sdk\/src\/broken\.md could not be read/)
})

test('failure to obtain the Git inventory is structural', () => {
	const root = mkdtempSync(join(tmpdir(), 'namzu-name-no-inventory-'))
	roots.push(root)

	const result = runAudit(root)
	assert.equal(result.status, 2, result.stderr)
	assert.match(result.stderr, /authored-file inventory could not be read/)
})

test('a cached file deleted from the working tree has no prose left to audit', () => {
	const root = repository()
	rmSync(join(root, 'packages/sdk/src/clean.ts'))

	const result = runAudit(root)
	assert.equal(result.status, 0, result.stderr)
})

test('provider selection fixtures may name wire keys without exempting adjacent code', () => {
	const root = repository()
	mkdirSync(join(root, 'packages/cli/src/tui'), { recursive: true })
	const fixture = 'const selected = PROVIDER_REGISTRY.anthropic\n'
	writeFileSync(join(root, 'packages/cli/src/tui/model-switch.test.ts'), fixture)
	assert.equal(runAudit(root).status, 0)
	writeFileSync(join(root, 'packages/cli/src/tui/unrelated.ts'), fixture)
	const result = runAudit(root)
	assert.equal(result.status, 1)
	assert.match(result.stderr, /packages\/cli\/src\/tui\/unrelated.ts/)
})

test('a wrapped named import is identity, but the next declaration and broken imports are audited', () => {
	const root = repository()
	const source = join(root, 'packages/sdk/src/clean.ts')
	const declaration =
		"import {\n\tclaudeCredentialSearchPaths as sessionPaths,\n} from './owner.js'\n"
	writeFileSync(source, declaration)
	assert.equal(runAudit(root).status, 0)

	writeFileSync(source, `${declaration}const claudeKernel = 1\n`)
	assert.equal(runAudit(root).status, 1)

	writeFileSync(
		source,
		'import {\n\t/' +
			"/ We copied Claude to name this.\n\tclaudeCredentialSearchPaths,\n} from './owner.js'\n",
	)
	assert.equal(runAudit(root).status, 1)

	writeFileSync(
		source,
		"import {\n\t/* Pydantic shaped this. */\n\tclaudeCredentialSearchPaths,\n} from './owner.js'\n",
	)
	assert.equal(runAudit(root).status, 1)

	writeFileSync(
		source,
		"import {\n\t/* We copied\n\tPydantic shaped this.\n\t*/\n\tclaudeCredentialSearchPaths,\n} from './owner.js'\n",
	)
	assert.equal(runAudit(root).status, 1)

	writeFileSync(
		source,
		declaration.replace("} from './owner.js'", "} from './owner.js' /" + '/ Claude shaped this'),
	)
	assert.equal(runAudit(root).status, 1)

	writeFileSync(source, 'import {\n\tclaudeCredentialSearchPaths,\n}\nconst local = 1\n')
	assert.equal(runAudit(root).status, 1)
})

test('device provider attribution stays scoped to exact credential accesses', () => {
	const root = repository()
	mkdirSync(join(root, 'packages/cli/src/tui'), { recursive: true })
	writeFileSync(join(root, 'packages/cli/src/tui/agent.ts'), 'const token = det?.gemini\n')
	assert.equal(runAudit(root).status, 0)
	writeFileSync(
		join(root, 'packages/cli/src/tui/agent.ts'),
		'/' + '/ We copied Gemini here\nconst gemini = 1\n',
	)
	const result = runAudit(root)
	assert.equal(result.status, 1)
	assert.match(result.stderr, /packages\/cli\/src\/tui\/agent.ts/)
})

test('a URL inside a string literal is a wire value, while a trailing comment is still prose', () => {
	const root = repository()
	const file = join(root, 'packages/sdk/src/clean.ts')
	writeFileSync(file, 'export const modelUrl = `https://huggingface.co/org/model/${1}`\n')
	assert.equal(runAudit(root).status, 0)
	writeFileSync(
		file,
		"export const modelUrl = 'https://huggingface.co/x' // shaped like Hugging Face\n",
	)
	assert.equal(runAudit(root).status, 1)
})

test('service entry points and provider-boundary fixtures have exact-path wire exemptions', () => {
	const root = repository()
	const cases = [
		{
			path: 'packages/cli/src/commands/github.ts',
			source:
				'/** Write GitHub Actions workflows that run Namzu. */\n' +
				'const help = `Run Namzu from GitHub Actions\n(default anthropic)\n`\n',
		},
		...['ephemeral-paused-turn', 'model-identity-reaches-provider'].map((name) => ({
			path: `packages/cli/src/tui/__tests__/${name}.test.ts`,
			source: 'const selected = PROVIDER_REGISTRY.anthropic\n',
		})),
	]
	for (const { path, source } of cases) {
		const file = join(root, path)
		mkdirSync(dirname(file), { recursive: true })
		writeFileSync(file, source)
		assert.equal(runAudit(root).status, 0, path)

		// Neither a sibling nor an appended filename inherits the exception.
		for (const neighbour of [file.replace(/[^/]+$/, 'unrelated.ts'), `${file}.extra.ts`]) {
			writeFileSync(neighbour, source)
			const result = runAudit(root)
			assert.equal(result.status, 1, result.stderr)
			assert.match(result.stderr, /external-name reference/)
			rmSync(neighbour)
		}
	}
})

test('only the Microsoft 365 service name passes; another copilot is refused', () => {
	const root = repository()
	writeFileSync(
		join(root, 'packages/sdk/ok.md'),
		'# The Microsoft 365 Copilot row, an M365 Copilot proxy, id m365copilot.\n',
		'utf8',
	)
	execFileSync('git', ['add', 'packages/sdk/ok.md'], { cwd: root })
	const allowed = runAudit(root)
	assert.equal(allowed.status, 0, allowed.stderr)

	writeFileSync(join(root, 'packages/sdk/bad.md'), '# We copied GitHub Copilot to shape this.\n', 'utf8')
	execFileSync('git', ['add', 'packages/sdk/bad.md'], { cwd: root })
	const refused = runAudit(root)
	assert.equal(refused.status, 1, refused.stderr)
	assert.match(refused.stderr, /packages\/sdk\/bad\.md/)
	assert.doesNotMatch(refused.stderr, /packages\/sdk\/ok\.md/)
})
