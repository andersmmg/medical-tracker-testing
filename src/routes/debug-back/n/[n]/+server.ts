import { debugBackPage } from '$lib/debug-back-page.ts';

/**
 * The same plain page on its own path, for the mode that puts a different URL
 * on every entry. The path is only a label; the page reads no data from it.
 */
export function GET() {
	return new Response(debugBackPage('urls'), {
		headers: {
			'content-type': 'text/html; charset=utf-8',
			'cache-control': 'no-store'
		}
	});
}
