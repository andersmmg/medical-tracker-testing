import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  createTables: {
    "appointments": true,
    "doctors": true,
  },
  fromHash: "fa4091629371",
  toHash: "b21c61b31d9f",
  from: {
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
