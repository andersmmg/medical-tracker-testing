import { schema as s } from 'jazz-tools';
import { tables as authTables, permissions as authPermissions } from './schema-better-auth/schema';

/**
 * Medical Tracker data model.
 *
 * Every record carries the profile it belongs to in the same way:
 *
 *   profile_id: s.uuid(),
 *   profile: s.rel('profiles', 'profile_id'),
 *
 * and reads inherit the profile's access with `allowedTo.read(row.profile)`.
 * A profile's members are in `profileMembers`: owner, editor or viewer.
 * Owners and editors write; viewers only read. Writes cannot use
 * `allowedTo.update(row.profile)` because profile settings are owner-only, so
 * they check the member row (and the role) directly.
 */
export const schema = s.defineSchema({
	...authTables,

	profiles: s
		.table(
			{
				name: s.string(),
				/** Hex colour, for the avatar dot and the off-profile bar. */
				colour: s.string(),
				/** Random, readable, 8 characters. Regenerating replaces it. */
				share_code: s.string(),
				/** True for the account owner's own profile, false for people they track. */
				is_self: s.boolean().default(false),
				/** The Jazz account id that owns this profile. */
				owner_account_id: s.uuid()
			},
			{
				members: s.reverse('profileMembers', 'profile')
			}
		)
		.indexOnly(['owner_account_id', 'share_code']),

	profileMembers: s
		.table(
			{
				profile_id: s.uuid(),
				/** The Jazz account id of the member. */
				member_account_id: s.uuid(),
				role: s.enum('owner', 'editor', 'viewer'),
				/** The name the member signed up with, kept when they join. */
				member_name: s.string().optional(),
				member_email: s.string().optional()
			},
			{
				profile: s.rel('profiles', 'profile_id')
			}
		)
		.indexOnly(['member_account_id']),

	/** A person or clinic that provides care. Archived doctors keep their history. */
	doctors: s
		.table(
			{
				profile_id: s.uuid(),
				name: s.string(),
				specialty: s.string().optional(),
				/** Clinic, hospital or practice. */
				organisation: s.string().optional(),
				phone: s.string().optional(),
				email: s.string().optional(),
				address: s.string().optional(),
				/** Booking portal or website. */
				portal_url: s.string().optional(),
				/** Free text about the practice, such as waiting times. */
				notes: s.string().optional(),
				/**
				 * The same doctor in two profiles. Every copy carries the same id;
				 * none means the doctor is not shared.
				 */
				link_id: s.string().optional(),
				/**
				 * The last write to the details, so every copy of a link can tell which
				 * ones are newest. Copies from older versions have none.
				 */
				updated_at: s.timestamp().optional(),
				archived: s.boolean().default(false)
			},
			{
				profile: s.rel('profiles', 'profile_id')
			}
		)
		.compositeIndex(['profile_id', 'name']),

	/** A pharmacy this profile fills prescriptions at. Simpler than a doctor. */
	pharmacies: s
		.table(
			{
				profile_id: s.uuid(),
				name: s.string(),
				phone: s.string().optional(),
				address: s.string().optional(),
				notes: s.string().optional()
			},
			{
				profile: s.rel('profiles', 'profile_id')
			}
		)
		.compositeIndex(['profile_id', 'name']),

	/**
	 * A prescription as written. This app records the prescription; it does not
	 * schedule doses. Dosage and frequency are free text, exactly as written.
	 */
	medications: s
		.table(
			{
				profile_id: s.uuid(),
				name: s.string(),
				strength: s.string().optional(),
				form: s.enum('tablet', 'capsule', 'liquid', 'inhaler', 'patch', 'injection', 'other'),
				dosage: s.string(),
				frequency: s.string(),
				start_date: s.timestamp().optional(),
				/** Date only, at local midnight. A past date means the course ended. */
				end_date: s.timestamp().optional(),
				prescriber_id: s.uuid().optional(),
				/** Old free text. Kept until a pharmacy is picked, so nothing is lost. */
				pharmacy: s.string().optional(),
				pharmacy_id: s.uuid().optional(),
				refills_left: s.int().optional(),
				status: s.enum('active', 'paused', 'stopped'),
				/** Why the medicine was stopped. Free text. */
				stop_reason: s.string().optional(),
				/** A preset shape from src/lib/med-look.ts, for the small drawing by the name. */
				look_shape: s.string().optional(),
				/** A preset colour name, so light and dark keep their own shade. */
				look_color: s.string().optional()
			},
			{
				profile: s.rel('profiles', 'profile_id'),
				prescriber: s.rel('doctors', 'prescriber_id')
			}
		)
		.compositeIndex(['profile_id', 'name']),

	/**
	 * One appended event: what changed about a medication, and the visit it came
	 * from. Rows are added, never edited in place, so the history stays true.
	 */
	medicationChanges: s
		.table(
			{
				profile_id: s.uuid(),
				medication_id: s.uuid(),
				appointment_id: s.uuid().optional(),
				kind: s.enum('started', 'stopped', 'dose_changed', 'refilled', 'discussed', 'side_effect'),
				/** The new dosage or frequency text, when there is one. */
				change_text: s.string().optional(),
				note: s.string().optional(),
				/** Date only, at local midnight. */
				occurred_on: s.timestamp(),
				/**
				 * True when the date was cleared before saving. occurred_on then holds the
				 * time the row was written, and every screen shows no date.
				 */
				no_date: s.boolean().default(false),
				/**
				 * The moment the row was written. Set once and never changed. Rows from
				 * older versions have none, so a list falls back to the row id for them.
				 */
				created_at: s.timestamp().optional()
			},
			{
				profile: s.rel('profiles', 'profile_id'),
				medication: s.rel('medications', 'medication_id'),
				appointment: s.rel('appointments', 'appointment_id')
			}
		)
		.compositeIndex(['profile_id', 'occurred_on']),

	/** A short list per profile. The owner names them, colours them and sets the order. */
	concernCategories: s
		.table(
			{
				profile_id: s.uuid(),
				name: s.string(),
				/** Hex colour, for the dot on a row and the chips. */
				colour: s.string(),
				/** Low to high. The list is shown in this order. */
				sort_order: s.int()
			},
			{
				profile: s.rel('profiles', 'profile_id')
			}
		)
		.compositeIndex(['profile_id', 'sort_order']),

	/** A symptom, question or worry that is tracked over time. */
	concerns: s
		.table(
			{
				profile_id: s.uuid(),
				title: s.string(),
				category_id: s.uuid(),
				/** 1 to 5. The starting value; entries carry the later ones. */
				severity: s.int(),
				status: s.enum('active', 'watching', 'resolved'),
				/** Date only, at local midnight. */
				started_on: s.timestamp().optional(),
				notes: s.string().optional()
			},
			{
				profile: s.rel('profiles', 'profile_id'),
				category: s.rel('concernCategories', 'category_id')
			}
		)
		.compositeIndex(['profile_id', 'status']),

	/** Tags a concern to a doctor. One row per pair, so a concern can name several. */
	concernDoctors: s
		.table(
			{
				profile_id: s.uuid(),
				concern_id: s.uuid(),
				doctor_id: s.uuid()
			},
			{
				profile: s.rel('profiles', 'profile_id'),
				concern: s.rel('concerns', 'concern_id'),
				doctor: s.rel('doctors', 'doctor_id')
			}
		)
		.compositeIndex(['profile_id', 'doctor_id']),

	/**
	 * One row in the story of a concern. Appended only: no edits, no deletes,
	 * so the history stays true.
	 */
	concernEntries: s
		.table(
			{
				profile_id: s.uuid(),
				concern_id: s.uuid(),
				/** Date only, at local midnight. */
				occurred_on: s.timestamp(),
				/** True when the date was cleared before saving; see medicationChanges.no_date. */
				no_date: s.boolean().default(false),
				/**
				 * Minutes after local midnight, set by the person. None on older rows,
				 * and on a row whose date was cleared.
				 */
				occurred_time: s.int().optional(),
				severity: s.int(),
				note: s.string().optional(),
				/** Short words for this one entry, such as "morning" or "after walking". */
				tags: s.array(s.string()).default([]),
				/** The write time. Set once and never changed; see medicationChanges.created_at. */
				created_at: s.timestamp().optional()
			},
			{
				profile: s.rel('profiles', 'profile_id'),
				concern: s.rel('concerns', 'concern_id')
			}
		)
		.compositeIndex(['profile_id', 'occurred_on']),

	/** A visit, past or future. */
	appointments: s
		.table(
			{
				profile_id: s.uuid(),
				doctor_id: s.uuid(),
				/** Local date and time of the visit, stored as an instant. */
				starts_at: s.timestamp(),
				duration_minutes: s.int().optional(),
				kind: s.enum('in_person', 'video', 'phone'),
				reason: s.string(),
				status: s.enum('upcoming', 'done', 'cancelled', 'no_show'),
				notes: s.string().optional(),
				/** A date only, stored at local midnight. */
				follow_up_on: s.timestamp().optional()
			},
			{
				profile: s.rel('profiles', 'profile_id'),
				doctor: s.rel('doctors', 'doctor_id')
			}
		)
		.compositeIndex(['profile_id', 'starts_at']),

	/**
	 * Something to raise at a visit. One row per visit and item, so two people
	 * adding at the same time cannot overwrite each other.
	 */
	visitItems: s
		.table(
			{
				profile_id: s.uuid(),
				appointment_id: s.uuid(),
				kind: s.enum('concern', 'medication'),
				concern_id: s.uuid().optional(),
				medication_id: s.uuid().optional()
			},
			{
				profile: s.rel('profiles', 'profile_id'),
				appointment: s.rel('appointments', 'appointment_id'),
				concern: s.rel('concerns', 'concern_id'),
				medication: s.rel('medications', 'medication_id')
			}
		)
		.compositeIndex(['profile_id', 'appointment_id']),

	/** A concern that came up at a visit. One row per pair. */
	visitConcerns: s
		.table(
			{
				profile_id: s.uuid(),
				concern_id: s.uuid(),
				appointment_id: s.uuid()
			},
			{
				profile: s.rel('profiles', 'profile_id'),
				concern: s.rel('concerns', 'concern_id'),
				appointment: s.rel('appointments', 'appointment_id')
			}
		)
		.compositeIndex(['profile_id', 'appointment_id'])
});

