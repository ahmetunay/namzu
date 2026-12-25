import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { removeTempDir } from '../../__fixtures__/temp-dir.js'
import {
	clearStoredGrokCredential,
	readStoredGrokCredential,
	writeStoredGrokCredential,
} from './credential-store.js'
import { ensureFreshStoredGrokCredential } from './grok-oauth.js'
import { CredentialRefreshRejectedError, CredentialWithdrawnError } from './oauth.js'

const roots: string[] = []

afterEach(() => {
	for (const root of roots.splice(0)) removeTempDir(root)
})

function home(): string {
	const root = mkdtempSync(join(tmpdir(), 'namzu-grok-refresh-'))
	roots.push(root)
	return root
}

function deferred<T>() {
	let resolve: (value: T) => void = () => {}
	const promise = new Promise<T>((settle) => {
		resolve = settle
	})
	return { promise, resolve }
}

describe('stored Grok refresh', () => {
	it('publishes a rotated refresh grant and keeps the previous one when none is returned', async () => {
		const root = home()
		const now = Date.now()
		writeStoredGrokCredential(
			{
				accessToken: 'access-before',
				refreshToken: 'refresh-before',
				expiresAt: now - 1,
			},
			root,
		)
		const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
			new Response(JSON.stringify({ access_token: 'access-after', expires_in: 3600 }), {
				status: 200,
			}),
		)

		const result = await ensureFreshStoredGrokCredential(undefined, {
			home: root,
			fetch: fetchFn,
			authOrigin: 'https://auth.example.test/',
			now,
		})

		expect(fetchFn).toHaveBeenCalledTimes(1)
		expect(fetchFn.mock.calls[0]?.[0]).toBe('https://auth.example.test/oauth2/token')
		expect(String(fetchFn.mock.calls[0]?.[1]?.body)).toContain('grant_type=refresh_token')
		expect(String(fetchFn.mock.calls[0]?.[1]?.body)).toContain('refresh_token=refresh-before')
		expect(result).toMatchObject({
			accessToken: 'access-after',
			refreshToken: 'refresh-before',
		})
		expect(readStoredGrokCredential(root)).toEqual(result)
	})

	it('saves a rotated refresh token when the authorization server returns one', async () => {
		const root = home()
		const now = Date.now()
		writeStoredGrokCredential(
			{
				accessToken: 'access-before',
				refreshToken: 'refresh-before',
				expiresAt: now - 1,
			},
			root,
		)
		const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
			new Response(
				JSON.stringify({
					access_token: 'access-after',
					refresh_token: 'refresh-after',
					expires_in: 3600,
				}),
				{ status: 200 },
			),
		)
		const result = await ensureFreshStoredGrokCredential(undefined, {
			home: root,
			fetch: fetchFn,
			now,
		})
		expect(result.refreshToken).toBe('refresh-after')
	})

	it('shares one in-flight refresh across concurrent callers', async () => {
		const root = home()
		const now = Date.now()
		writeStoredGrokCredential(
			{
				accessToken: 'access-before',
				refreshToken: 'refresh-before',
				expiresAt: now - 1,
			},
			root,
		)
		const held = deferred<Response>()
		const fetchFn = vi.fn<typeof fetch>().mockImplementation(() => held.promise)
		const first = ensureFreshStoredGrokCredential(undefined, { home: root, fetch: fetchFn, now })
		const second = ensureFreshStoredGrokCredential(undefined, { home: root, fetch: fetchFn, now })
		held.resolve(
			new Response(
				JSON.stringify({
					access_token: 'access-after',
					refresh_token: 'refresh-after',
					expires_in: 3600,
				}),
				{ status: 200 },
			),
		)
		const [left, right] = await Promise.all([first, second])
		expect(left.accessToken).toBe('access-after')
		expect(right.accessToken).toBe('access-after')
		expect(fetchFn).toHaveBeenCalledTimes(1)
	})

	it('does not overwrite a newer credential that wins while the network request is pending', async () => {
		const root = home()
		const now = Date.now()
		writeStoredGrokCredential(
			{
				accessToken: 'access-original',
				refreshToken: 'refresh-original',
				expiresAt: now - 1,
			},
			root,
		)
		const winner = {
			accessToken: 'access-winner',
			refreshToken: 'refresh-winner',
			expiresAt: now + 60 * 60_000,
		}
		const held = deferred<Response>()
		const pending = ensureFreshStoredGrokCredential(undefined, {
			home: root,
			fetch: () => held.promise,
			now,
		})
		writeStoredGrokCredential(winner, root)
		held.resolve(
			new Response(
				JSON.stringify({
					access_token: 'access-from-stale-request',
					refresh_token: 'refresh-from-stale-request',
					expires_in: 3600,
				}),
				{ status: 200 },
			),
		)
		await expect(pending).resolves.toEqual(winner)
		expect(readStoredGrokCredential(root)).toEqual(winner)
	})

	it('treats a refused grant as a dead credential', async () => {
		const root = home()
		const now = Date.now()
		writeStoredGrokCredential(
			{
				accessToken: 'access-before',
				refreshToken: 'refresh-before',
				expiresAt: now - 1,
			},
			root,
		)
		const fetchFn = vi
			.fn<typeof fetch>()
			.mockResolvedValue(new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }))
		await expect(
			ensureFreshStoredGrokCredential(undefined, { home: root, fetch: fetchFn, now }),
		).rejects.toBeInstanceOf(CredentialRefreshRejectedError)
	})

	it('lets a second waiter finish when the first caller cancels', async () => {
		const root = home()
		const now = Date.now()
		writeStoredGrokCredential(
			{
				accessToken: 'access-before',
				refreshToken: 'refresh-before',
				expiresAt: now - 1,
			},
			root,
		)
		const held = deferred<Response>()
		const fetchFn = vi.fn<typeof fetch>().mockImplementation(() => held.promise)
		const firstAbort = new AbortController()
		const secondAbort = new AbortController()
		const first = ensureFreshStoredGrokCredential(firstAbort.signal, {
			home: root,
			fetch: fetchFn,
			now,
		})
		const second = ensureFreshStoredGrokCredential(secondAbort.signal, {
			home: root,
			fetch: fetchFn,
			now,
		})
		firstAbort.abort(new Error('catalogue deadline'))
		await expect(first).rejects.toThrow('catalogue deadline')
		held.resolve(
			new Response(
				JSON.stringify({
					access_token: 'access-after',
					refresh_token: 'refresh-after',
					expires_in: 3600,
				}),
				{ status: 200 },
			),
		)
		await expect(second).resolves.toMatchObject({ accessToken: 'access-after' })
		expect(secondAbort.signal.aborted).toBe(false)
		expect(fetchFn).toHaveBeenCalledTimes(1)
		expect(readStoredGrokCredential(root)?.accessToken).toBe('access-after')
	})

	it('treats logout during refresh as credential withdrawal', async () => {
		const root = home()
		const now = Date.now()
		writeStoredGrokCredential(
			{
				accessToken: 'access-before',
				refreshToken: 'refresh-before',
				expiresAt: now - 1,
			},
			root,
		)
		const held = deferred<Response>()
		const pending = ensureFreshStoredGrokCredential(undefined, {
			home: root,
			fetch: () => held.promise,
			now,
		})
		clearStoredGrokCredential(root)
		held.resolve(
			new Response(
				JSON.stringify({
					access_token: 'access-after',
					refresh_token: 'refresh-after',
					expires_in: 3600,
				}),
				{ status: 200 },
			),
		)
		await expect(pending).rejects.toBeInstanceOf(CredentialWithdrawnError)
		expect(readStoredGrokCredential(root)).toBeNull()
	})
})
