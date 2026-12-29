/**
 * ClinViro
 * Copyright (C) 2017 Stanford HIVDB team.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.

 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.

 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

import {mutate} from './utils/graphql';

const formatDate = date => date.format('YYYY-MM-DD');
const REPORTS = 'latestReports { content, contentType }';

function preparePatientSample(sample) {
  const {
    testCode, vnum, physicianId, clinicId,
    sequence, isAmplifiable, receivedAt, notes, labnotes
  } = sample;
  return {
    testCode, vnum, physicianId, clinicId,
    specimenType: 'plasma',
    receivedAt: formatDate(receivedAt),
    sequence: isAmplifiable ? sequence.sequence : null,
    filename: isAmplifiable ? sequence.fileName : null,
    notes: notes.trim(),
    labnotes: labnotes.trim(),
    amplifiable: isAmplifiable
  };
}

function prepareProficiencySample(sample) {
  const {
    name, source, vnum, testCode, sequence, notes, labnotes, receivedAt
  } = sample;
  return {
    name: name.trim(),
    source: source.trim(),
    vnum: vnum.trim(),
    testCode,
    filename: sequence.fileName,
    sequence: sequence.sequence,
    notes: notes.trim(),
    labnotes: labnotes.trim(),
    receivedAt: formatDate(receivedAt)
  };
}

export function loginUser({email, password}) {
  return mutate(
    'loginUser', {email: email.toLowerCase(), password}, 'userAuthenticated'
  );
}

export function logoutUser() {
  return mutate('logoutUser', {}, 'userAuthenticated');
}

export function createClinic({name}) {
  return mutate(
    'createClinic', {name: name.trim()},
    'clinic { id, name, isActive, canonical { id } }'
  );
}

export function createPhysician({lastname, firstname}) {
  return mutate(
    'createPhysician',
    {lastname: lastname.trim(), firstname: firstname.trim()},
    'physician { id, lastname, firstname }'
  );
}

export function createPatient({lastname, firstname, birthday, mrids}) {
  return mutate('createPatient', {
    lastname: lastname.trim(),
    firstname: firstname.trim(),
    birthday: formatDate(birthday),
    mrids
  }, 'patient { ptnum }');
}

export function updatePatient({
  ptnum, lastname, firstname, birthday, newMrids, mergeMrids
}) {
  return mutate('updatePatient', {
    ptnum,
    lastname: lastname.trim(),
    firstname: firstname.trim(),
    birthday: formatDate(birthday),
    newMrids,
    mergeMrids
  }, 'patient { ptnum }');
}

export function createPatientVisit({ptnum, mrid, collectedAt, sample}) {
  return mutate('createPatientVisit', {
    ptnum, mrid,
    collectedAt: formatDate(collectedAt),
    sample: preparePatientSample(sample)
  }, `patientVisit { id, ptnum } patientSample { id, ${REPORTS} }`);
}

export function updatePatientSample({
  sampleId, mrid, collectedAt, manuallyApproved, sample
}) {
  return mutate('updatePatientSample', {
    id: sampleId, mrid,
    collectedAt: formatDate(collectedAt),
    sample: preparePatientSample(sample),
    manuallyApproved: manuallyApproved || false
  }, `updatedPatientVisit { id, ptnum } updatedPatientSample { id, ${REPORTS} }`);
}

export function previewPatientReport({
  ptnum, lastname, firstname, birthday, mrid, collectedAt, sample
}) {
  return mutate('previewPatientReport', {
    ptnum: ptnum || null,
    lastname, firstname,
    birthday: formatDate(birthday),
    mrid,
    collectedAt: formatDate(collectedAt),
    sample: preparePatientSample(sample)
  }, 'data');
}

export function createPositiveControl({
  note, lotNumber, testCode, sequence, labnotes
}) {
  return mutate('createPositiveControl', {
    note: note.trim(),
    lotNumber: lotNumber.trim(),
    testCode,
    specimenType: 'plasma',
    filename: sequence.fileName,
    sequence: sequence.sequence,
    labnotes: labnotes.trim()
  }, 'positiveControl { id }');
}

export function createProficiencySample(sample) {
  return mutate(
    'createProficiencySample', prepareProficiencySample(sample),
    `proficiencySample { id, ${REPORTS} }`
  );
}

// `manuallyApproved` is not a part of the input type of proficiency samples
export function updateProficiencySample({id, ...sample}) {
  return mutate(
    'updateProficiencySample', {id, ...prepareProficiencySample(sample)},
    `updatedProficiencySample { id, ${REPORTS} }`
  );
}

export function previewProficiencySampleReport(sample) {
  return mutate(
    'previewProficiencySampleReport', prepareProficiencySample(sample), 'data'
  );
}

export function generateReport({type, uid, isRegeneratedReport}) {
  return mutate(
    'generateReport', {type, uid, isRegeneratedReport},
    'patientSample { id } proficiencySample { id } positiveControl { id }'
  );
}

export function deleteReport({type, uid, reportIds}) {
  return mutate('deleteReport', {type, uid, reportIds}, 'deletedReportIds');
}
