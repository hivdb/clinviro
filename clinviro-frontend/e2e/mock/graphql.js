/**
 * Answers ClinViro's own GraphQL API from a made-up database that lives as long
 * as a test. It logs what was asked for in terms of the schema, not the query
 * text, because two GraphQL clients write the same query in different ways.
 */
const {buildClientSchema, graphql} = require('graphql');

const introspection = require('../../schema.json');

const schema = buildClientSchema(introspection.data || introspection);

const connection = (nodes, first) => ({
  pageInfo: {
    hasNextPage: !!first && nodes.length > first, hasPreviousPage: false
  },
  edges: nodes.slice(0, first || undefined).map(
    (node, idx) => ({node, cursor: String(idx)})
  )
});

// Drops what has no meaning: missing values and the ids that Relay adds
function clean(value) {
  if (Array.isArray(value)) {
    return value.map(clean);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key, val]) => (
          key !== 'clientMutationId' && val !== null && val !== undefined
        ))
        .sort(([a], [b]) => a < b ? -1 : 1)
        .map(([key, val]) => [key, clean(val)])
    );
  }
  return value;
}

const after = (date, limit) => !limit || new Date(date) >= new Date(limit);
const before = (date, limit) => !limit || new Date(date) <= new Date(limit);
const matches = (id, ids) => !ids || ids.map(String).includes(String(id));

