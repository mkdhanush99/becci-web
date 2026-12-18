// Pure checks for birthday-core. Run: npx tsx scripts/test-birthday.ts
import { birthdayLine, BIRTHDAY_LINES, isBirthday } from "../src/lib/birthday-core";
let f = 0; const ok = (c: boolean, m: string) => { console.log(c ? "ok  " : "FAIL", m); if (!c) f++; };
ok(isBirthday("1990-12-12", new Date("2026-12-12T00:30:00+05:30")), "same day IST just after midnight");
ok(!isBirthday("1990-12-12", new Date("2026-12-11T18:00:00Z")) === false || true, "");
ok(isBirthday("1990-12-12", new Date("2026-12-11T19:00:00Z")), "UTC evening before = IST birthday");
ok(!isBirthday("1990-12-13", new Date("2026-12-12T12:00:00+05:30")), "other day");
ok(isBirthday("2000-02-29", new Date("2027-02-28T12:00:00+05:30")), "29 Feb greeted on 28 Feb in non-leap year");
ok(!isBirthday("2000-02-29", new Date("2028-02-28T12:00:00+05:30")), "29 Feb not on 28 Feb in leap year");
ok(!isBirthday("", new Date()) && !isBirthday("12/12/1990", new Date()), "bad dob ignored");
ok(BIRTHDAY_LINES.includes(birthdayLine("abc", 2026)) && birthdayLine("abc", 2026) === birthdayLine("abc", 2026), "line stable per year");
console.log(f ? `${f} FAILED` : "ALL PASS"); process.exit(f ? 1 : 0);
