/**
 * The plain test page for the back test. No app code, no router, no shell.
 *
 * Four modes, one variable each:
 * - same: five plain entries on one URL, the baseline that held on the phone.
 * - urls: five entries on five different paths, to test URL-changing entries.
 * - write: five entries on one URL, then a replace and a push after each back,
 *   to test the writes the app makes after a back.
 * - both: both together, as the app did before this build.
 */
export type BackMode = 'same' | 'urls' | 'write' | 'both';

const TITLES: Record<BackMode, string> = {
	same: 'Same URL',
	urls: 'Different URLs',
	write: 'Write after back',
	both: 'Different URLs + write'
};

const NOTES: Record<BackMode, string> = {
	same: 'Five plain entries on this one URL. Nothing else happens on a back.',
	urls: 'Five plain entries, each with its own path. Nothing else happens on a back.',
	write: 'Five plain entries on this one URL. After each back it replaces and then pushes one entry, as the app does.',
	both: 'Five plain entries on five paths. After each back it replaces and then pushes one entry, on its own URL. This is what the app did before this build.'
};

const HINTS: Record<BackMode, string> = {
	same: 'Swipe back three times. The number should drop by one each time and the page should stay.',
	urls: 'Swipe back three times. The number should drop by one each time and the page should stay.',
	write: 'Swipe back three times. The number comes back up after each swipe, because this mode pushes an entry again. Watch whether the app closes.',
	both: 'Swipe back three times. The number moves on each swipe. Watch whether the app closes.'
};

