import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'

import { removeTempDir } from '../../__fixtures__/temp-dir.js'
import { writeStoredApiKey, writeStoredGrokCredential } from '../credentials/index.js'
import { discoverProviders, findDetected } from './discover.js'
import { PROVIDER_REGISTRY } from './registry.js'

const roots: string[] = []
afterEach(() => {
	for (const root of roots.splice(0)) removeTempDir(root)
})

const HERMETIC = {
	skipProbes: true,
	skipKeychain: true,
	windowsHome: null,
} as const

it('discovers a stored Grok subscription and never treats XAI_API_KEY as that sign-in', async () => {
	const home = mkdtempSync(join(tmpdir(), 'namzu-grok-discover-'))
	roots.push(home)
	writeStoredGrokCredential(
		{ accessToken: 'grok-access', refreshToken: 'grok-refresh', expiresAt: Date.now() + 60_000 },
		home,
	)
	const list = await discoverProviders({
		...HERMETIC,
		env: { XAI_API_KEY: 'api-key-must-not-become-the-subscription' },
		home,
	})
	expect(findDetected(list, 'grok')).toMatchObject({
		apiKey: 'grok-access',
		source: { kind: 'stored' },
		oauth: { origin: 'stored', refreshToken: 'grok-refresh' },
		baseUrl: PROVIDER_REGISTRY.grok.defaultBaseUrl,
	})
	expect(findDetected(list, 'xai')).toMatchObject({
		apiKey: 'api-key-must-not-become-the-subscription',
		source: { kind: 'env', envName: 'XAI_API_KEY' },
		baseUrl: PROVIDER_REGISTRY.xai.defaultBaseUrl,
	})
})

it('discovers a saved xAI API key and leaves grok undetected without a Namzu sign-in', async () => {
	const home = mkdtempSync(join(tmpdir(), 'namzu-xai-discover-'))
	roots.push(home)
	writeStoredApiKey('xai', 'saved-xai-key', home)
	const list = await discoverProviders({ ...HERMETIC, env: {}, home })
	expect(findDetected(list, 'grok')).toBeNull()
	expect(findDetected(list, 'xai')).toMatchObject({
		apiKey: 'saved-xai-key',
		source: { kind: 'stored-api-key' },
	})
})
