/** Refresh for a Grok subscription credential owned by Namzu's credential store. */

import { readStoredGrokCredential, replaceStoredGrokCredential } from '../credentials/index.js'
import { sameCredential } from './credential-store.js'
import { GROK_AUTH_ORIGIN, GROK_OAUTH_CLIENT_ID } from './grok-device-login.js'
import type { AgentOAuthCredential } from './keychain.js'
import {
	CredentialPublicationError,
	CredentialRefreshRejectedError,
	CredentialWithdrawnError,
} from './oauth.js'

const REFRESH_WINDOW_MS = 5 * 60_000

export interface StoredGrokRefreshOptions {
	readonly home?: string
	readonly fetch?: typeof fetch
	readonly authOrigin?: string
	readonly now?: number
	readonly clientId?: string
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

/** True when `credential` should be refreshed before use. */
export function grokCredentialIsDue(
	credential: { readonly expiresAt?: number },
	now: number = Date.now(),
): boolean {
	return credential.expiresAt !== undefined && credential.expiresAt - now <= REFRESH_WINDOW_MS
}

export async function requestGrokRefresh(
	current: AgentOAuthCredential,
	signal: AbortSignal | undefined,
	options: Pick<StoredGrokRefreshOptions, 'fetch' | 'authOrigin' | 'clientId'> = {},
): Promise<AgentOAuthCredential> {
	if (!current.refreshToken) {
		throw new CredentialWithdrawnError(
			'The Grok subscription expired without a refresh grant. Sign in again.',
		)
	}
	const deadline = AbortSignal.timeout(30_000)
	const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline
	let response: Response
	try {
		response = await withSignal(
			(options.fetch ?? globalThis.fetch)(
				`${(options.authOrigin ?? GROK_AUTH_ORIGIN).replace(/\/$/, '')}/oauth2/token`,
				{
					method: 'POST',
					headers: {
						'content-type': 'application/x-www-form-urlencoded',
						accept: 'application/json',
					},
					body: new URLSearchParams({
						grant_type: 'refresh_token',
						client_id: options.clientId ?? GROK_OAUTH_CLIENT_ID,
						refresh_token: current.refreshToken,
					}).toString(),
					signal: requestSignal,
				},
			),
			requestSignal,
		)
	} catch {
		signal?.throwIfAborted()
		throw new CredentialPublicationError()
	}
	signal?.throwIfAborted()
	if (!response.ok) {
		if (response.status === 400 || response.status === 401) {
			const failure = await refreshResponseBody(response, requestSignal, signal)
			const code = asRecord(failure?.error)?.code ?? failure?.error
			if (code === 'invalid_grant' || code === 'refresh_token_reused') {
				throw new CredentialRefreshRejectedError()
			}
		}
		throw new CredentialWithdrawnError(
			`The Grok subscription could not be refreshed (HTTP ${response.status}). Sign in again.`,
		)
	}
	const body = await refreshResponseBody(response, requestSignal, signal)
	if (!body) {
		throw new CredentialWithdrawnError(
			'The Grok refresh service returned an invalid credential. Sign in again.',
		)
	}
	const accessToken = body.access_token
	if (typeof accessToken !== 'string' || accessToken.length === 0) {
		throw new CredentialWithdrawnError(
			'The Grok refresh service returned an invalid credential. Sign in again.',
		)
	}
	const refreshToken = body.refresh_token
	const expiresIn = Number(body.expires_in)
	return {
		accessToken,
		refreshToken:
			typeof refreshToken === 'string' && refreshToken.length > 0
				? refreshToken
				: current.refreshToken,
		expiresAt:
			Number.isFinite(expiresIn) && expiresIn > 0
				? Date.now() + expiresIn * 1_000
				: Date.now() + 60 * 60_000,
		scopes: typeof body.scope === 'string' ? body.scope.split(' ').filter(Boolean) : current.scopes,
	}
}

async function refreshResponseBody(
	response: Response,
	requestSignal: AbortSignal,
	signal?: AbortSignal,
): Promise<Record<string, unknown> | null> {
	try {
		const body = await withSignal(response.json(), requestSignal)
		signal?.throwIfAborted()
		return asRecord(body)
	} catch {
		signal?.throwIfAborted()
		return null
	}
}

const inFlight = new Map<string, Promise<AgentOAuthCredential>>()

async function waitForShared<T>(operation: Promise<T>, signal?: AbortSignal): Promise<T> {
	if (!signal) return operation
	return withSignal(operation, signal)
}

export async function ensureFreshStoredGrokCredential(
	signal?: AbortSignal,
	options: StoredGrokRefreshOptions = {},
): Promise<AgentOAuthCredential> {
	signal?.throwIfAborted()
	const key = options.home ?? ''
	let running = inFlight.get(key)
	if (!running) {
		// The shared refresh outlives any one waiter. A catalogue deadline that
		// cancels the first caller must not abort a turn that joined the same
		// refresh, and a rotated grant still has to be published.
		running = renewStoredGrokCredential(undefined, options).finally(() => {
			if (inFlight.get(key) === running) inFlight.delete(key)
		})
		void running.catch(() => {})
		inFlight.set(key, running)
	}
	return waitForShared(running, signal)
}

async function renewStoredGrokCredential(
	signal: AbortSignal | undefined,
	options: StoredGrokRefreshOptions,
): Promise<AgentOAuthCredential> {
	let current = readStoredGrokCredential(options.home)
	if (!current) {
		throw new CredentialWithdrawnError(
			'The Grok subscription Namzu stored was removed. Sign in again or choose another provider.',
		)
	}
	let refreshed: AgentOAuthCredential
	for (let attempt = 0; ; attempt++) {
		if (!grokCredentialIsDue(current, options.now)) return current
		try {
			refreshed = await requestGrokRefresh(current, signal, options)
		} catch (error) {
			if (!(error instanceof CredentialRefreshRejectedError)) throw error
			signal?.throwIfAborted()
			const latest = readStoredGrokCredential(options.home)
			if (!latest || sameCredential(latest, current)) throw error
			if (!grokCredentialIsDue(latest, options.now)) return latest
			if (attempt === 1 || !latest.refreshToken || latest.refreshToken === current.refreshToken) {
				throw error
			}
			current = latest
			continue
		}
		break
	}
	signal?.throwIfAborted()
	let result: ReturnType<typeof replaceStoredGrokCredential>
	try {
		result = replaceStoredGrokCredential(current, refreshed, options.home)
	} catch (error) {
		throw new CredentialPublicationError({ cause: error })
	}
	if (!result.replaced) {
		if (!result.current) throw new CredentialWithdrawnError()
		return result.current
	}
	return refreshed
}
