/**
 * One in-flight sign-in, abortable before the protocol handle exists.
 *
 * Device-code login spends a network round trip before it can return a handle
 * `cancel()` can reach. If a later `/login` or an unmount happens during that
 * round trip, the abandoned attempt must not open a browser or store a
 * credential. The owner registers this attempt first and checks it is still
 * current after the request returns.
 */

export interface OwnedLoginAttempt {
	readonly signal: AbortSignal
	isCurrent(): boolean
	cancel(): void
}

export function createOwnedLoginAttempt(parent?: AbortSignal): OwnedLoginAttempt {
	const owner = new AbortController()
	const signal = parent ? AbortSignal.any([parent, owner.signal]) : owner.signal
	return {
		signal,
		isCurrent: () => !signal.aborted,
		cancel: () => owner.abort(new Error('The sign-in attempt was cancelled.')),
	}
}
