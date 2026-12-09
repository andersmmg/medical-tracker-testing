import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  createTables: {
    "concernCategories": true,
    "concernDoctors": true,
    "concernEntries": true,
    "concerns": true,
  },
  fromHash: "cc56259b810e",
  toHash: "9f5062753b8d",
  from: {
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
  "profileMembers": s.table({
    "profile_id": s.uuid(),
    "member_account_id": s.uuid(),
    "role": s.enum("owner", "editor", "viewer"),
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
  "concernCategories": s.table({
    "profile_id": s.uuid(),
    "name": s.string(),
    "colour": s.string(),
    "sort_order": s.int(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
  }).compositeIndex(["profile_id","sort_order"]),
  "concernDoctors": s.table({
    "profile_id": s.uuid(),
    "concern_id": s.uuid(),
    "doctor_id": s.uuid(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
    "concern": s.rel("concerns", "concern_id"),
    "doctor": s.rel("doctors", "doctor_id"),
  }).compositeIndex(["profile_id","doctor_id"]),
  "concernEntries": s.table({
    "profile_id": s.uuid(),
    "concern_id": s.uuid(),
    "occurred_on": s.timestamp(),
    "severity": s.int(),
    "note": s.string().optional(),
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
  "profileMembers": s.table({
    "profile_id": s.uuid(),
    "member_account_id": s.uuid(),
    "role": s.enum("owner", "editor", "viewer"),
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
