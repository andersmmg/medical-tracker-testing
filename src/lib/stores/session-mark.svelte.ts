import { browser } from '$app/environment';
import { forgetIdentity, readIdentity } from './identity.ts';

/**
 * Whether this device was signed in. Reads the mark before the first frame, so
 * a cold open shows the app and never a sign-in form for a signed-in person.
 */
class SessionMark {
	signedIn = $state(browser && readIdentity() !== null);
	/** True while the person is leaving and the session has not closed yet. */
	leaving = $state(false);

	/** A sign-in finished: show the app. */
	markIn() {
		this.signedIn = true;
		this.leaving = false;
	}

	/** The session ended by itself: the next open asks for a password. */
	markOut() {
		this.signedIn = false;
		forgetIdentity();
	}

	/**
	 * The person signed out. The screen leaves at once, even when the session's
	 * own sign-out waits for pending writes to upload.
	 */
	leave() {
		this.signedIn = false;
		this.leaving = true;
		forgetIdentity();
	}

	/** A new session on this device starts from the sign-in screen. */
	reset() {
		this.signedIn = false;
		this.leaving = false;
	}
}

export const sessionMark = new SessionMark();
