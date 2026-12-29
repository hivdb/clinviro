"""The GraphQL operations sent by clinviro-frontend.

Relay sends the same fields in its own way: it adds aliases and variables.
"""

CLINIC = 'id name canonical { id } isActive ' \
         'aliases(first: 100) { edges { node { name } } }'
REPORT = 'id contentType content createdAt'

FORM = '''
  clinics(contextualPtnum: $ptnum, first: 1000) {
    edges { node { %s } } }
  physicians(contextualPtnum: $ptnum, first: 1000) {
    edges { node { id lastname firstname } } }
''' % CLINIC


def query(params, body):
    return 'query Q(%s) { viewer { %s } }' % (params, body)


QUERIES = {
    'login-state': 'query { viewer { userAuthenticated } }',
    'version': 'query { viewer { version { text date } } }',
    'form-options': query('$ptnum: ID', FORM),
    'new-sample': query('$ptnum: ID', FORM + '''
      patients(first: 1, ptnums: [$ptnum]) { edges { node {
        id ptnum firstname lastname birthday medicalRecords { mrid }
        visits(first: 100) { edges { node { id collectedAt samples {
          id vnum testCode amplifiable receivedAt sequence { naseq genes }
        } } } } } } }'''),
    'one-sample': query('$visitId: ID', '''
      patientVisits(first: 1, ids: [$visitId]) { edges { node {
        id mrid collectedAt samples {
          id sequence { naseq subtype genes filename }
          vnum amplifiable testCode isApproved physician { id } clinic { id }
          receivedAt notes labnotes } } } }'''),
    'one-patient': query('$ptnum: ID', '''
      patients(ptnums: [$ptnum], first: 1) { edges { node {
        id ptnum firstname lastname birthday
        medicalRecords { mrid visitsCount }
        visits(first: 100) { edges { node {
          id mrid collectedAt samplesCount samples {
            id testCode physician { id lastname firstname } clinic { id name }
          } } } } } } }'''),
    'patients': query(
        '$first: Int, $nameFuzzymatch: String, $mrid: String', '''
      patients(first: $first, nameFuzzymatch: $nameFuzzymatch, mrid: $mrid) {
        edges { node { ptnum firstname lastname birthday createdAt
          visits(first: 100) { edges { node { id collectedAt } } }
          medicalRecords { mrid } } } }'''),
    'daily-reports': query(
        '$first: Int, $start: DateTime, $end: DateTime, $sampleIds: [ID]', '''
      patientVisits(first: $first, enteredAtStart: $start,
                    sampleIds: $sampleIds, enteredAtEnd: $end,
                    orderBy: id_desc) {
        pageInfo { hasNextPage }
        edges { node { ptnum mrid patient { lastname firstname birthday }
          collectedAt samples { id visit { id } testCode vnum receivedAt
            enteredAt isApproved latestReports { content contentType } }
        } } }'''),
    'patient-reports': query('$ptnum: ID, $visitId: ID', '''
      patients(first: 1, ptnums: [$ptnum]) {
        edges { node { firstname lastname birthday } } }
      patientVisits(first: 1, ids: [$visitId]) { edges { node {
        mrid collectedAt samples { id vnum amplifiable testCode
          reports { %s } receivedAt } } } }''' % REPORT),
    'similar-sequences': query(
        '$sequenceId: ID, $naseq: String, $enteredBefore: DateTime, '
        '$removePositiveControls: Boolean, $ptnumExclude: ID', '''
      similarSequences(
        sequenceId: $sequenceId, naseq: $naseq, enteredBefore: $enteredBefore,
        removePositiveControls: $removePositiveControls,
        ptnumExclude: $ptnumExclude) {
        type pident length mismatch enteredAt
        patientSample { id vnum testCode receivedAt visit {
          patient { firstname lastname birthday } mrid } }
        positiveControl { id note lotNumber testCode enteredAt }
        proficiencySample { id name source vnum testCode receivedAt } }'''),
    'positive-controls': query(
        '$first: Int, $enteredAfter: DateTime, $enteredBefore: DateTime', '''
      positiveControls(first: $first, enteredAfter: $enteredAfter,
                       enteredBefore: $enteredBefore) { edges { node {
        id note lotNumber testCode sequence { subtype } enteredAt } } }'''),
    'one-positive-control': query('$id: ID', '''
      positiveControls(ids: [$id], first: 1) { edges { node {
        id note lotNumber testCode isApproved labnotes enteredAt
        sequence { naseq subtype genes filename }
        reports { %s } } } }''' % REPORT),
    'proficiency-samples': query(
        '$vnumPrefix: String, $first: Int, $source: String, '
        '$receivedAfter: DateTime, $receivedBefore: DateTime', '''
      proficiencySamples(
        vnumPrefix: $vnumPrefix, first: $first, source: $source,
        receivedAfter: $receivedAfter, receivedBefore: $receivedBefore) {
        edges { node { id name source vnum testCode
          sequence { subtype naseq } receivedAt } } }'''),
    'one-proficiency-sample': query('$id: ID', '''
      proficiencySamples(ids: [$id], first: 1) { edges { node {
        id name source vnum testCode isApproved notes labnotes receivedAt
        sequence { naseq subtype genes filename }
        reports { %s } } } }''' % REPORT),
    # not used by the frontend, still part of the schema
    'visits': query(
        '$namePrefix: String, $clinicPrefix: String, $mrid: String, '
        '$ptnums: [ID], $collectedAtStart: DateTime, '
        '$collectedAtEnd: DateTime, $receivedAtStart: DateTime, '
        '$receivedAtEnd: DateTime, $orderBy: [PatientVisitsOrderByEnum], '
        '$first: Int, $after: String, $last: Int, $before: String', '''
      patientVisits(
        namePrefix: $namePrefix, clinicPrefix: $clinicPrefix, mrid: $mrid,
        ptnums: $ptnums, collectedAtStart: $collectedAtStart,
        collectedAtEnd: $collectedAtEnd, receivedAtStart: $receivedAtStart,
        receivedAtEnd: $receivedAtEnd, orderBy: $orderBy,
        first: $first, after: $after, last: $last, before: $before) {
        pageInfo { hasNextPage hasPreviousPage startCursor endCursor }
        edges { cursor node { id ptnum collectedAt samples {
          id specimenType patientVisitId sequenceId physicianId clinicId
        } } } }'''),
    'patients-by': query(
        '$namePrefix: String, $birthdayStart: DateTime, '
        '$birthdayEnd: DateTime', '''
      patients(namePrefix: $namePrefix, birthdayStart: $birthdayStart,
               birthdayEnd: $birthdayEnd) {
        edges { node { id lastname firstname hivdbPtid } } }'''),
    'names': query('$prefix: String', '''
      clinics(namePrefix: $prefix) { edges { node { id name canonicalId } } }
      physicians(namePrefix: $prefix) { edges { node { lastname } } }'''),
    'audit-logs': query('$userId: ID, $first: Int', '''
      auditLogs(userId: $userId, first: $first) { edges { node {
        id userId operationType target payload createdAt
        user { id maskedEmail createdAt } } } }'''),
    'node': '''query Q($id: ID!) { viewer { node(id: $id) {
      id __typename
      ... on Patient { lastname }
      ... on PatientVisit { collectedAt samplesCount }
      ... on Clinic { name } } } }''',
}