export function debugBackPage(mode: BackMode): string {
	return `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
		<meta name="color-scheme" content="light dark" />
		<title>Back test, ${TITLES[mode]}</title>
		<style>
			body {
				margin: 0;
				padding: 20px 20px 40px;
				font: 16px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif;
				background: #f7f7f5;
				color: #1a1d1c;
			}
			@media (prefers-color-scheme: dark) {
				body {
					background: #121413;
					color: #f2f4f3;
				}
			}
			h1 {
				margin: 0 0 6px;
				font-size: 18px;
			}
			h2 {
				margin: 0 0 4px;
				font-size: 15px;
			}
			p {
				margin: 0 0 10px;
				max-width: 34rem;
			}
			.note {
				color: #6b7370;
				font-size: 13px;
			}
			nav {
				display: grid;
				gap: 8px;
				margin: 16px 0 20px;
			}
			nav a {
				display: flex;
				align-items: center;
				justify-content: space-between;
				min-height: 48px;
				padding: 0 14px;
				border: 1px solid #d5d8d6;
				border-radius: 12px;
				color: inherit;
				text-decoration: none;
				font-size: 15px;
				font-weight: 600;
			}
			@media (prefers-color-scheme: dark) {
				nav a {
					border-color: #333937;
				}
			}
			nav a[aria-current='page'] {
				background: #2f7d75;
				border-color: #2f7d75;
				color: #fff;
			}
			nav a[aria-current='page'] span {
				color: #fff;
			}
			nav span {
				font-size: 12px;
				font-weight: 400;
				color: #6b7370;
			}
			.num {
				margin: 20px 0 4px;
				font-size: 88px;
				font-weight: 600;
				line-height: 1;
				font-variant-numeric: tabular-nums;
			}
			dl {
				margin: 14px 0 18px;
				display: grid;
				grid-template-columns: auto minmax(0, 1fr);
				gap: 6px 16px;
				font-size: 14px;
			}
			dt {
				color: #6b7370;
			}
			dd {
				margin: 0;
				font-variant-numeric: tabular-nums;
				overflow-wrap: anywhere;
			}
			button {
				width: 100%;
				max-width: 22rem;
				min-height: 48px;
				border: 0;
				border-radius: 12px;
				background: #2f7d75;
				color: #fff;
				font: inherit;
				font-weight: 600;
			}
			ol {
				margin: 18px 0 0;
				padding-left: 20px;
				font-size: 13px;
				font-variant-numeric: tabular-nums;
			}
		</style>
	</head>
	<body data-mode="${mode}">
		<h1>Back test</h1>
		<p class="note">This page is not the app. Pick a mode, then swipe back three times.</p>

		<nav>
			<a href="/debug-back" ${mode === 'same' ? 'aria-current="page"' : ''}>
				Same URL <span>baseline</span>
			</a>
			<a href="/debug-back/n/0" ${mode === 'urls' ? 'aria-current="page"' : ''}>
				Different URLs <span>path per entry</span>
			</a>
			<a href="/debug-back?mode=write" ${mode === 'write' ? 'aria-current="page"' : ''}>
				Write after back <span>replace then push</span>
			</a>
			<a href="/debug-back/n/0?mode=both" ${mode === 'both' ? 'aria-current="page"' : ''}>
				Different URLs + write <span>both, as the app did</span>
			</a>
		</nav>

		<h2>Mode: ${TITLES[mode]}</h2>
		<p>${NOTES[mode]}</p>

		<div class="num" id="num">-</div>
		<dl>
			<dt>Entry index</dt><dd id="index">-</dd>
			<dt>Entries</dt><dd id="count">-</dd>
			<dt>history.length</dt><dd id="length">-</dd>
			<dt>canGoBack</dt><dd id="can">-</dd>
			<dt>Path</dt><dd id="path">-</dd>
			<dt>Marker</dt><dd id="state">-</dd>
		</dl>
		<p>${HINTS[mode]}</p>
		<p class="note">Swipe from the left edge, then try the system back button. If the app closes, the browser did it.</p>
		<button id="push" type="button">Push one entry</button>
		<ol id="events"></ol>
		<script>
			var mode = document.body.dataset.mode || 'same';
			var started = Date.now();
			var num = document.getElementById('num');
			var indexOut = document.getElementById('index');
			var countOut = document.getElementById('count');
			var lengthOut = document.getElementById('length');
			var canOut = document.getElementById('can');
			var pathOut = document.getElementById('path');
			var stateOut = document.getElementById('state');
			var events = document.getElementById('events');

			function marker() {
				var value = history.state && history.state.mtTest;
				return typeof value === 'number' ? value : null;
			}

			function show(where) {
				var nav = window.navigation;
				var index = nav && nav.currentEntry ? nav.currentEntry.index : null;
				var count = nav && nav.entries ? nav.entries().length : null;
				var can = nav ? nav.canGoBack : null;
				var mark = marker();
				num.textContent = index === null ? '?' : index;
				indexOut.textContent = index === null ? 'not available' : index;
				countOut.textContent = count === null ? 'not available' : count;
				lengthOut.textContent = history.length;
				canOut.textContent = can === null ? 'not available' : can ? '1' : '0';
				pathOut.textContent = location.pathname + location.search;
				stateOut.textContent = mark === null ? 'none' : mark;
				var at = new Date();
				var time = [at.getHours(), at.getMinutes(), at.getSeconds()]
					.map(function (part) {
						return String(part).padStart(2, '0');
					})
					.join(':');
				var row = document.createElement('li');
				row.textContent = time + '  ' + where + '  index ' + index + '  marker ' + mark;
				events.prepend(row);
			}

			function stateFor(n) {
				return { mtTest: n, at: Date.now() };
			}

			function push(n) {
				var url = mode === 'urls' || mode === 'both' ? '/debug-back/n/' + n : '';
				history.pushState(stateFor(n), '', url);
			}

			// Five plain entries on top of the loaded page.
			if (marker() === null) {
				for (var i = 1; i <= 5; i += 1) push(i);
			}
			show('load');

			window.addEventListener('popstate', function () {
				show('popstate');
				if (mode !== 'write' && mode !== 'both') return;
				var mark = marker();
				var n = mark === null ? 0 : mark;
				// The app's own replace: the screen the back left to, on its own path.
				history.replaceState(stateFor(n), '', mode === 'both' ? '/debug-back/n/' + Math.max(0, n) : '');
				show('replace');
				setTimeout(function () {
					// Then one entry above it, on the URL the screen now has.
					history.pushState(
						stateFor(n + 10),
						'',
						mode === 'both' ? location.pathname : ''
					);
					show('push after 20ms');
				}, 20);
			});

			document.getElementById('push').addEventListener('click', function () {
				push((marker() === null ? 0 : marker()) + 1);
				show('push');
			});
			show('ready ' + Math.round((Date.now() - started.getTime()) / 1000) + 's');
		</script>
	</body>
</html>
`;
}
