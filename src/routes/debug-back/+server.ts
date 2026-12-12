import { debugBackPage, type BackMode } from '$lib/debug-back-page.ts';

function page(mode: BackMode) {
	return new Response(debugBackPage(mode), {
		headers: {
			'content-type': 'text/html; charset=utf-8',
			'cache-control': 'no-store'
		}
	});
}

/** The plain test page: `?mode=write` for the write mode, otherwise same URL. */
export function GET({ url }: { url: URL }) {
	const mode = url.searchParams.get('mode');
	return page(mode === 'write' ? 'write' : 'same');
}