PAYLOADS = {
    'loginUser': 'userAuthenticated',
    'logoutUser': 'userAuthenticated',
    'createClinic': 'clinic { %s }' % CLINIC,
    'createPhysician': 'physician { id lastname firstname }',
    'createPatient': 'patient { ptnum }',
    'updatePatient': '''patient { id ptnum lastname firstname birthday
      medicalRecords { mrid visitsCount }
      visits { edges { node { id mrid } } } }''',
    'createPatientVisit': '''patientVisit { id ptnum }
      patientSample { id latestReports { content contentType } }''',
    'updatePatientSample': '''updatedPatientVisit { id ptnum }
      updatedPatientSample { id latestReports { content contentType } }''',
    'createPositiveControl': 'positiveControl { id }',
    'createProficiencySample':
        'proficiencySample { id latestReports { content contentType } }',
    'updateProficiencySample': '''updatedProficiencySample { id
      latestReports { content contentType } }''',
    'generateReport': '''patientSample { id } proficiencySample { id }
      positiveControl { id }''',
    'deleteReport': 'deletedReportIds',
    'previewPatientReport': 'data',
    'previewProficiencySampleReport': 'data',
}


def mutation(name):
    input_type = name[0].upper() + name[1:] + 'Input'
    return 'mutation M($input: %s!) { %s(input: $input) { ' \
           'clientMutationId %s } }' % (input_type, name, PAYLOADS[name])
