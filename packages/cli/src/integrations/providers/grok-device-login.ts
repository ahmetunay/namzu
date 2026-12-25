/** Namzu-owned Grok subscription sign-in via RFC 8628 device authorization. */

import { writeStoredGrokCredential } from '../credentials/index.js'
import { credentialWorkFolder, credentialsPath } from './credential-store.js'
import type { AgentOAuthCredential } from './keychain.js'
import { reportStoreFailure } from './store-failure.js'

export const GROK_OAUTH_CLIENT_ID = 'b1a00492-073a-47ea-816f-4c329264a828'
export const GROK_AUTH_ORIGIN = 'https://auth.x.ai'
export const GROK_OAUTH_SCOPES = 'openid profile email offline_access grok-cli:access api:access'
export const GROK_OAUTH_REFERRER = 'namzu'
const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code'

export type GrokDeviceLoginOutcome =
	| {
			readonly ok: true
			readonly credential: AgentOAuthCredential
			readonly storedAt: string
	  }
	| { readonly ok: false; readonly reason: string }

export interface GrokDeviceLogin {
	readonly url: string
	readonly userCode: string
	waitForCompletion(): Promise<GrokDeviceLoginOutcome>
	cancel(): void
}

export interface GrokDeviceLoginOptions {
	readonly home?: string
	readonly fetch?: typeof fetch
	readonly signal?: AbortSignal
	readonly authOrigin?: string
	readonly pollTimeoutMs?: number
	readonly clientId?: string
	readonly scopes?: string
	readonly referrer?: string
}

interface DeviceCodeResponse {
	readonly deviceCode: string
	readonly userCode: string
	readonly verificationUri: string
	readonly intervalMs: number
	readonly expiresInMs: number
}

function asRecord(value: unknown): Record<string, unknown> | null {
	return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}

async function withSignal<T>(operation: PromiseLike<T>, signal: AbortSignal): Promise<T> {
	signal.throwIfAborted()
	let rejectAbort: (reason: unknown) => void = () => {}
	const aborted = new Promise<never>((_resolve, reject) => {
		rejectAbort = reject
	})
	const onAbort = () => rejectAbort(signal.reason)
	signal.addEventListener('abort', onAbort, { once: true })
	try {
		return await Promise.race([operation, aborted])
	} finally {
		signal.removeEventListener('abort', onAbort)
	}
}

async function parseJson(
	response: Response,
	signal: AbortSignal,
): Promise<Record<string, unknown>> {
	const value = asRecord(await withSignal(response.json(), signal))
	if (!value) throw new Error('The sign-in service returned an invalid response.')
	return value
}

function formBody(fields: Record<string, string>): string {
	return new URLSearchParams(fields).toString()
}

async function requestDeviceCode(
	fetchFn: typeof fetch,
	origin: string,
	options: GrokDeviceLoginOptions,
	signal: AbortSignal,
): Promise<DeviceCodeResponse> {
	const response = await withSignal(
		fetchFn(`${origin}/oauth2/device/code`, {
			method: 'POST',
			headers: {
				'content-type': 'application/x-www-form-urlencoded',
				accept: 'application/json',
			},
			body: formBody({
				client_id: options.clientId ?? GROK_OAUTH_CLIENT_ID,
				scope: options.scopes ?? GROK_OAUTH_SCOPES,
				referrer: options.referrer ?? GROK_OAUTH_REFERRER,
			}),
			signal,
		}),
		signal,
	)
	if (!response.ok) {
		throw new Error(
			`The Grok device sign-in service refused the request (HTTP ${response.status}).`,
		)
	}
	const body = await parseJson(response, signal)
	const deviceCode = body.device_code
	const userCode = body.user_code
	const verificationUri =
		(typeof body.verification_uri_complete === 'string' && body.verification_uri_complete) ||
		(typeof body.verification_uri === 'string' && body.verification_uri) ||
		''
	const interval = Number(body.interval)
	const expiresIn = Number(body.expires_in)
	if (
		typeof deviceCode !== 'string' ||
		deviceCode.length === 0 ||
		typeof userCode !== 'string' ||
		userCode.length === 0 ||
		verificationUri.length === 0
	) {
		throw new Error('The Grok device sign-in service returned an incomplete response.')
	}
	return {
		deviceCode,
		userCode,
		verificationUri,
		intervalMs: Math.max(1_000, (Number.isFinite(interval) && interval > 0 ? interval : 5) * 1_000),
		expiresInMs: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn * 1_000 : 15 * 60_000,
	}
}

async function delay(ms: number, signal: AbortSignal): Promise<void> {
	let timer: ReturnType<typeof setTimeout> | undefined
	try {
		await withSignal(
			new Promise<void>((resolve) => {
				timer = setTimeout(resolve, ms)
			}),
			signal,
		)
	} finally {
		if (timer !== undefined) clearTimeout(timer)
	}
}

