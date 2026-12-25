/**
 * xAI Responses drivers: the subscription proxy and the API-key host.
 *
 * Both speak the same Responses wire as the OpenAI key route, so they reuse
 * that transport. They do not reuse the subscription listing (`/models` with
 * `client_version`) or Codex account routing: those belong to a different
 * backend. Subscription tokens go only to the CLI chat proxy; the API-key
 * host is a different credential and a different address.
 */

import { CODEX_CAPABILITIES, CodexProvider } from './codex.js'
import type { ResponsesApiConfig } from './codex.js'

export const GROK_SUBSCRIPTION_BASE_URL = 'https://cli-chat-proxy.grok.com/v1'
export const XAI_API_BASE_URL = 'https://api.x.ai/v1'
/** Current stable CLI version the subscription proxy accepts; override with env. */
export const GROK_CLIENT_VERSION_DEFAULT = '1.0.116'

export const GROK_CAPABILITIES = CODEX_CAPABILITIES
export const XAI_CAPABILITIES = CODEX_CAPABILITIES

export interface GrokConfig
	extends Omit<ResponsesApiConfig, 'apiKey' | 'providerId' | 'providerName' | 'listing'> {
	accessToken: string
}

export interface GrokProviderConfig extends GrokConfig {
	type: 'grok'
}

export interface XaiConfig
	extends Omit<ResponsesApiConfig, 'providerId' | 'providerName' | 'listing'> {}

export interface XaiProviderConfig extends XaiConfig {
	type: 'xai'
}

/** Client-version header the subscription proxy requires. */
export function grokClientVersion(env: NodeJS.ProcessEnv = process.env): string {
	const named = env.NAMZU_GROK_CLIENT_VERSION?.trim() || env.GROK_CLIENT_VERSION?.trim()
	return named && named.length > 0 ? named : GROK_CLIENT_VERSION_DEFAULT
}

export function grokSubscriptionHeaders(
	env: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
	return {
		'x-grok-client-version': grokClientVersion(env),
		'x-xai-token-auth': 'xai-grok-cli',
		'x-grok-client-identifier': 'grok-shell',
	}
}

function assertNotApiHost(baseURL: string | undefined): void {
	if (!baseURL) return
	let host = ''
	try {
		host = new URL(baseURL).host.toLowerCase()
	} catch {
		return
	}
	if (host === 'api.x.ai' || host.endsWith('.api.x.ai')) {
		throw new Error(
			'A Grok subscription token is never sent to api.x.ai. Use the xAI API-key provider for that host.',
		)
	}
}

export class GrokProvider extends CodexProvider {
	constructor(config: GrokConfig) {
		if (!config.accessToken) throw new Error('Grok subscription access token is required.')
		const baseURL = config.baseURL ?? GROK_SUBSCRIPTION_BASE_URL
		assertNotApiHost(baseURL)
		super({
			responsesApi: true,
			apiKey: config.accessToken,
			model: config.model,
			baseURL,
			timeout: config.timeout,
			maxRetries: config.maxRetries,
			defaultHeaders: {
				...grokSubscriptionHeaders(),
				...(config.defaultHeaders ?? {}),
			},
			providerId: 'grok',
			providerName: 'xAI (Grok)',
			listing: 'openai',
			promptCacheKey: false,
			encryptedReasoning: true,
		})
	}
}

export class XaiProvider extends CodexProvider {
	constructor(config: XaiConfig) {
		if (!config.apiKey) throw new Error('xAI API key is required.')
		super({
			responsesApi: true,
			apiKey: config.apiKey,
			model: config.model,
			baseURL: config.baseURL ?? XAI_API_BASE_URL,
			timeout: config.timeout,
			maxRetries: config.maxRetries,
			defaultHeaders: config.defaultHeaders,
			providerId: 'xai',
			providerName: 'xAI (Grok)',
			listing: 'openai',
			promptCacheKey: false,
			encryptedReasoning: true,
		})
	}
}