const { definePermissions, session, anyOf, exists, allowedTo } = schema;

const isProfileOwner = { owner_account_id: session.user };

/** Any member of the profile, in any role. */
const isProfileMember = (profileId: s.Uuid) =>
	exists.profileMembers({
		profile_id: profileId,
		member_account_id: session.user
	});

/** The owner and editors write records. Viewers do not. */
const canWriteChart = (profileId: s.Uuid) =>
	exists.profileMembers({
		profile_id: profileId,
		member_account_id: session.user,
		role: ['owner', 'editor']
	});

export const permissions = definePermissions({
	// Better Auth's tables stay closed to clients. Only `jazz.db` reads them.
	...authPermissions,

	profiles: {
		// The owner, or any member (in any role) of this profile.
		read: (profile) =>
			anyOf(isProfileOwner, isProfileMember(profile.id)),
		insert: isProfileOwner,
		update: isProfileOwner,
		delete: isProfileOwner
	},

	profileMembers: {
		read: (member) =>
			anyOf(
				member.profile.where(isProfileOwner),
				isProfileMember(member.profile_id)
			),
		// Only someone who owns the profile adds, changes or removes members.
		insert: (member) => member.profile.where(isProfileOwner),
		update: (member) => member.profile.where(isProfileOwner),
		delete: (member) => member.profile.where(isProfileOwner)
	},

	doctors: {
		read: (doctor) => allowedTo.read(doctor.profile),
		insert: (doctor) => canWriteChart(doctor.profile_id),
		update: (doctor) => canWriteChart(doctor.profile_id),
		delete: (doctor) => canWriteChart(doctor.profile_id)
	},

	pharmacies: {
		read: (pharmacy) => allowedTo.read(pharmacy.profile),
		insert: (pharmacy) => canWriteChart(pharmacy.profile_id),
		update: (pharmacy) => canWriteChart(pharmacy.profile_id),
		delete: (pharmacy) => canWriteChart(pharmacy.profile_id)
	},

	appointments: {
		read: (visit) => allowedTo.read(visit.profile),
		insert: (visit) => canWriteChart(visit.profile_id),
		update: (visit) => canWriteChart(visit.profile_id),
		delete: (visit) => canWriteChart(visit.profile_id)
	},

	medications: {
		read: (med) => allowedTo.read(med.profile),
		insert: (med) => canWriteChart(med.profile_id),
		update: (med) => canWriteChart(med.profile_id),
		delete: (med) => canWriteChart(med.profile_id)
	},

	medicationChanges: {
		read: (change) => allowedTo.read(change.profile),
		insert: (change) => canWriteChart(change.profile_id),
		// The interface never edits a change. The policy allows a write so that a
		// mistaken one can be deleted and then restored.
		update: (change) => canWriteChart(change.profile_id),
		delete: (change) => canWriteChart(change.profile_id)
	},

	concernCategories: {
		read: (category) => allowedTo.read(category.profile),
		insert: (category) => canWriteChart(category.profile_id),
		update: (category) => canWriteChart(category.profile_id),
		delete: (category) => canWriteChart(category.profile_id)
	},

	concerns: {
		read: (concern) => allowedTo.read(concern.profile),
		insert: (concern) => canWriteChart(concern.profile_id),
		update: (concern) => canWriteChart(concern.profile_id),
		delete: (concern) => canWriteChart(concern.profile_id)
	},

	concernDoctors: {
		read: (tag) => allowedTo.read(tag.profile),
		insert: (tag) => canWriteChart(tag.profile_id),
		update: (tag) => canWriteChart(tag.profile_id),
		delete: (tag) => canWriteChart(tag.profile_id)
	},

	concernEntries: {
		read: (entry) => allowedTo.read(entry.profile),
		insert: (entry) => canWriteChart(entry.profile_id),
		// The interface never edits an entry. The policy allows a write so that a
		// mistaken one can be deleted and then restored.
		update: (entry) => canWriteChart(entry.profile_id),
		delete: (entry) => canWriteChart(entry.profile_id)
	},

	visitItems: {
		read: (item) => allowedTo.read(item.profile),
		insert: (item) => canWriteChart(item.profile_id),
		update: (item) => canWriteChart(item.profile_id),
		delete: (item) => canWriteChart(item.profile_id)
	},

	visitConcerns: {
		read: (row) => allowedTo.read(row.profile),
		insert: (row) => canWriteChart(row.profile_id),
		update: (row) => canWriteChart(row.profile_id),
		delete: (row) => canWriteChart(row.profile_id)
	}
});
