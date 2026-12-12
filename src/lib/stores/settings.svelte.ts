import { browser } from '$app/environment';
import { strings } from '$lib/strings.ts';

export const ACCENTS = [
	{ key: 'green', label: strings.settings.accentGreen, hex: '#2f7d75' },
	{ key: 'blue', label: strings.settings.accentBlue, hex: '#2b6c98' },
	{ key: 'plum', label: strings.settings.accentPlum, hex: '#7a4d7c' },
	{ key: 'amber', label: strings.settings.accentAmber, hex: '#96631c' },
	{ key: 'slate', label: strings.settings.accentSlate, hex: '#4b5a66' }
] as const;

export type AccentKey = (typeof ACCENTS)[number]['key'];

/** The screens that can sit in the bar. Home is fixed and is not in this list. */
export const TABS = [
	{ href: '/visits', label: strings.settings.tabVisits, icon: 'visits' },
	{ href: '/meds', label: strings.settings.tabMeds, icon: 'meds' },
	{ href: '/concerns', label: strings.settings.tabConcerns, icon: 'concerns' },
	{ href: '/doctors', label: strings.settings.tabDoctors, icon: 'doctors' },
	{ href: '/pharmacies', label: strings.settings.tabPharmacies, icon: 'pharmacies' },
	{ href: '/charts', label: strings.settings.tabCharts, icon: 'chart' },
	{ href: '/contacts', label: strings.settings.tabContacts, icon: 'users' }
] as const;

export type TabHref = (typeof TABS)[number]['href'];

export const HOME_TAB = { href: '/', label: strings.settings.tabHome, icon: 'home' } as const;

export type ThemeMode = 'light' | 'dark' | 'system';
export type StyleMode = 'auto' | 'ios' | 'material';

type Stored = {
	theme: ThemeMode;
	accent: AccentKey;
	style: StyleMode;
	tabs: TabHref[];
};

const KEY = 'mt.settings.v1';
const DEFAULTS: Stored = {
	theme: 'system',
	accent: 'green',
	style: 'auto',
	tabs: ['/visits', '/meds', '/concerns']
};

function isTab(value: unknown): value is TabHref {
	return TABS.some((tab) => tab.href === value);
}

function isAccent(value: unknown): value is AccentKey {
	return ACCENTS.some((accent) => accent.key === value);
}

/** Exactly three tabs, no repeats. Anything else falls back to the default bar. */
function cleanTabs(value: unknown): TabHref[] {
	if (!Array.isArray(value) || value.length !== 3) return [...DEFAULTS.tabs];
	const tabs = value.filter(isTab);
	if (tabs.length !== 3 || new Set(tabs).size !== 3) return [...DEFAULTS.tabs];
	return tabs;
}

function read(): Stored {
	if (!browser) return { ...DEFAULTS, tabs: [...DEFAULTS.tabs] };
	try {
		const raw = localStorage.getItem(KEY);
		if (!raw) return { ...DEFAULTS, tabs: [...DEFAULTS.tabs] };
		const parsed = JSON.parse(raw) as Partial<Stored>;
		return {
			theme:
				parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'system'
					? parsed.theme
					: DEFAULTS.theme,
			accent: isAccent(parsed.accent) ? parsed.accent : DEFAULTS.accent,
			style:
				parsed.style === 'ios' || parsed.style === 'material' || parsed.style === 'auto'
					? parsed.style
					: DEFAULTS.style,
			tabs: cleanTabs(parsed.tabs)
		};
	} catch {
		return { ...DEFAULTS, tabs: [...DEFAULTS.tabs] };
	}
}

class Settings {
	theme = $state<ThemeMode>(DEFAULTS.theme);
	accent = $state<AccentKey>(DEFAULTS.accent);
	style = $state<StyleMode>(DEFAULTS.style);
	tabs = $state<TabHref[]>([...DEFAULTS.tabs]);

	/** The Konsta theme in use: the choice, or the device default. */
	theme_style = $derived(
		this.style !== 'auto'
			? this.style
			: browser && /Android/i.test(navigator.userAgent)
				? 'material'
				: 'ios'
	);

	constructor() {
		if (!browser) return;
		const stored = read();
		this.theme = stored.theme;
		this.accent = stored.accent;
		this.style = stored.style;
		this.tabs = stored.tabs;
		this.apply();
		window
			.matchMedia('(prefers-color-scheme: dark)')
			.addEventListener('change', () => this.applyTheme());
	}

	get accentHex(): string {
		return ACCENTS.find((accent) => accent.key === this.accent)?.hex ?? ACCENTS[0].hex;
	}

	/** Puts theme and accent on the document. The head script does the same before paint. */
	apply() {
		this.applyTheme();
		if (browser) document.documentElement.style.setProperty('--accent-base', this.accentHex);
	}

	applyTheme() {
		if (!browser) return;
		const dark =
			this.theme === 'dark' ||
			(this.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
		document.documentElement.classList.toggle('dark', dark);
		// Android and iOS read these for the status bar and gesture area. They
		// follow the page, so no light strip shows in dark mode.
		document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
		document.documentElement.style.backgroundColor = dark ? '#121413' : '#f7f7f5';
		document
			.querySelector('meta[name="theme-color"]')
			?.setAttribute('content', dark ? '#121413' : '#f7f7f5');
	}

	private persist() {
		if (!browser) return;
		const value: Stored = { theme: this.theme, accent: this.accent, style: this.style, tabs: this.tabs };
		try {
			localStorage.setItem(KEY, JSON.stringify(value));
		} catch {
			// A full or blocked store only costs the setting on the next open.
		}
	}

	setTheme(next: ThemeMode) {
		this.theme = next;
		this.applyTheme();
		this.persist();
	}

	setAccent(next: AccentKey) {
		this.accent = next;
		this.apply();
		this.persist();
	}

	/**
	 * Konsta builds its classes on the client, so a style change needs a fresh page.
	 * The choice is saved first, so the reload opens with it.
	 */
	setStyle(next: StyleMode) {
		if (next === this.style) return;
		this.style = next;
		this.persist();
		if (browser) location.reload();
	}

	setTab(slot: number, href: TabHref) {
		const tabs = [...this.tabs];
		if (tabs.includes(href) && tabs[slot] !== href) return;
		tabs[slot] = href;
		if (new Set(tabs).size !== 3) return;
		this.tabs = tabs;
		this.persist();
	}
}

export const settings = new Settings();
