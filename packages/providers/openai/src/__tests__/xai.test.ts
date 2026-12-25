import { ProviderRegistry } from '@namzu/sdk'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { registerGrok, registerXai } from '../index.js'
import { GrokProvider, XaiProvider, grokClientVersion, grokSubscriptionHeaders } from '../xai.js'

beforeEach(() => {
	if (ProviderRegistry.isSupported('grok')) ProviderRegistry.unregister('grok')
	if (ProviderRegistry.isSupported('xai')) ProviderRegistry.unregister('xai')
})

describe('xAI drivers', () => {
	it('registers grok and xai as distinct Responses providers', () => {
		registerGrok()
		registerXai()
		expect(ProviderRegistry.isSupported('grok')).toBe(true)
		expect(ProviderRegistry.isSupported('xai')).toBe(true)
		const grok = ProviderRegistry.create({
			type: 'grok',
			accessToken: 'subscription-token',
			model: 'grok-4.7',
		}).provider
		const xai = ProviderRegistry.create({
			type: 'xai',
			apiKey: 'api-key',
			model: 'grok-4.7',
		}).provider
		expect(grok.id).toBe('grok')
		expect(xai.id).toBe('xai')
	})

	it('refuses to send a subscription token to the API-key host', () => {
		expect(
			() =>
				new GrokProvider({
					accessToken: 'subscription-token',
					baseURL: 'https://api.x.ai/v1',
				}),
		).toThrow(/never sent to api.x.ai/)
	})

	it('lists models from the ordinary /models route, not a Codex client_version query', async () => {
		const provider = new XaiProvider({ apiKey: 'api-key' })
		const list = vi.fn(async () => ({ data: [{ id: 'grok-4.7' }] }))
		;(provider as unknown as { client: { models: { list: unknown }; get: unknown } }).client = {
			models: { list },
			get: vi.fn(async () => {
				throw new Error('Codex listing must not be used')
			}),
		}
		await expect(provider.listModels()).resolves.toEqual([
			{
				id: 'grok-4.7',
				name: 'grok-4.7',
				supportsToolUse: true,
				supportsStreaming: true,
			},
		])
		expect(list).toHaveBeenCalledTimes(1)
	})

	it('asks /models once for context windows after an ordinary listing', async () => {
		const provider = new XaiProvider({ apiKey: 'api-key' })
		const list = vi.fn(async () => ({ data: [{ id: 'grok-4.7' }] }))
		;(provider as unknown as { client: { models: { list: unknown } } }).client = {
			models: { list },
		}
		await provider.listModels()
		expect(await provider.resolveContextWindow('grok-4.7')).toBeUndefined()
		expect(await provider.resolveAutoCompactLimit('grok-4.7')).toBeUndefined()
		expect(list).toHaveBeenCalledTimes(1)
	})

	it('reads the client version from the Namzu override, then the shared override', () => {
		expect(grokClientVersion({ NAMZU_GROK_CLIENT_VERSION: '1.2.3' })).toBe('1.2.3')
		expect(grokClientVersion({ GROK_CLIENT_VERSION: '1.2.4' })).toBe('1.2.4')
		expect(grokSubscriptionHeaders({})['x-grok-client-version']).toBe(grokClientVersion({}))
	})
})
