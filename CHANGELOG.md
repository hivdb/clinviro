## 0.3.3-dev

- Upgraded the backend to Python 3.13, Flask 3.1, SQLAlchemy 2.0, Graphene 3.4 and Debian 13. The GraphQL schema and the database are unchanged.
- Replaced Pipenv by uv; the packages are listed in `pyproject.toml`.
- Added regression and unit tests of the backend; they have to cover 90% of the code.
- Added the command `flask hash-password`.
- Fixed the repeated name in the algorithm version of reports, "HIVDB version HIVDB_10.2".
- Fixed PDF reports failing when a name or note contained `&` or `<`.
- Fixed errors of BLAST being ignored, which disabled the detection of similar sequences.
- Fixed the scheduled jobs of the Docker image, which did not get the environment variables.
- Improved finding the same person in similar sequences: typos in medical record numbers, swapped letters, accents, punctuation, letter case, middle names and swapped names no longer hide a match.
- Changed proficiency sample edit form label "Source" to "First name/Source".
- Display user email who generated the current report on QC report.
- Display filename on QC report of proficiency sample.
- Improved the patient search API to return more result than just 10.
- Fixed a bug which could cause previous sequences not loaded.
- Upgraded the website to React 19 and Vite, and replaced its copied utilities with the `@hivdb` packages of [icosa](https://github.com/hivdb/icosa).
- Added browser regression tests of the website (`clinviro-frontend/e2e`).
- Failed submissions are now reported and can be repeated.
- Fixed the permanent link of daily reports, which lost the "hide approved reports" option.

## 0.3.2 (11/14/2017)

- Added this CHANGELOG.md file.
- Fixed a layout error in Word template in sequence summary section.
- Fixed a numeric precision issue in Word template caused by the default setting of Texttable.
- Added a script to generate overall reports for sequences contained indels.
- Tweaked the sentences of Notes for Physician.
- Supported adding site configurations (nginx) through `--volumes` parameter of `docker run`.
- Fixed a bug that failed to generate Notes for Physician if a dosage comment was present.

## 0.3.1 (09/15/2017)

- Fixed a timeout bug when there were too many sequences to be aligned, especially for positive controls.
- Allowed to delete a report.
- Re-arranged the sections of PDF and Word report according to the suggestion from our lab.

## 0.3.0 (08/01/2017)

The first open source release of ClinViro.
