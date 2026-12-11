import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  migrate: {
    "concernEntries": {
      "occurred_time": m.add.int({ default: null }),
    },
  },
  fromHash: "40dea3c7436b",
  toHash: "7fbcc2855ef4",
  from: {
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
    "occurred_time": s.int().optional(),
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
