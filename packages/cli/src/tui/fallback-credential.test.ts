import { describe, expect, it } from 'vitest'

import type { DetectedProvider } from '../integrations/providers/discover.js'
import { PROVIDER_REGISTRY } from '../integrations/providers/registry.js'
import { fallbackCredentialForHead } from './agent.js'

const grokFallback: DetectedProvider = {
	entry: PROVIDER_REGISTRY.grok,
	source: { kind: 'stored', path: '/tmp/credentials.json' },
	apiKey: 'grok-subscription-token',
	oauth: { origin: 'stored', refreshToken: 'grok-refresh' },
	alternatives: [],
}

const anthropicFallback: DetectedProvider = {
	entry: PROVIDER_REGISTRY.anthropic,
	source: { kind: 'stored', path: '/tmp/credentials.json' },
	apiKey: 'claude-subscription-token',
	oauth: { origin: 'stored', refreshToken: 'claude-refresh' },
	alternatives: [],
}

describe('fallbackCredentialForHead', () => {
	it('does not replace a Grok fallback token with the primary Codex token', () => {
		const credential = fallbackCredentialForHead('codex', grokFallback, 'codex-primary-token')
		expect(credential?.apiKey).toBe('grok-subscription-token')
		expect(credential?.apiKey).not.toBe('codex-primary-token')
	})

	it('reuses the head token only when the fallback is the same provider', () => {
		const credential = fallbackCredentialForHead(
			'anthropic',
			anthropicFallback,
			'claude-refreshed-token',
		)
		expect(credential?.apiKey).toBe('claude-refreshed-token')
	})
})
