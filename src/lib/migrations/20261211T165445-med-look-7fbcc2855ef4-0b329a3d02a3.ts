import { schema as s, migration as m } from "jazz-tools";

export default m.defineMigration({
  migrate: {
    "medications": {
      "look_shape": m.add.string({ default: null }),
      "look_color": m.add.string({ default: null }),
    },
  },
  fromHash: "7fbcc2855ef4",
  toHash: "0b329a3d02a3",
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
    "look_shape": s.string().optional(),
    "look_color": s.string().optional(),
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