function createResolvers(db, now) {
  const newId = () => String(db.nextId ++);
  const patientOf = ptnum => db.patients.find(p => p.ptnum === String(ptnum));

  const sampleNode = sample => ({
    ...sample,
    patientVisitId: Number(sample.visitId),
    latestReports: sample.reports.filter(
      ({createdAt}) => createdAt === sample.reports[0].createdAt
    ),
    visit: () => visitNode(db.visits.find(({id}) => id === sample.visitId))
  });
  const visitNode = visit => ({
    ...visit,
    patient: () => patientNode(patientOf(visit.ptnum)),
    samples: () => visit.samples.map(sampleNode),
    samplesCount: visit.samples.length
  });
  const patientNode = patient => ({
    ...patient,
    visits: ({first}) => connection(
      db.visits.filter(({ptnum}) => String(ptnum) === patient.ptnum)
        .map(visitNode), first
    ),
    medicalRecords: patient.mrids.map(mrid => ({
      mrid, ptnum: patient.ptnum,
      visitsCount: db.visits.filter(visit => visit.mrid === mrid).length
    }))
  });
  const withLatest = sample => ({
    ...sample,
    latestReports: sample.reports.filter(
      ({createdAt}) => createdAt === sample.reports[0].createdAt
    )
  });
  const clinicNode = clinic => ({
    ...clinic, canonicalId: clinic.canonical && Number(clinic.canonical.id),
    aliases: ({first}) => connection([], first)
  });

  function newReports(types, name) {
    return types.map(contentType => ({
      id: newId(), contentType, status: 'approved', createdAt: now,
      content: JSON.stringify({path: `${name}.${contentType}`})
    }));
  }

  function applySample(sample, input) {
    const {physicianId, clinicId, sequence, filename, ...rest} = input;
    const integrase = sequence && sequence.startsWith('TTTTT');
    return Object.assign(sample, rest, {
      physician: db.physicians.find(({id}) => id === physicianId),
      clinic: db.clinics.find(({id}) => id === clinicId),
      sequence: sequence ? {
        id: newId(), naseq: sequence, filename, subtype: 'B',
        genes: integrase ? ['IN'] : ['PR', 'RT']
      } : null
    });
  }

  function findSample(type, uid) {
    const samples = type === 'patient_sample' ?
      db.visits.flatMap(visit => visit.samples) :
      type === 'positive_control' ?
        db.positiveControls : db.proficiencySamples;
    return samples.find(({id}) => id === String(uid));
  }

  const viewer = {
    version: {text: '0.3.2', date: '2026-01-01T00:00:00+00:00'},
    userAuthenticated: () => db.authenticated,
    viewer: () => viewer,
    patients({ptnums, nameFuzzymatch, mrid, first}) {
      const name = nameFuzzymatch && nameFuzzymatch.split(',')[0].toLowerCase();
      return connection(db.patients.filter(patient => (
        matches(patient.ptnum, ptnums) &&
        (!name || patient.lastname.toLowerCase().includes(name)) &&
        (!mrid || patient.mrids.includes(mrid))
      )).map(patientNode), first);
    },
    patientVisits({ids, sampleIds, enteredAtStart, enteredAtEnd, first}) {
      return connection(db.visits.filter(visit => (
        matches(visit.id, ids) &&
        visit.samples.some(({id, enteredAt}) => (
          matches(id, sampleIds) &&
          after(enteredAt, enteredAtStart) && before(enteredAt, enteredAtEnd)
        ))
      )).reverse().map(visitNode), first);
    },
    clinics: ({first}) => connection(db.clinics.map(clinicNode), first),
    physicians: ({first}) => connection(db.physicians, first),
    positiveControls({ids, enteredAfter, enteredBefore, first}) {
      return connection(db.positiveControls.filter(({id, enteredAt}) => (
        matches(id, ids) &&
        after(enteredAt, enteredAfter) && before(enteredAt, enteredBefore)
      )).map(withLatest), first);
    },
    proficiencySamples({ids, source, vnumPrefix, receivedBefore, first}) {
      return connection(db.proficiencySamples.filter(sample => (
        matches(sample.id, ids) &&
        (!source || sample.source === source) &&
        (!vnumPrefix || sample.vnum.startsWith(vnumPrefix)) &&
        before(sample.receivedAt, receivedBefore)
      )).map(withLatest), first);
    },
    similarSequences({naseq, removePositiveControls, ptnumExclude}) {
      const found = [];
      for (const visit of db.visits) {
        for (const sample of visit.samples) {
          if (
            String(visit.ptnum) !== String(ptnumExclude) &&
            sample.sequence && sample.sequence.naseq === naseq
          ) {
            found.push({
              type: 'patient_sample', patientSample: sampleNode(sample),
              pident: 99.5
            });
          }
        }
      }
      for (const sample of db.positiveControls) {
        if (!removePositiveControls && sample.sequence.naseq === naseq) {
          found.push({
            type: 'positive_control', positiveControl: withLatest(sample),
            pident: 99.125
          });
        }
      }
      for (const sample of db.proficiencySamples) {
        if (sample.sequence.naseq === naseq) {
          found.push({
            type: 'proficiency_sample', proficiencySample: withLatest(sample),
            pident: 98.75
          });
        }
      }
      return found;
    }
  };

  const mutations = {
    loginUser({email, password}) {
      db.authenticated = email === 'spock@example.com' && password === 'fascinating';
      return {userAuthenticated: db.authenticated};
    },
    logoutUser() {
      db.authenticated = false;
      return {userAuthenticated: false};
    },
    createPhysician({lastname, firstname}) {
      const physician = {id: newId(), lastname, firstname};
      db.physicians.push(physician);
      return {physician};
    },
    createClinic({name}) {
      const clinic = {id: newId(), name, isActive: true, canonical: null};
      db.clinics.push(clinic);
      return {clinic: clinicNode(clinic)};
    },
    createPatient({mrids, ...patient}) {
      const id = newId();
      const created = {
        id: `P${id}`, ptnum: id, mrids, createdAt: now, ...patient
      };
      db.patients.push(created);
      return {patient: patientNode(created)};
    },
    updatePatient({ptnum, newMrids, mergeMrids, ...values}) {
      const patient = Object.assign(patientOf(ptnum), values);
      const removed = mergeMrids.map(({mridFrom}) => mridFrom);
      patient.mrids = patient.mrids.concat(newMrids)
        .filter(mrid => !removed.includes(mrid));
      for (const {mridFrom, mridTo} of mergeMrids) {
        for (const visit of db.visits) {
          if (visit.mrid === mridFrom) {
            visit.mrid = mridTo;
          }
        }
      }
      return {patient: patientNode(patient)};
    },
    createPatientVisit({ptnum, mrid, collectedAt, sample: input}) {
      const visit = {
        id: newId(), ptnum: Number(ptnum), mrid, collectedAt, samples: []
      };
      const sample = applySample({
        id: newId(), visitId: visit.id, enteredAt: now, isApproved: true
      }, input);
      sample.reports = newReports(
        ['pdf', 'docx', 'txt', 'json'], `patient-${sample.id}`
      );
      visit.samples.push(sample);
      db.visits.push(visit);
      return {patientVisit: visitNode(visit), patientSample: sampleNode(sample)};
    },
    updatePatientSample({id, mrid, collectedAt, manuallyApproved, sample: input}) {
      const sample = applySample(findSample('patient_sample', id), input);
      const visit = Object.assign(
        db.visits.find(({id}) => id === sample.visitId), {mrid, collectedAt}
      );
      sample.isApproved = sample.isApproved || manuallyApproved;
      sample.reports = newReports(
        ['pdf', 'docx', 'txt', 'json'], `patient-${id}-updated`
      ).concat(sample.reports);
      return {
        updatedPatientVisit: visitNode(visit),
        updatedPatientSample: sampleNode(sample)
      };
    },
    createPositiveControl({sequence, filename, ...values}) {
      const created = {
        id: newId(), enteredAt: now, isApproved: true, ...values,
        sequence: {
          id: newId(), naseq: sequence, filename, subtype: 'B',
          genes: ['PR', 'RT']
        }
      };
      created.reports = newReports(['json'], `posctl-${created.id}`);
      db.positiveControls.push(created);
      return {positiveControl: withLatest(created)};
    },
    createProficiencySample({sequence, filename, ...values}) {
      const created = {
        id: newId(), enteredAt: now, isApproved: true, ...values,
        sequence: {
          id: newId(), naseq: sequence, filename, subtype: 'B',
          genes: ['PR', 'RT']
        }
      };
      created.reports = newReports(['pdf', 'json'], `profsample-${created.id}`);
      db.proficiencySamples.push(created);
      return {proficiencySample: withLatest(created)};
    },
    updateProficiencySample({id, sequence, filename, ...values}) {
      const sample = Object.assign(
        findSample('proficiency_sample', id), values
      );
      Object.assign(sample.sequence, {naseq: sequence, filename});
      sample.reports = newReports(
        ['pdf', 'json'], `profsample-${id}-updated`
      ).concat(sample.reports);
      return {updatedProficiencySample: withLatest(sample)};
    },
    generateReport({type, uid}) {
      const sample = findSample(type, uid);
      sample.reports = newReports({
        patient_sample: ['pdf', 'docx', 'txt', 'json'],
        proficiency_sample: ['pdf', 'json'],
        positive_control: ['json']
      }[type], `${type}-${uid}-generated`).concat(sample.reports);
      const field = type.replace(/_(\w)/, (_, letter) => letter.toUpperCase());
      return {
        [field]: type === 'patient_sample' ?
          sampleNode(sample) : withLatest(sample)
      };
    },
    deleteReport({type, uid, reportIds}) {
      const sample = findSample(type, uid);
      sample.reports = sample.reports.filter(({id}) => !reportIds.includes(id));
      return {deletedReportIds: reportIds};
    },
    previewPatientReport: () => ({
      data: JSON.stringify(require('./qc-reports').patient)
    }),
    previewProficiencySampleReport: () => ({
      data: JSON.stringify(require('./qc-reports').profsample)
    })
  };
  return {viewer, mutations};
}

/**
 * @param db - database of createDatabase()
 * @param now - time stamp of created records
 * @returns `execute`, which answers the body of a request, and the logs
 */
module.exports = function createGraphQL(db, now) {
  const {viewer, mutations} = createResolvers(db, now);
  const queryLog = new Set();
  const mutationLog = [];

  const rootFields = {};
  for (const [name, field] of Object.entries(viewer)) {
    if (typeof field !== 'function' || name === 'viewer') {
      rootFields[name] = field;
      continue;
    }
    rootFields[name] = args => {
      queryLog.add(`${name}(${JSON.stringify(clean(args))})`);
      return field(args);
    };
  }
  rootFields.viewer = () => rootFields;
  for (const [name, mutate] of Object.entries(mutations)) {
    rootFields[name] = ({input}) => {
      mutationLog.push([name, clean(input)]);
      return mutate(JSON.parse(JSON.stringify(input)));
    };
  }

  async function execute({query, variables}) {
    return graphql({
      schema, source: query, variableValues: variables, rootValue: rootFields
    });
  }

  return {execute, queryLog, mutationLog};
};
