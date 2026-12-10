import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  migrate: {
    "concerns": {
      "tags": m.add.array({ of: s.string(), default: [] }),
    },
  },
  fromHash: "72043dd78efc",
  toHash: "a02f7f0f5d35",
  from: {
  "concernCategories": s.table({
    "profile_id": s.uuid(),
    "name": s.string(),
    "colour": s.string(),
    "sort_order": s.int(),
  }, {
    "profile": s.rel("profiles", "profile_id"),
  }).compositeIndex(["profile_id","sort_order"]),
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
  "concerns": s.table({
    "profile_id": s.uuid(),
    "title": s.string(),
    "category_id": s.uuid(),
    "severity": s.int(),
    "status": s.enum("active", "watching", "resolved"),
    "started_on": s.timestamp().optional(),
    "notes": s.string().optional(),
    "tags": s.array(s.string()).default([]),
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