function credentialFromTokens(
	tokens: Record<string, unknown>,
	fallbackScopes: string,
): AgentOAuthCredential | null {
	const accessToken = tokens.access_token
	if (typeof accessToken !== 'string' || accessToken.length === 0) return null
	const refreshToken = tokens.refresh_token
	const expiresIn = Number(tokens.expires_in)
	const scope = typeof tokens.scope === 'string' ? tokens.scope : fallbackScopes
	return {
		accessToken,
		...(typeof refreshToken === 'string' && refreshToken.length > 0 ? { refreshToken } : {}),
		expiresAt:
			Number.isFinite(expiresIn) && expiresIn > 0
				? Date.now() + expiresIn * 1_000
				: Date.now() + 60 * 60_000,
		scopes: scope.split(' ').filter(Boolean),
	}
}

async function complete(
	code: DeviceCodeResponse,
	options: GrokDeviceLoginOptions,
	signal: AbortSignal,
): Promise<GrokDeviceLoginOutcome> {
	const fetchFn = options.fetch ?? globalThis.fetch
	const origin = (options.authOrigin ?? GROK_AUTH_ORIGIN).replace(/\/$/, '')
	const deadlineAt = Date.now() + (options.pollTimeoutMs ?? code.expiresInMs)
	let intervalMs = code.intervalMs
	let tokens: Record<string, unknown> | null = null
	while (Date.now() < deadlineAt) {
		signal.throwIfAborted()
		const response = await withSignal(
			fetchFn(`${origin}/oauth2/token`, {
				method: 'POST',
				headers: {
					'content-type': 'application/x-www-form-urlencoded',
					accept: 'application/json',
				},
				body: formBody({
					grant_type: DEVICE_GRANT,
					client_id: options.clientId ?? GROK_OAUTH_CLIENT_ID,
					device_code: code.deviceCode,
				}),
				signal,
			}),
			signal,
		)
		if (response.ok) {
			tokens = await parseJson(response, signal)
			break
		}
		let errorCode: unknown
		try {
			errorCode = (await parseJson(response, signal)).error
		} catch {
			errorCode = undefined
		}
		if (errorCode === 'authorization_pending') {
			await delay(intervalMs, signal)
			continue
		}
		if (errorCode === 'slow_down') {
			intervalMs = Math.min(intervalMs + 5_000, 30_000)
			await delay(intervalMs, signal)
			continue
		}
		if (errorCode === 'access_denied' || errorCode === 'authorization_denied') {
			return {
				ok: false,
				reason: 'The Grok sign-in was denied. Nothing was stored.',
			}
		}
		if (errorCode === 'expired_token') {
			return {
				ok: false,
				reason: 'The Grok device code expired. Nothing was stored.',
			}
		}
		return {
			ok: false,
			reason: `The Grok device sign-in was refused (HTTP ${response.status}). Nothing was stored.`,
		}
	}
	if (!tokens) {
		return {
			ok: false,
			reason: 'The Grok device code expired. Nothing was stored.',
		}
	}
	const credential = credentialFromTokens(tokens, options.scopes ?? GROK_OAUTH_SCOPES)
	if (!credential?.refreshToken) {
		return {
			ok: false,
			reason: 'The Grok token exchange did not return a refresh grant. Nothing was stored.',
		}
	}
	signal.throwIfAborted()
	try {
		const storedAt = writeStoredGrokCredential(credential, options.home)
		return { ok: true, credential, storedAt }
	} catch (error) {
		return {
			ok: false,
			reason: reportStoreFailure(error, {
				sign: 'grok',
				folder: credentialWorkFolder(credentialsPath(options.home)),
				lead: 'Signed in to Grok',
			}),
		}
	}
}

export async function beginGrokDeviceLogin(
	options: GrokDeviceLoginOptions = {},
): Promise<GrokDeviceLogin> {
	options.signal?.throwIfAborted()
	const owner = new AbortController()
	const signal = options.signal ? AbortSignal.any([options.signal, owner.signal]) : owner.signal
	const origin = (options.authOrigin ?? GROK_AUTH_ORIGIN).replace(/\/$/, '')
	const device = await requestDeviceCode(options.fetch ?? globalThis.fetch, origin, options, signal)
	let completion: Promise<GrokDeviceLoginOutcome> | undefined
	return {
		url: device.verificationUri,
		userCode: device.userCode,
		waitForCompletion: () => {
			completion ??= complete(device, options, signal).catch((error) => {
				if (signal.aborted) {
					return {
						ok: false,
						reason: 'The Grok sign-in was cancelled. Nothing was stored.',
					}
				}
				return {
					ok: false,
					reason: `Could not complete Grok sign-in: ${error instanceof Error ? error.message : String(error)}`,
				}
			})
			return completion
		},
		cancel: () => owner.abort(new Error('The Grok sign-in attempt was cancelled.')),
	}
}
