import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  migrate: {
    "doctors": {
      "updated_at": m.add.timestamp({ default: null }),
    },
  },
  fromHash: "1b7205bc6218",
  toHash: "3dea9c9891cd",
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
    "link_id": s.string().optional(),
    "archived": s.boolean().default(false),
  }, {
    "profile": s.rel("profiles", "profile_id"),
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
    "link_id": s.string().optional(),
    "updated_at": s.timestamp().optional(),
    "archived": s.boolean().default(false),
  }, {
    "profile": s.rel("profiles", "profile_id"),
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
