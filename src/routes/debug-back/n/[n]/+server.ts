import { debugBackPage, type BackMode } from '$lib/debug-back-page.ts';

/**
 * The same plain page on its own path, for the modes that put a different URL
 * on every entry. The path is only a label; the page reads no data from it.
 */
export function GET({ url }: { url: URL }) {
	const mode: BackMode = url.searchParams.get('mode') === 'both' ? 'both' : 'urls';
	return new Response(debugBackPage(mode), {
		headers: {
			'content-type': 'text/html; charset=utf-8',
			'cache-control': 'no-store'
		}
	});
}
