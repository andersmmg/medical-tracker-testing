<script lang="ts">
	let {
		name,
		size = 22,
		filled = false,
		class: className = ''
	}: { name: string; size?: number; filled?: boolean; class?: string } = $props();

	// A larger icon keeps the same visual weight as the 22 px tab icons.
	const strokeWidth = $derived(size >= 26 ? 1.9 : 1.7);
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={strokeWidth}
	stroke-linecap="round"
	stroke-linejoin="round"
	class={className}
	aria-hidden="true"
>
	{#if name === 'home'}
		<path d="M3 10.6 12 3l9 7.6V20a1 1 0 0 1-1 1h-5v-6.5H9V21H4a1 1 0 0 1-1-1z" />
	{:else if name === 'visits' || name === 'calendar'}
		<rect x="4" y="5.5" width="16" height="14.5" rx="3" />
		<path d="M8.5 3.5v3M15.5 3.5v3M4 10h16" />
		<circle cx="12" cy="15" r="1.15" fill="currentColor" stroke="none" />
	{:else if name === 'meds'}
		<rect x="2.8" y="8.2" width="18.4" height="7.6" rx="3.8" transform="rotate(-40 12 12)" />
		<path d="M8.2 15.8 15.8 8.2" />
	{:else if name === 'concerns'}
		<path
			d="M12 20s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 3c0 4.8-7.5 9.4-7.5 9.4z"
			fill={filled ? 'currentColor' : 'none'}
		/>
	{:else if name === 'pharmacies'}
		<rect x="4" y="7" width="16" height="13" rx="2.5" />
		<path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
		<path d="M12 11v5M9.5 13.5h5" />
	{:else if name === 'doctors'}
		<circle cx="12" cy="8" r="3.6" />
		<path d="M4.8 20.5a7.2 7.2 0 0 1 14.4 0" />
	{:else if name === 'chart'}
		<path d="M4.5 20.5h15" />
		<path d="M8 20.5V13M12 20.5V7.5M16 20.5v-4" />
	{:else if name === 'plus'}
		<path d="M12 5v14M5 12h14" />
	{:else if name === 'settings'}
		<path d="M4 7h10M18 7h2M4 12h3M11 12h9M4 17h10M18 17h2" />
		<circle cx="16" cy="7" r="2" />
		<circle cx="9" cy="12" r="2" />
		<circle cx="16" cy="17" r="2" />
	{:else if name === 'chevron-down'}
		<path d="M6 9.5 12 15l6-5.5" />
	{:else if name === 'chevron-right'}
		<path d="M9.5 6 15 12l-5.5 6" />
	{:else if name === 'check'}
		<path d="M4.5 12.5 9 17 19.5 6.5" />
	{:else if name === 'users'}
		<circle cx="9" cy="8" r="3.2" />
		<path d="M3 19.5a6 6 0 0 1 12 0" />
		<path d="M16 5.5a3.2 3.2 0 0 1 0 6M17.5 14.4a5.6 5.6 0 0 1 3.5 5.1" />
	{:else if name === 'key'}
		<circle cx="8" cy="8" r="4" />
		<path d="m11 11 8.5 8.5M16 16l2-2M18.5 18.5l2-2" />
	{:else if name === 'logout'}
		<path d="M14 4H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h8" />
		<path d="M17 8.5 20.5 12 17 15.5M10 12h10" />
	{:else if name === 'shield'}
		<path d="M12 3.2 19 6v6c0 4.2-3 7.4-7 8.8-4-1.4-7-4.6-7-8.8V6z" />
		<path d="m9 12 2.2 2.2L15.5 10" />
	{:else if name === 'copy'}
		<rect x="9" y="9" width="11" height="11" rx="2" />
		<path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" />
	{:else if name === 'refresh'}
		<path d="M20 12a8 8 0 1 1-2.6-5.9" />
		<path d="M20 4v4.5h-4.5" />
	{:else if name === 'back'}
		<path d="M15 5.5 8.5 12 15 18.5" />
	{:else if name === 'phone'}
		<path
			d="M6.2 3.6h3l1.5 3.9-2 1.4a10.5 10.5 0 0 0 5.1 5l1.4-2 3.9 1.5v3a1.9 1.9 0 0 1-2.1 1.9A16 16 0 0 1 4.3 5.7a1.9 1.9 0 0 1 1.9-2.1z"
		/>
	{:else if name === 'mail'}
		<rect x="3" y="5.5" width="18" height="13" rx="2.5" />
		<path d="m4 7.5 8 5.5 8-5.5" />
	{:else if name === 'globe'}
		<circle cx="12" cy="12" r="8.5" />
		<path d="M3.7 12h16.6M12 3.5c4.5 4.7 4.5 12.3 0 17M12 3.5c-4.5 4.7-4.5 12.3 0 17" />
	{:else if name === 'trash'}
		<path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.8 12.2a1.6 1.6 0 0 0 1.6 1.5h6.2a1.6 1.6 0 0 0 1.6-1.5L17.5 7" />
	{:else if name === 'archive'}
		<rect x="3.5" y="4.5" width="17" height="4.5" rx="1.5" />
		<path d="M5 9v9.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V9M9.5 13h5" />
	{:else if name === 'edit'}
		<path d="m4 20 4.2-1 10.4-10.4a2.1 2.1 0 0 0 0-3l-.2-.2a2.1 2.1 0 0 0-3 0L5 15.8z" />
		<path d="m14.5 6.5 3 3" />
	{:else if name === 'clock'}
		<circle cx="12" cy="12" r="8.5" />
		<path d="M12 7.5V12l3 1.8" />
	{:else if name === 'pin'}
		<path d="M12 21s6.5-5.4 6.5-10.5a6.5 6.5 0 1 0-13 0C5.5 15.6 12 21 12 21z" />
		<circle cx="12" cy="10.3" r="2.3" />
	{:else if name === 'note'}
		<path d="M6 3.5h8.5L19 8v12.5H6z" />
		<path d="M14 3.5V8h4.5M9 12h6M9 15.5h6" />
	{:else if name === 'video'}
		<rect x="3" y="6.5" width="12" height="11" rx="2.5" />
		<path d="m15 10.5 5-2.5v8l-5-2.5z" />
	{:else if name === 'search'}
		<circle cx="11" cy="11" r="6.5" />
		<path d="m15.8 15.8 4.2 4.2" />
	{:else if name === 'close'}
		<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
	{:else if name === 'tag'}
		<path d="M12.4 3.5H20v7.6l-8.4 8.4a1.6 1.6 0 0 1-2.2 0l-5.4-5.4a1.6 1.6 0 0 1 0-2.2z" />
		<circle cx="16.3" cy="7.4" r="1.3" />
	{:else if name === 'stop'}
		<circle cx="12" cy="12" r="8.5" />
		<rect x="9" y="9" width="6" height="6" rx="1.2" fill="currentColor" stroke="none" />
	{:else if name === 'alert'}
		<path d="M12 4 21 20H3z" />
		<path d="M12 10v4.5M12 17.5v.1" />
	{/if}
</svg>
