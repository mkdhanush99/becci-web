import { dobProblem, maskDob } from "../src/lib/dob";
const T = "2026-12-13"; let f = 0;
const eq = (a: unknown, b: unknown, m: string) => { if (a !== b) { f++; console.log("FAIL", m, JSON.stringify(a), "!=", JSON.stringify(b)); } };
// typing
eq(maskDob("2041979"), "20/04/1979", "month 4 padded to 04");
eq(maskDob("20/41/979"), "20/04/1979", "month 41 cannot exist: 4 becomes 04");
eq(maskDob("4"), "04", "day 4 padded");
eq(maskDob("32"), "3", "day 32 refused");
eq(maskDob("00"), "0", "day 00 refused");
eq(maskDob("1513"), "15/1", "month 13 refused");
eq(maskDob("15051979"), "15/05/1979", "full");
eq(maskDob("1505 3"), "15/05", "year 3 refused");
eq(maskDob("150518"), "15/05/1", "year 18 refused");
eq(maskDob("1/2/1990"), "01/02/1990", "pad with slashes");
// full-date rules
eq(dobProblem("1979-05-15", T), null, "ok");
eq(dobProblem("1979-02-30", T), "This date does not exist. Check the day and month.", "30 Feb");
eq(dobProblem("2027-01-01", T), "Date of birth cannot be in the future.", "future");
eq(dobProblem("2020-01-01", T), "You must be at least 12 years old.", "too young");
eq(dobProblem("1920-01-01", T), "Check the year. Age cannot be more than 100.", "too old");
eq(dobProblem("", T), "Enter your date of birth as DD/MM/YYYY.", "empty");
eq(dobProblem("2014-12-13", T), null, "exactly 12 today");
eq(dobProblem("2014-12-14", T), "You must be at least 12 years old.", "12 tomorrow");
console.log(f ? `${f} FAILED` : "DOB ALL PASS"); process.exit(f ? 1 : 0);
