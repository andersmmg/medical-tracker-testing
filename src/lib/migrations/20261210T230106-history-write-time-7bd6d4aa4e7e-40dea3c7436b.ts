import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  migrate: {
    "concernEntries": {
      "created_at": m.add.timestamp({ default: null }),
    },

    "medicationChanges": {
      "created_at": m.add.timestamp({ default: null }),
    },
  },
  fromHash: "7bd6d4aa4e7e",
  toHash: "40dea3c7436b",
  from: {
  "appointments": s.table({
    "profile_id": s.uuid(),
    "doctor_id": s.uuid(),
    "starts_at": s.timestamp(),
    "duration_minutes": s.int().optional(),
    "kind": s.enum("in_person", "video", "phone"),
    "reason": s.string(),
    "status": s.enum("upcoming", "done", "cancelled", "no_show"),
    "notes": s.string().optional(),
    "follow_up_on": s.timestamp().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "doctor": s.rel("doctors", "doctor_id"),
  }).compositeIndex(["profile_id","starts_at"]),
  "concernCategories": s.table({
    "profile_id": s.uuid(),
    "name": s.string(),
    "colour": s.string(),
    "sort_order": s.int(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
  }).compositeIndex(["profile_id","sort_order"]),
  "concernEntries": s.table({
    "profile_id": s.uuid(),
    "concern_id": s.uuid(),
    "occurred_on": s.timestamp(),
    "no_date": s.boolean().default(false),
    "severity": s.int(),
    "note": s.string().optional(),
    "tags": s.array(s.string()).default([]),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "concern": s.rel("concerns", "concern_id"),
  }).compositeIndex(["profile_id","occurred_on"]),
  "concerns": s.table({
    "profile_id": s.uuid(),
    "title": s.string(),
    "category_id": s.uuid(),
    "severity": s.int(),
    "status": s.enum("active", "watching", "resolved"),
    "started_on": s.timestamp().optional(),
    "notes": s.string().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "category": s.rel("concernCategories", "category_id"),
  }).compositeIndex(["profile_id","status"]),
  "doctors": s.table({
    "profile_id": s.uuid(),
    "name": s.string(),
    "specialty": s.string().optional(),
    "organisation": s.string().optional(),
    "phone": s.string().optional(),
    "email": s.string().optional(),
    "address": s.string().optional(),
    "portal_url": s.string().optional(),
    "notes": s.string().optional(),
    "archived": s.boolean().default(false),
  }, {
    "profile": s.rel("profiles", "profile_id"),
  }).compositeIndex(["profile_id","name"]),
  "medicationChanges": s.table({
    "profile_id": s.uuid(),
    "medication_id": s.uuid(),
    "appointment_id": s.uuid().optional(),
    "kind": s.enum("started", "stopped", "dose_changed", "refilled", "discussed", "side_effect"),
    "change_text": s.string().optional(),
    "note": s.string().optional(),
    "occurred_on": s.timestamp(),
    "no_date": s.boolean().default(false),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "medication": s.rel("medications", "medication_id"),
    "appointment": s.rel("appointments", "appointment_id"),
  }).compositeIndex(["profile_id","occurred_on"]),
  "medications": s.table({
    "profile_id": s.uuid(),
    "name": s.string(),
    "strength": s.string().optional(),
    "form": s.enum("tablet", "capsule", "liquid", "inhaler", "patch", "injection", "other"),
    "dosage": s.string(),
    "frequency": s.string(),
    "start_date": s.timestamp().optional(),
    "end_date": s.timestamp().optional(),
    "prescriber_id": s.uuid().optional(),
    "pharmacy": s.string().optional(),
    "refills_left": s.int().optional(),
    "status": s.enum("active", "paused", "stopped"),
    "stop_reason": s.string().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "prescriber": s.rel("doctors", "prescriber_id"),
  }).compositeIndex(["profile_id","name"]),
  "profileMembers": s.table({
    "profile_id": s.uuid(),
    "member_account_id": s.uuid(),
    "role": s.enum("owner", "editor", "viewer"),
    "member_name": s.string().optional(),
    "member_email": s.string().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
  }).indexOnly(["member_account_id"]),
  "profiles": s.table({
    "name": s.string(),
    "colour": s.string(),
    "share_code": s.string(),
    "is_self": s.boolean().default(false),
    "owner_account_id": s.uuid(),
  }, {
    "members": s.reverse("profileMembers", "profile"),
  }).indexOnly(["owner_account_id","share_code"])
},
  to: {
  "appointments": s.table({
    "profile_id": s.uuid(),
    "doctor_id": s.uuid(),
    "starts_at": s.timestamp(),
    "duration_minutes": s.int().optional(),
    "kind": s.enum("in_person", "video", "phone"),
    "reason": s.string(),
    "status": s.enum("upcoming", "done", "cancelled", "no_show"),
    "notes": s.string().optional(),
    "follow_up_on": s.timestamp().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "doctor": s.rel("doctors", "doctor_id"),
  }).compositeIndex(["profile_id","starts_at"]),
  "concernCategories": s.table({
    "profile_id": s.uuid(),
    "name": s.string(),
    "colour": s.string(),
    "sort_order": s.int(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
  }).compositeIndex(["profile_id","sort_order"]),
  "concernEntries": s.table({
    "profile_id": s.uuid(),
    "concern_id": s.uuid(),
    "occurred_on": s.timestamp(),
    "no_date": s.boolean().default(false),
    "severity": s.int(),
    "note": s.string().optional(),
    "tags": s.array(s.string()).default([]),
    "created_at": s.timestamp().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "concern": s.rel("concerns", "concern_id"),
  }).compositeIndex(["profile_id","occurred_on"]),
  "concerns": s.table({
    "profile_id": s.uuid(),
    "title": s.string(),
    "category_id": s.uuid(),
    "severity": s.int(),
    "status": s.enum("active", "watching", "resolved"),
    "started_on": s.timestamp().optional(),
    "notes": s.string().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "category": s.rel("concernCategories", "category_id"),
  }).compositeIndex(["profile_id","status"]),
  "doctors": s.table({
    "profile_id": s.uuid(),
    "name": s.string(),
    "specialty": s.string().optional(),
    "organisation": s.string().optional(),
    "phone": s.string().optional(),
    "email": s.string().optional(),
    "address": s.string().optional(),
    "portal_url": s.string().optional(),
    "notes": s.string().optional(),
    "archived": s.boolean().default(false),
  }, {
    "profile": s.rel("profiles", "profile_id"),
  }).compositeIndex(["profile_id","name"]),
  "medicationChanges": s.table({
    "profile_id": s.uuid(),
    "medication_id": s.uuid(),
    "appointment_id": s.uuid().optional(),
    "kind": s.enum("started", "stopped", "dose_changed", "refilled", "discussed", "side_effect"),
    "change_text": s.string().optional(),
    "note": s.string().optional(),
    "occurred_on": s.timestamp(),
    "no_date": s.boolean().default(false),
    "created_at": s.timestamp().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "medication": s.rel("medications", "medication_id"),
    "appointment": s.rel("appointments", "appointment_id"),
  }).compositeIndex(["profile_id","occurred_on"]),
  "medications": s.table({
    "profile_id": s.uuid(),
    "name": s.string(),
    "strength": s.string().optional(),
    "form": s.enum("tablet", "capsule", "liquid", "inhaler", "patch", "injection", "other"),
    "dosage": s.string(),
    "frequency": s.string(),
    "start_date": s.timestamp().optional(),
    "end_date": s.timestamp().optional(),
    "prescriber_id": s.uuid().optional(),
    "pharmacy": s.string().optional(),
    "refills_left": s.int().optional(),
    "status": s.enum("active", "paused", "stopped"),
    "stop_reason": s.string().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "prescriber": s.rel("doctors", "prescriber_id"),
  }).compositeIndex(["profile_id","name"]),
  "profileMembers": s.table({
    "profile_id": s.uuid(),
    "member_account_id": s.uuid(),
    "role": s.enum("owner", "editor", "viewer"),
    "member_name": s.string().optional(),
    "member_email": s.string().optional(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
  }).indexOnly(["member_account_id"]),
  "profiles": s.table({
    "name": s.string(),
    "colour": s.string(),
    "share_code": s.string(),
    "is_self": s.boolean().default(false),
    "owner_account_id": s.uuid(),
  }, {
    "members": s.reverse("profileMembers", "profile"),
  }).indexOnly(["owner_account_id","share_code"])
},
});
