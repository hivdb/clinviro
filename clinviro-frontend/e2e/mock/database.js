/**
 * Made-up records. No name, number or sequence here belongs to a real person.
 */

// Repeats a short pattern, so that a sequence can be told apart by its start
const makeSequence = (start, length = 120) => (
  start.repeat(Math.ceil(length / start.length)).slice(0, length)
);

const SEQUENCES = {
  // Answers of the fake Sierra, see sierra.js
  prrt: makeSequence('CCTCAAATCACT'),
  prrtOld: makeSequence('CCTCAGATCACT'),
  prrtClean: makeSequence('CCTCAAGTCACT'),
  int: makeSequence('TTTTTAGATGGA')
};

function makeReport(id, contentType, createdAt, name) {
  return {
    id: String(id), contentType, createdAt, status: 'approved',
    content: JSON.stringify({path: `${name}.${contentType}`})
  };
}

function makeReports(firstId, contentTypes, createdAt, name) {
  return contentTypes.map(
    (type, idx) => makeReport(firstId + idx, type, createdAt, name)
  );
}

function makeSequenceNode(id, naseq, genes, filename) {
  return {id: String(id), naseq, subtype: 'B', genes, filename};
}

module.exports = function createDatabase() {
  const physicians = [
    {id: '1', lastname: 'McCoy', firstname: 'Leonard'},
    {id: '2', lastname: 'Crusher', firstname: 'Beverly'},
    {id: '3', lastname: 'Bashir', firstname: ''}
  ];
  // Long lists are shown by another component than short ones
  for (let i = 4; i <= 150; i ++) {
    physicians.push({
      id: String(i),
      lastname: `Hologram${String(i).padStart(3, '0')}`,
      firstname: 'Emergency'
    });
  }

  const clinics = [
    {id: '1', name: 'Starfleet Medical', isActive: true, canonical: null},
    {id: '2', name: 'Sickbay', isActive: true, canonical: null},
    {id: '3', name: 'Closed Outpost', isActive: false, canonical: null}
  ];
  clinics.push({
    id: '4', name: 'Star Fleet Med', isActive: true, canonical: clinics[0]
  });

  const patients = [];
  const visits = [];

  function addPatient(ptnum, lastname, firstname, birthday, mrids, createdAt) {
    const patient = {
      id: `P${ptnum}`, ptnum: String(ptnum), lastname, firstname, birthday,
      mrids, createdAt
    };
    patients.push(patient);
    return patient;
  }

  function addVisit(patient, id, mrid, collectedAt, samples) {
    const visit = {
      id: String(id), ptnum: Number(patient.ptnum), mrid, collectedAt, samples
    };
    for (const sample of samples) {
      sample.visitId = visit.id;
      sample.specimenType = 'plasma';
    }
    visits.push(visit);
    return visit;
  }

  const kirk = addPatient(
    101, 'Testkirk', 'James T', '1973-03-22',
    ['10000001', '20000002', '30000003'], '2025-02-03T18:30:00+00:00'
  );
  addVisit(kirk, 501, '10000001', '2025-02-01', [{
    id: '901', vnum: '25X-032VI0001', testCode: 'AVRT', amplifiable: true,
    sequence: makeSequenceNode(701, SEQUENCES.prrtOld, ['PR', 'RT'], 'old.fasta'),
    physician: physicians[0], clinic: clinics[0],
    receivedAt: '2025-02-02', enteredAt: '2025-02-03T19:00:00+00:00',
    notes: 'First sample.', labnotes: '', isApproved: true,
    reports: makeReports(
      1001, ['pdf', 'docx', 'txt', 'json'],
      '2025-02-03T19:05:00+00:00', 'patient-901'
    )
  }]);
  addVisit(kirk, 502, '20000002', '2026-01-10', [{
    id: '902', vnum: '26X-010VI0002', testCode: 'AVRT', amplifiable: true,
    sequence: makeSequenceNode(702, SEQUENCES.prrt, ['PR', 'RT'], 'new.fasta'),
    physician: physicians[1], clinic: clinics[1],
    receivedAt: '2026-01-11', enteredAt: '2026-01-12T17:00:00+00:00',
    notes: 'Line one.\nLine two.', labnotes: 'Lab line.', isApproved: true,
    reports: [
      ...makeReports(
        1021, ['pdf', 'docx', 'txt', 'json'],
        '2026-01-13T17:05:00+00:00', 'patient-902b'
      ),
      ...makeReports(
        1011, ['pdf', 'docx', 'txt', 'json'],
        '2026-01-12T17:05:00+00:00', 'patient-902a'
      )
    ]
  }, {
    id: '903', vnum: '26X-010VI0003', testCode: 'AVIN', amplifiable: false,
    sequence: null, physician: physicians[1], clinic: clinics[1],
    receivedAt: '2026-01-12', enteredAt: '2026-01-13T17:00:00+00:00',
    notes: null, labnotes: null, isApproved: false,
    reports: makeReports(
      1031, ['pdf', 'txt', 'json'],
      '2026-01-13T17:35:00+00:00', 'patient-903'
    )
  }]);

  const uhura = addPatient(
    102, 'Testuhura', 'Nyota', null, ['40000004'], '2024-06-01T07:00:00+00:00'
  );
  addVisit(uhura, 503, '40000004', '2010-05-06', [{
    id: '904', vnum: '10X-126VI0004', testCode: 'PR', amplifiable: true,
    sequence: makeSequenceNode(703, SEQUENCES.prrt, ['PR'], null),
    physician: physicians[2], clinic: clinics[3],
    receivedAt: '2010-05-07', enteredAt: '2026-01-14T18:00:00+00:00',
    notes: '', labnotes: '', isApproved: true, reports: []
  }]);

  addPatient(
    103, 'Testsulu', 'Hikaru', '1980-12-31', ['50000005'],
    '2025-12-31T23:59:00+00:00'
  );

  const positiveControls = [{
    id: '301', note: 'ANCHOR control', lotNumber: '262228', testCode: 'AVRT',
    specimenType: 'plasma', labnotes: 'Fine.', isApproved: true,
    enteredAt: '2026-01-05T18:00:00+00:00',
    sequence: makeSequenceNode(711, SEQUENCES.prrt, ['PR', 'RT'], 'pos.fasta'),
    reports: makeReports(
      1101, ['json'], '2026-01-05T18:01:00+00:00', 'posctl-301')
  }, {
    id: '302', note: 'ANCHOR control', lotNumber: '262111', testCode: 'AVIN',
    specimenType: 'plasma', labnotes: null, isApproved: false,
    enteredAt: '2025-11-05T18:00:00+00:00',
    sequence: makeSequenceNode(712, SEQUENCES.int, ['IN'], 'pos2.fasta'),
    reports: []
  }];

  const proficiencySamples = [{
    id: '401', name: '2026-A-01', source: 'CAP', vnum: '26X-005VI0011',
    testCode: 'AVRT', notes: 'Sent by CAP.', labnotes: '', isApproved: true,
    receivedAt: '2026-01-05', enteredAt: '2026-01-06T18:00:00+00:00',
    sequence: makeSequenceNode(721, SEQUENCES.prrt, ['PR', 'RT'], 'cap.fasta'),
    reports: makeReports(
      1201, ['pdf', 'json'], '2026-01-06T18:01:00+00:00', 'profsample-401')
  }, {
    id: '402', name: 'V-77', source: 'VQA', vnum: '25X-305VI0012',
    testCode: 'AVIN', notes: null, labnotes: null, isApproved: false,
    receivedAt: '2025-11-01', enteredAt: '2025-11-02T18:00:00+00:00',
    sequence: makeSequenceNode(722, SEQUENCES.int, ['IN'], 'vqa.fasta'),
    reports: []
  }];

  return {
    authenticated: true, nextId: 9000,
    physicians, clinics, patients, visits, positiveControls, proficiencySamples
  };
};

module.exports.SEQUENCES = SEQUENCES;
