/**
 * A plain page for the back test: no app code, no router, no shell. It only
 * pushes plain history entries on its own URL, so a swipe here shows whether
 * the browser or the app decides that a back closes the app.
 */
const HTML = `<!doctype html>
<html lang="en">
	<head>
		<meta charset="utf-8" />
		<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
		<meta name="color-scheme" content="light dark" />
		<title>Back test</title>
		<style>
			body {
				margin: 0;
				padding: 24px 20px 40px;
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
				margin: 0 0 8px;
				font-size: 18px;
			}
			p {
				margin: 0 0 12px;
				max-width: 34rem;
			}
			.note {
				color: #6b7370;
				font-size: 13px;
			}
			.num {
				margin: 24px 0 4px;
				font-size: 88px;
				font-weight: 600;
				line-height: 1;
				font-variant-numeric: tabular-nums;
			}
			dl {
				margin: 16px 0 20px;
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
				margin: 20px 0 0;
				padding-left: 20px;
				font-size: 13px;
				font-variant-numeric: tabular-nums;
			}
		</style>
	</head>
	<body>
		<h1>Back test, no app navigation</h1>
		<p class="note">This page is not the app. It only pushes plain history entries on this same URL.</p>
		<div class="num" id="num">-</div>
		<dl>
			<dt>Entry index</dt><dd id="index">-</dd>
			<dt>Entries</dt><dd id="count">-</dd>
			<dt>history.length</dt><dd id="length">-</dd>
			<dt>canGoBack</dt><dd id="can">-</dd>
			<dt>Marker</dt><dd id="state">-</dd>
		</dl>
		<p>Swipe back once from the left edge. The number should drop by one and this page should stay. If the app closes instead, the browser did it.</p>
		<button id="push" type="button">Push one entry</button>
		<ol id="events"></ol>
		<script>
			var started = new Date();
			var num = document.getElementById('num');
			var indexOut = document.getElementById('index');
			var countOut = document.getElementById('count');
			var lengthOut = document.getElementById('length');
			var canOut = document.getElementById('can');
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
				num.textContent = index === null ? (mark === null ? '?' : mark) : index;
				indexOut.textContent = index === null ? 'not available' : index;
				countOut.textContent = count === null ? 'not available' : count;
				lengthOut.textContent = history.length;
				canOut.textContent = can === null ? 'not available' : can ? '1' : '0';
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

			function push() {
				var next = (marker() || 0) + 1;
				history.pushState({ mtTest: next, at: Date.now() }, '', '');
			}

			// Five plain entries on top of the loaded page, then one per tap.
			if (marker() === null) {
				for (var i = 1; i <= 5; i += 1) push();
			}
			show('load (' + Math.round((Date.now() - started.getTime()) / 1000) + 's)');
			window.addEventListener('popstate', function () {
				show('popstate');
			});
			document.getElementById('push').addEventListener('click', function () {
				push();
				show('push');
			});
		</script>
	</body>
</html>
`;

export function GET() {
	return new Response(HTML, {
		headers: {
			'content-type': 'text/html; charset=utf-8',
			'cache-control': 'no-store'
		}
	});
}
