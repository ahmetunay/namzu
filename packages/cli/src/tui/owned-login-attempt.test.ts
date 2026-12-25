import { describe, expect, it } from 'vitest'

import { createOwnedLoginAttempt } from './owned-login-attempt.js'

describe('createOwnedLoginAttempt', () => {
	it('aborts the initial request before a protocol handle exists', () => {
		const attempt = createOwnedLoginAttempt()
		expect(attempt.isCurrent()).toBe(true)
		attempt.cancel()
		expect(attempt.signal.aborted).toBe(true)
		expect(attempt.isCurrent()).toBe(false)
	})

	it('treats a parent abort as the attempt no longer being current', () => {
		const parent = new AbortController()
		const attempt = createOwnedLoginAttempt(parent.signal)
		parent.abort()
		expect(attempt.isCurrent()).toBe(false)
	})
})
