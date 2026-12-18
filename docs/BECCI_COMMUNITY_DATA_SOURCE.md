# BECCI — Community data source

Status on 2026-12-10: **the official NCBC Central List has not been imported. This is blocked by an external dependency.**

## 1. What the platform holds today

| Item | Value |
|---|---|
| Dataset | "BECCI master data — Telangana and Andhra Pradesh community lists" (`CommunityDataset`, `sourceKind = secondary`) |
| Origin | `prisma/obc-list.csv`, exported from BECCI's own `BECCI_Master_Data_Castes_Schemes.xlsx` |
| Rows | 260 active communities (Telangana and Andhra Pradesh), 190 of them with a Central OBC entry number parsed from the reference text |
| Checksum | sha256 of the CSV, stored on the dataset row and recomputed on every seed |
| Shown to officers as | "Secondary source — not yet re-verified against the official list" on the community verification page and on the Communities page |

No row was typed in, guessed or reclassified during this work. The seed only links the existing rows to the dataset record and parses the entry number already printed in each row's reference.

## 2. Why the official list is not imported

The instruction was to use only the official government source (the National Commission for Backward Classes, ncbc.nic.in, Central List of OBCs, state-wise).

- The build environment's network policy first blocked the host. `ncbc.nic.in` and `www.ncbc.nic.in` were added to the environment allow-list with the owner's approval.
- After that, every connection to ncbc.nic.in was reset by the remote server ("Connection reset by peer"). The proxy logged no block. A second fetch route also failed (ENOTFOUND).
- No other source was used. Mirrors, news copies and third-party lists are not official, so none was substituted.

**Unblock:** a BECCI officer downloads the state-wise Central List for Telangana and Andhra Pradesh from ncbc.nic.in in a normal browser and imports it as in section 3.

## 3. Import process (built and tested)

`Admin → Communities` (`/admin/castes`). This needs the "Edit master data" permission (Super admin, Data steward).

1. Save the official table as CSV with the header `state,entry_no,name,aliases`. The state column uses `TG` or `AP`. Names are copied exactly as printed.
2. Enter four things:
   - the list title as printed
   - the official source address (it must be on `.gov.in` or `.nic.in`; anything else is refused)
   - the publication or notification date
   - the notification number or version
3. **Check file** is a dry run that writes nothing. It shows the rows that would be new or updated, the lines skipped with reasons (unknown state, empty name, duplicate), and the existing Central OBC rows that are missing from the file.
4. **Import** does the following:
   - creates a `CommunityDataset` (`sourceKind = official`) with the URL, date, version, sha256 checksum, row count, importer and time
   - marks every row in the file Central OBC and sets its entry number, dataset link and reference
   - writes an audit log entry `community:import_official`
5. Rows that are missing from the official file are **not deleted or reclassified**. They are reported for an officer to review. State BC flags are untouched, because the NCBC list is the Central list only.
6. Rows owned by an official dataset are never overwritten by the seed (`prisma/seed.mjs` skips rows linked to another dataset).

## 4. Updates

Each new NCBC notification is imported as a new dataset. Earlier datasets stay on record, so each row shows which dataset last set it. The Communities page lists every source with its version, date, checksum and notes.

## 5. Limits

- Only TG and AP are accepted, because those are the states BECCI serves today (`STATES` in `src/lib/org.ts`). Adding a state means extending that map and the state code maps listed in the audit.
- The import does not parse PDFs. The officer converts the official table to CSV, and the checksum covers that CSV.
