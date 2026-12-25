import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'

import { removeTempDir } from '../../__fixtures__/temp-dir.js'
import { readStoredGrokCredential } from './credential-store.js'
import {
	GROK_OAUTH_CLIENT_ID,
	GROK_OAUTH_SCOPES,
	beginGrokDeviceLogin,
} from './grok-device-login.js'

const roots: string[] = []
afterEach(() => {
	for (const root of roots.splice(0)) removeTempDir(root)
})

it('completes the RFC 8628 device flow and stores the Namzu-owned credential', async () => {
	const home = mkdtempSync(join(tmpdir(), 'namzu-grok-device-'))
	roots.push(home)
	const fetchFn = vi
		.fn<typeof fetch>()
		.mockResolvedValueOnce(
			new Response(
				JSON.stringify({
					device_code: 'device-1',
					user_code: 'ABCD-EFGH',
					verification_uri: 'https://auth.example.test/device',
					verification_uri_complete: 'https://auth.example.test/device?user_code=ABCD-EFGH',
					interval: 1,
					expires_in: 600,
				}),
				{ status: 200, headers: { 'content-type': 'application/json' } },
			),
		)
		.mockResolvedValueOnce(
			new Response(JSON.stringify({ error: 'authorization_pending' }), { status: 400 }),
		)
		.mockResolvedValueOnce(
			new Response(
				JSON.stringify({
					access_token: 'grok-access',
					refresh_token: 'grok-refresh',
					expires_in: 3600,
					scope: GROK_OAUTH_SCOPES,
				}),
				{ status: 200, headers: { 'content-type': 'application/json' } },
			),
		)

	const login = await beginGrokDeviceLogin({
		home,
		fetch: fetchFn,
		authOrigin: 'https://auth.example.test',
		pollTimeoutMs: 5_000,
	})
	expect(login.url).toBe('https://auth.example.test/device?user_code=ABCD-EFGH')
	expect(login.userCode).toBe('ABCD-EFGH')
	const outcome = await login.waitForCompletion()
	expect(outcome.ok).toBe(true)
	expect(readStoredGrokCredential(home)).toMatchObject({
		accessToken: 'grok-access',
		refreshToken: 'grok-refresh',
	})

	expect(fetchFn.mock.calls[0]?.[0]).toBe('https://auth.example.test/oauth2/device/code')
	expect(String(fetchFn.mock.calls[0]?.[1]?.body)).toContain(`client_id=${GROK_OAUTH_CLIENT_ID}`)
	expect(String(fetchFn.mock.calls[0]?.[1]?.body)).toContain('scope=')
	expect(String(fetchFn.mock.calls[0]?.[1]?.body)).toContain('referrer=namzu')
	expect(fetchFn.mock.calls[0]?.[1]?.headers).toMatchObject({
		'content-type': 'application/x-www-form-urlencoded',
	})
	expect(String(fetchFn.mock.calls[2]?.[1]?.body)).toContain(
		'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code',
	)
})

it('stores nothing when the token exchange returns no refresh grant', async () => {
	const home = mkdtempSync(join(tmpdir(), 'namzu-grok-device-bad-'))
	roots.push(home)
	const fetchFn = vi
		.fn<typeof fetch>()
		.mockResolvedValueOnce(
			new Response(
				JSON.stringify({
					device_code: 'device-1',
					user_code: 'CODE',
					verification_uri: 'https://auth.example.test/device',
					interval: 1,
					expires_in: 30,
				}),
				{ status: 200 },
			),
		)
		.mockResolvedValueOnce(
			new Response(JSON.stringify({ access_token: 'only-access', expires_in: 3600 }), {
				status: 200,
			}),
		)
	const login = await beginGrokDeviceLogin({
		home,
		fetch: fetchFn,
		authOrigin: 'https://auth.example.test',
	})
	expect(await login.waitForCompletion()).toMatchObject({ ok: false })
	expect(readStoredGrokCredential(home)).toBeNull()
})

it('stores nothing when the initial device-code request is aborted', async () => {
	const home = mkdtempSync(join(tmpdir(), 'namzu-grok-device-abort-'))
	roots.push(home)
	let resolveHeld: (value: Response) => void = () => {}
	const held = new Promise<Response>((resolve) => {
		resolveHeld = resolve
	})
	const fetchFn = vi.fn<typeof fetch>().mockImplementation(() => held)
	const owner = new AbortController()
	const pending = beginGrokDeviceLogin({
		home,
		fetch: fetchFn,
		authOrigin: 'https://auth.example.test',
		signal: owner.signal,
	})
	owner.abort(new Error('login replaced'))
	resolveHeld(
		new Response(
			JSON.stringify({
				device_code: 'device-1',
				user_code: 'CODE',
				verification_uri: 'https://auth.example.test/device',
				interval: 1,
				expires_in: 30,
			}),
			{ status: 200 },
		),
	)
	await expect(pending).rejects.toThrow()
	expect(readStoredGrokCredential(home)).toBeNull()
})

it('cancels a pending poll without leaving its delay timer alive', async () => {
	vi.useFakeTimers()
	try {
		const home = mkdtempSync(join(tmpdir(), 'namzu-grok-device-cancel-'))
		roots.push(home)
		const fetchFn = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				new Response(
					JSON.stringify({
						device_code: 'device-1',
						user_code: 'CODE',
						verification_uri: 'https://auth.example.test/device',
						interval: 60,
						expires_in: 600,
					}),
					{ status: 200 },
				),
			)
			.mockResolvedValue(
				new Response(JSON.stringify({ error: 'authorization_pending' }), { status: 400 }),
			)
		const login = await beginGrokDeviceLogin({
			home,
			fetch: fetchFn,
			authOrigin: 'https://auth.example.test',
		})
		const completion = login.waitForCompletion()
		await vi.advanceTimersByTimeAsync(0)
		expect(fetchFn).toHaveBeenCalledTimes(2)
		expect(vi.getTimerCount()).toBe(1)

		login.cancel()
		await expect(completion).resolves.toMatchObject({
			ok: false,
			reason: expect.stringMatching(/cancelled/),
		})
		expect(vi.getTimerCount()).toBe(0)
		expect(readStoredGrokCredential(home)).toBeNull()
	} finally {
		vi.useRealTimers()
	}
})
