import type { Medication } from '$lib/jazz.generated.ts';
import { strings } from '$lib/strings.ts';

/** The shapes a look can take. Any shape works with any colour and any form. */
export const LOOK_SHAPES = [
	{ value: 'round', label: strings.medications.shapeRound },
	{ value: 'oval', label: strings.medications.shapeOval },
	{ value: 'capsule', label: strings.medications.shapeCapsule },
	{ value: 'oblong', label: strings.medications.shapeOblong },
	{ value: 'square', label: strings.medications.shapeSquare },
	{ value: 'bottle', label: strings.medications.shapeBottle },
	{ value: 'spray', label: strings.medications.shapeSpray },
	{ value: 'inhaler', label: strings.medications.shapeInhaler },
	{ value: 'droplet', label: strings.medications.shapeDroplet }
] as const;

export type LookShape = (typeof LOOK_SHAPES)[number]['value'];

export type LookColour = {
	value: string;
	label: string;
	/** Pill colours on the light theme, and an outline a shade deeper. */
	light: { fill: string; rim: string };
	dark: { fill: string; rim: string };
};

/** Opaque presets. The stored value is the name, so each theme keeps its shade. */
export const LOOK_COLOURS: LookColour[] = [
	{
		value: 'white',
		label: strings.medications.colourWhite,
		light: { fill: '#f4f2ec', rim: '#a9a49a' },
		dark: { fill: '#e8e5de', rim: '#918c82' }
	},
	{
		value: 'yellow',
		label: strings.medications.colourYellow,
		light: { fill: '#e9c536', rim: '#a3851b' },
		dark: { fill: '#e7c95a', rim: '#a3851b' }
	},
	{
		value: 'orange',
		label: strings.medications.colourOrange,
		light: { fill: '#e28c3c', rim: '#a25a1e' },
		dark: { fill: '#e79d55', rim: '#a96a2c' }
	},
	{
		value: 'red',
		label: strings.medications.colourRed,
		light: { fill: '#cd5b4e', rim: '#8a322a' },
		dark: { fill: '#d9766c', rim: '#94423a' }
	},
	{
		value: 'pink',
		label: strings.medications.colourPink,
		light: { fill: '#d67ba5', rim: '#95496c' },
		dark: { fill: '#de8fb2', rim: '#a25b7c' }
	},
	{
		value: 'purple',
		label: strings.medications.colourPurple,
		light: { fill: '#9a7ac2', rim: '#61468c' },
		dark: { fill: '#ab8fcd', rim: '#6f5596' }
	},
	{
		value: 'blue',
		label: strings.medications.colourBlue,
		light: { fill: '#5d88c2', rim: '#35578a' },
		dark: { fill: '#7b9fd0', rim: '#41689b' }
	},
	{
		value: 'teal',
		label: strings.medications.colourTeal,
		light: { fill: '#40968e', rim: '#21605a' },
		dark: { fill: '#59a9a1', rim: '#2d736c' }
	},
	{
		value: 'green',
		label: strings.medications.colourGreen,
		light: { fill: '#6a9c5b', rim: '#3f6a33' },
		dark: { fill: '#80b070', rim: '#4a7a3e' }
	},
	{
		value: 'brown',
		label: strings.medications.colourBrown,
		light: { fill: '#a3795a', rim: '#6a4831' },
		dark: { fill: '#b58d6f', rim: '#7a583c' }
	},
	{
		value: 'grey',
		label: strings.medications.colourGrey,
		light: { fill: '#a2a6a8', rim: '#6e7375' },
		dark: { fill: '#8f9496', rim: '#5e6366' }
	}
];

/** A shape is what the person sees, so a colour alone draws nothing. */
export function hasLook(med: Pick<Medication, 'look_shape'>): boolean {
	return !!med.look_shape && LOOK_SHAPES.some((shape) => shape.value === med.look_shape);
}

/** The chosen preset, or grey while a shape has no colour yet. */
export function lookColour(value: string | null | undefined): LookColour {
	return (
		LOOK_COLOURS.find((colour) => colour.value === value) ??
		LOOK_COLOURS[LOOK_COLOURS.length - 1]
	);
}
