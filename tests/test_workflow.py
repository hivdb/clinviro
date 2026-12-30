"""One long story, told through the GraphQL API as the frontend uses it.

The tests share one database and run in the order of this file. Each compares
the answers of the server with expected/test_workflow/*.json, which were
recorded from the backend before its upgrade (Python 3.9, Flask 1,
graphene 2, SQLAlchemy 1.4). All people and records are made up.
"""
import io
import json

import pytest
import sqlalchemy as sa
from freezegun import freeze_time

from .conftest import empty_tables
from .operations import QUERIES, mutation

EMAIL = 'tester@example.com'
PASSWORD = 'correct horse'

# ids handed from one test to the later ones
ids = {}


class Api:

    def __init__(self, app, browser):
        self.app = app
        self.browser = browser
        self.count = 0

    def post(self, query, variables=None):
        response = self.browser.post(
            '/graphql',
            data=json.dumps({'query': query, 'variables': variables or {}}),
            content_type='application/json')
        return response.status_code, json.loads(response.data)

    def query(self, name, /, **variables):
        status, result = self.post(QUERIES[name], variables)
        assert status == 200, result
        assert not result.get('errors'), result
        return result['data']['viewer']

    def mutate(self, name, /, **input_):
        self.count += 1
        input_['clientMutationId'] = str(self.count)
        status, result = self.post(mutation(name), {'input': input_})
        assert status == 200, result
        assert not result.get('errors'), result
        return result['data'][name]

    def login(self):
        result = self.mutate('loginUser', email=EMAIL, password=PASSWORD)
        assert result['userAuthenticated'] is True

    def refresh_search(self):
        with self.app.app_context():
            self.app.es.indices.refresh(index='patient-index')


@pytest.fixture(scope='module')
def api(app, browser):
    with app.app_context():
        empty_tables(app)
    return Api(app, browser)


@pytest.fixture(autouse=True)
def clock(request):
    """Each test runs at the fixed time given by its `at` marker"""
    when = request.node.get_closest_marker('at').args[0]
    with freeze_time(when, tick=False):
        yield


def at(when):
    return pytest.mark.at(when)


def sample_input(**changes):
    result = {
        'testCode': 'AVRT', 'specimenType': 'plasma', 'sequence': None,
        'filename': None, 'vnum': None, 'amplifiable': True,
        'physicianId': ids['physician'], 'clinicId': ids['clinic'],
        'notes': '', 'labnotes': '', 'receivedAt': None}
    result.update(changes)
    return result


@at('2026-03-02 17:00:00')
def test_login(app, api, cli, expect):
    with app.app_context():
        # the documented way to add users stores des_crypt hashes
        app.db.session.execute(sa.text(
            'INSERT INTO tbl_users (email, password, created_at) VALUES '
            "('{}', 'STfODi7jJe0Ys', '2026-03-01 00:00:00+00')"
            .format(EMAIL)))
        app.db.session.commit()
    cli('patients', 'create-index', '--autoremove')
    cli('makeblastdb')
    expect('login-before', [
        api.query('login-state'),
        api.query('version'),
        api.mutate('loginUser', email='nobody@example.com', password='x'),
        api.mutate('loginUser', email=EMAIL, password='wrong'),
        api.query('login-state'),
    ])
    expect('login-after', [
        api.mutate('loginUser', email=EMAIL, password=PASSWORD),
        api.query('login-state'),
    ])
    with app.app_context():
        # the first login replaces the old hash by a stronger one
        user = app.models.User.query.filter_by(email=EMAIL).one()
        assert user.password.hash.startswith(b'$pbkdf2-sha512$')
    expect('login-again', [
        api.mutate('logoutUser'),
        api.query('login-state'),
        api.mutate('loginUser', email=EMAIL, password=PASSWORD),
    ])


@at('2026-03-02 17:05:00')
def test_clinics_and_physicians(api, expect):
    clinics = [api.mutate('createClinic', name=name) for name in (
        'Sample Clinic', 'Müller Sons Clinic', 'another clinic')]
    physicians = [
        api.mutate('createPhysician', lastname=last, firstname=first)
        for last, first in (('Example', 'Eve'), ("O'Test", 'Zoë'),
                            ('Mononym', ''))]
    expect('clinics-and-physicians', [clinics, physicians])
    ids['clinic'] = clinics[0]['clinic']['id']
    ids['clinic2'] = clinics[1]['clinic']['id']
    ids['physician'] = physicians[0]['physician']['id']
    ids['physician2'] = physicians[1]['physician']['id']
    ids['physician3'] = physicians[2]['physician']['id']


@at('2026-03-02 17:10:00')
def test_patients(api, expect):
    results = []
    for key, last, first, birthday, mrids in (
            ('a', 'Alpha', 'Ann', '1970-01-31', ['M-1001', 'M-1002']),
            ('b', 'Alphb', 'Ann', '1971-02-28', ['M-2001']),
            ('c', 'Gamma-Ray', 'Señor Čapek', '1955-12-01', ['M-3001'])):
        results.append(api.mutate(
            'createPatient', lastname=last, firstname=first,
            birthday=birthday, mrids=mrids))
        ids[key] = results[-1]['patient']['ptnum']
    api.refresh_search()
    results.append(api.query('patients', first=10))
    results.append(api.query('patients', first=10, nameFuzzymatch='alpha an'))
    results.append(api.query('patients', first=1, nameFuzzymatch='alpha'))
    results.append(api.query('patients', first=10, nameFuzzymatch='nobody'))
    results.append(api.query('patients', first=10, mrid='M-2001'))
    expect('patients', results)


def add_sample(api, patient, mrid, collected_at, **sample):
    result = api.mutate(
        'createPatientVisit', ptnum=ids[patient], mrid=mrid,
        collectedAt=collected_at, sample=sample_input(**sample))
    return result


@at('2026-03-02 18:00:00')
def test_preview_new_patient(api, sequences, expect):
    before = api.query('patients', first=10)
    result = api.mutate(
        'previewPatientReport', lastname='Preview', firstname='Pat',
        birthday='1980-05-05', mrid='M-9999', collectedAt='2026-02-27',
        sample=sample_input(
            sequence=sequences['a2_prrt'], filename='preview.fasta',
            vnum='26V-0', receivedAt='2026-02-28', notes='line 1\nline 2',
            labnotes='lab only'))
    expect('preview-new-patient', result)
    # a preview stores nothing
    assert api.query('patients', first=10) == before


@at('2026-03-02 18:10:00')
def test_first_samples(api, sequences, expect):
    results = [
        add_sample(api, 'a', 'M-1001', '2024-01-10', vnum='24V-1',
                   sequence=sequences['a1_prrt'], filename='a1.fasta',
                   receivedAt='2024-01-12', notes='First <sample> & more',
                   labnotes='ok'),
        # same visit, other test code
        add_sample(api, 'a', 'M-1001', '2024-01-10', vnum='24V-1',
                   testCode='AVIN', sequence=sequences['a_in'],
                   filename='a_in.fasta', receivedAt='2024-01-12'),
        # nothing to sequence
        add_sample(api, 'a', 'M-1002', '2025-01-10', vnum='25V-2',
                   amplifiable=False, receivedAt='2025-01-11',
                   notes='Unable to amplify', labnotes='NB on Gel'),
        add_sample(api, 'c', 'M-3001', '2026-02-01', vnum='26V-3',
                   sequence=sequences['c_prrt'], filename='c.fasta',
                   receivedAt='2026-02-02', clinicId=ids['clinic2'],
                   physicianId=ids['physician2']),
    ]
    ids['visit_a1'] = results[0]['patientVisit']['id']
    ids['visit_a2'] = results[2]['patientVisit']['id']
    ids['visit_c'] = results[3]['patientVisit']['id']
    ids['sample_a1'] = results[0]['patientSample']['id']
    ids['sample_a_in'] = results[1]['patientSample']['id']
    ids['sample_a2'] = results[2]['patientSample']['id']
    ids['sample_c'] = results[3]['patientSample']['id']
    expect('first-samples', results)


@at('2026-03-03 18:00:00')
def test_later_samples(api, cli, sequences, expect):
    """The next day: comparison with earlier sequences and other patients"""
    api.login()
    cli('makeblastdb')
    results = [
        add_sample(api, 'a', 'M-1001', '2026-02-20', vnum='26V-4',
                   sequence=sequences['a2_prrt'], filename='a2.fasta',
                   receivedAt='2026-02-21'),
        # very different from the earlier samples of the same patient
        add_sample(api, 'a', 'M-1001', '2026-02-25', vnum='26V-5',
                   sequence=sequences['a3_prrt_far'], filename='a3.fasta',
                   receivedAt='2026-02-26'),
        # the same sequence in another patient: suspected mix-up
        add_sample(api, 'b', 'M-2001', '2026-02-20', vnum='26V-6',
                   sequence=sequences['b_same_as_a1'], filename='b1.fasta',
                   receivedAt='2026-02-21', physicianId=ids['physician3']),
        add_sample(api, 'b', 'M-2001', '2026-02-25', vnum='26V-7',
                   sequence=sequences['b_near_a1'], filename='b2.fasta',
                   receivedAt='2026-02-26'),
    ]
    ids['sample_a4'] = results[0]['patientSample']['id']
    ids['visit_a4'] = results[0]['patientVisit']['id']
    ids['visit_b1'] = results[2]['patientVisit']['id']
    ids['sample_b1'] = results[2]['patientSample']['id']
    expect('later-samples', results)


@at('2026-03-03 18:10:00')
@pytest.mark.parametrize('name', [
    'insertion', 'deletion', 'stop_and_mixtures', 'frameshift', 'partial_rt',
    'with_blanks'])
def test_difficult_sequences(api, sequences, expect, name):
    expect('sequence-' + name, api.mutate(
        'previewPatientReport', ptnum=ids['c'], lastname='Gamma-Ray',
        firstname='Señor Čapek', birthday='1955-12-01', mrid='M-3001',
        collectedAt='2026-03-01', sample=sample_input(
            sequence=sequences[name], filename=name + '.fasta',
            vnum='26V-' + name, receivedAt='2026-03-02')))


@at('2026-03-03 18:20:00')
def test_positive_controls(app, api, sequences, expect):
    def create(sequence, lot='261111', when='POSCTL 1'):
        return api.mutate(
            'createPositiveControl', note=when, lotNumber=lot,
            testCode='AVRT', specimenType='plasma',
            sequence=sequences[sequence], filename=sequence + '.fasta',
            labnotes='control')['positiveControl']['id']
    first = create('posctl')
    results = [first, api.query('one-positive-control', id=first)]
    with app.app_context():
        # approving a new lot is done by hand in the database
        db = app.db
        posctl = app.models.PositiveControl.query.one()
        for report in posctl.reports:
            report.status = 'approved'
        db.session.commit()
    for sequence in ('posctl', 'posctl_changed'):
        uid = create(sequence, when='POSCTL ' + sequence)
        results += [uid, api.query('one-positive-control', id=uid)]
    results.append(api.query('positive-controls', first=10))
    results.append(api.query(
        'positive-controls', first=10,
        enteredAfter='2026-03-03T00:00:00.000Z',
        enteredBefore='2026-03-04T00:00:00.000Z'))
    results.append(api.query(
        'positive-controls', enteredBefore='2026-03-03T00:00:00.000Z'))
    ids['posctl'] = first
    expect('positive-controls', results)


@at('2026-03-03 18:30:00')
def test_proficiency_samples(api, sequences, expect):
    def fields(**changes):
        result = {'name': 'Panel 1', 'source': 'CAP', 'vnum': 'PT-1',
                  'testCode': 'AVRT', 'sequence': sequences['prof'],
                  'filename': 'prof.fasta', 'notes': None, 'labnotes': None,
                  'receivedAt': '2026-03-01'}
        result.update(changes)
        return result
    results = [
        api.mutate('previewProficiencySampleReport', **fields()),
        api.query('proficiency-samples', first=10),
        api.mutate('createProficiencySample', **fields()),
        api.mutate('createProficiencySample', **fields(
            source='VQA', vnum='VQ-2', testCode='AVIN',
            sequence=sequences['prof_in'], receivedAt='2025-11-01')),
    ]
    uid = results[2]['proficiencySample']['id']
    ids['prof'] = uid
    ids['prof_in'] = results[3]['proficiencySample']['id']
    results += [
        api.query('one-proficiency-sample', id=uid),
        api.mutate('updateProficiencySample', id=uid, **fields(
            name='Panel 1b', sequence=sequences['posctl'],
            filename='changed.fasta', labnotes='changed')),
        api.query('one-proficiency-sample', id=uid),
        api.query('proficiency-samples', first=1),
        api.query('proficiency-samples', source='VQA'),
        api.query('proficiency-samples', vnumPrefix='pt'),
        api.query('proficiency-samples', vnumPrefix='p%'),
        api.query('proficiency-samples',
                  receivedAfter='2026-01-01T00:00:00.000Z',
                  receivedBefore='2026-12-31T00:00:00.000Z'),
    ]
    expect('proficiency-samples', results)


@at('2026-03-03 19:00:00')
def test_update_patient(api, expect):
    base = {'ptnum': ids['a'], 'firstname': 'Ann', 'birthday': '1970-01-31'}
    results = [
        api.mutate('updatePatient', lastname='Alpha-Omega',
                   newMrids=['M-1003'], mergeMrids=[], **base),
        api.mutate('updatePatient', lastname='Alpha-Omega', newMrids=[],
                   mergeMrids=[{'mridFrom': 'M-1001', 'mridTo': 'M-1003'}],
                   **base),
        api.mutate('updatePatient', lastname='Alpha-Omega', newMrids=[],
                   mergeMrids=[], **base),
    ]
    api.refresh_search()
    results.append(api.query('patients', first=10, nameFuzzymatch='omega'))
    expect('update-patient', results)


@at('2026-03-03 19:10:00')
def test_update_sample(api, sequences, expect):
    results = [
        api.mutate(
            'updatePatientSample', id=ids['sample_c'], mrid='M-3001',
            collectedAt='2026-02-03', sample=sample_input(
                sequence=sequences['c_prrt'], filename='c-renamed.fasta',
                vnum='26V-3x', receivedAt='2026-02-04', notes='edited',
                clinicId=ids['clinic'], physicianId=ids['physician'])),
        # becomes amplifiable
        api.mutate(
            'updatePatientSample', id=ids['sample_a2'], mrid='M-1002',
            collectedAt='2025-01-10', manuallyApproved=True,
            sample=sample_input(
                sequence=sequences['a1_prrt'], filename='late.fasta',
                vnum='25V-2', receivedAt='2025-01-11')),
        api.query('one-sample', visitId=ids['visit_c']),
        api.query('one-sample', visitId=ids['visit_a2']),
    ]
    expect('update-sample', results)


@at('2026-03-03 20:00:00')
def test_generate_and_delete_reports(app, api, expect):
    results = []
    for kind, uid in (('patient_sample', ids['sample_a4']),
                      ('patient_sample', ids['sample_a2']),
                      ('proficiency_sample', ids['prof']),
                      ('positive_control', ids['posctl'])):
        results.append(api.mutate(
            'generateReport', type=kind, uid=uid, isRegeneratedReport=True))
    results.append(api.query(
        'patient-reports', ptnum=ids['a'], visitId=ids['visit_a4']))
    visit = results[-1]['patientVisits']['edges'][0]['node']
    report_ids = [r['id'] for r in visit['samples'][0]['reports'][:4]]
    results.append(api.mutate(
        'deleteReport', type='patient_sample', uid=ids['sample_a4'],
        reportIds=report_ids + ['99999']))
    # belongs to another sample, so it is not deleted
    results.append(api.mutate(
        'deleteReport', type='patient_sample', uid=ids['sample_c'],
        reportIds=[visit['samples'][0]['reports'][4]['id']]))
    results.append(api.query(
        'patient-reports', ptnum=ids['a'], visitId=ids['visit_a4']))
    expect('generate-and-delete-reports', results)


@at('2026-03-04 18:00:00')
def test_queries(app, api, cli, sequences, expect):
    with app.app_context():
        # the clock of the tests stands still, but the order of the logs
        # has to be certain
        app.db.session.execute(sa.text(
            'UPDATE tbl_audit_logs '
            "SET created_at = created_at - id * interval '1 millisecond'"))
        app.db.session.commit()
    api.login()
    cli('makeblastdb')
    calls = [
        ('form-options', {}),
        ('form-options', {'ptnum': ids['a']}),
        ('form-options', {'ptnum': ids['c']}),
        ('new-sample', {'ptnum': ids['a']}),
        ('one-sample', {'visitId': ids['visit_a1']}),
        ('one-patient', {'ptnum': ids['a']}),
        ('one-patient', {'ptnum': '99999'}),
        ('daily-reports', {'first': 100,
                           'start': '2026-03-01T08:00:00.000Z',
                           'end': '2026-03-08T08:00:00.000Z',
                           'sampleIds': []}),
        ('daily-reports', {'first': 2, 'sampleIds': [
            ids['sample_a1'], ids['sample_a2'], ids['sample_b1']]}),
        ('daily-reports', {'first': 5,
                           'start': '2026-03-03T00:00:00-08:00'}),
        ('patient-reports', {'ptnum': ids['b'], 'visitId': ids['visit_b1']}),
        ('visits', {'first': 2}),
        ('visits', {'last': 2}),
        ('visits', {'orderBy': ['ptnum_desc', 'collected_at_asc']}),
        ('visits', {'orderBy': ['collected_at_desc'], 'first': 3}),
        ('visits', {'namePrefix': 'alph'}),
        ('visits', {'namePrefix': 'alpha, ann'}),
        ('visits', {'clinicPrefix': 'sample'}),
        ('visits', {'mrid': 'M-2001'}),
        ('visits', {'ptnums': [ids['b'], ids['c']]}),
        ('visits', {'collectedAtStart': '2026-02-01T00:00:00',
                    'collectedAtEnd': '2026-02-20T00:00:00'}),
        ('visits', {'receivedAtStart': '2026-02-26T00:00:00Z'}),
        ('visits', {'receivedAtEnd': '2025-02-26T00:00:00Z'}),
        ('patients-by', {'namePrefix': 'alph'}),
        ('patients-by', {'birthdayStart': '1960-01-01T00:00:00Z'}),
        ('patients-by', {'birthdayEnd': '1960-01-01T00:00:00Z'}),
        ('names', {'prefix': 'o'}),
        ('audit-logs', {'first': 3}),
        ('audit-logs', {}),
        ('audit-logs', {'userId': '1', 'first': 1}),
        ('audit-logs', {'userId': '2'}),
        ('node', {'id': ids['clinic']}),
        ('node', {'id': ids['visit_a1']}),
        ('similar-sequences', {}),
        ('similar-sequences', {'naseq': sequences['a1_prrt']}),
        ('similar-sequences', {'naseq': sequences['a1_prrt'],
                               'ptnumExclude': ids['a']}),
        ('similar-sequences', {'naseq': sequences['a1_prrt'],
                               'enteredBefore': '2026-03-03T00:00:00.000Z'}),
        ('similar-sequences', {'naseq': sequences['posctl'],
                               'removePositiveControls': True}),
        ('similar-sequences', {'sequenceId': '1'}),
        # explicit nulls count as arguments that were left out
        ('form-options', {'ptnum': None}),
        ('patients', {'first': 2, 'nameFuzzymatch': None, 'mrid': None}),
        ('daily-reports', {'first': 3, 'start': None, 'end': None,
                           'sampleIds': None}),
        ('positive-controls', {'first': 2, 'enteredAfter': None,
                               'enteredBefore': None}),
        ('proficiency-samples', {'vnumPrefix': None, 'first': 1,
                                 'source': None, 'receivedAfter': None,
                                 'receivedBefore': None}),
        ('visits', dict.fromkeys((
            'namePrefix', 'clinicPrefix', 'mrid', 'ptnums', 'orderBy',
            'collectedAtStart', 'receivedAtEnd', 'first', 'after', 'last',
            'before'))),
        ('patients-by', {'namePrefix': None, 'birthdayEnd': None}),
        ('names', {'prefix': None}),
        ('audit-logs', {'userId': None, 'first': 1}),
        ('similar-sequences', {
            'sequenceId': None, 'naseq': sequences['posctl'],
            'enteredBefore': None, 'removePositiveControls': None,
            'ptnumExclude': None}),
    ]
    page = api.query('visits', first=2)['patientVisits']['pageInfo']
    calls.append(('visits', {'first': 2, 'after': page['endCursor']}))
    calls.append(('visits', {'last': 1, 'before': page['endCursor']}))
    expect('queries', [
        {'operation': name, 'variables': variables,
         'data': api.query(name, **variables)}
        for name, variables in calls])


def read_docx(content):
    from docx import Document
    doc = Document(io.BytesIO(content))
    return {
        'paragraphs': [[p.style.name, p.text] for p in doc.paragraphs],
        'tables': [{
            'style': table.style.name,
            'rows': [[cell.text for cell in row.cells] for row in table.rows]
        } for table in doc.tables]}


def read_pdf(content):
    from pdfminer.high_level import extract_text
    pages = extract_text(io.BytesIO(content)).split('\f')
    return [' '.join(page.split()) for page in pages if page.strip()]


def download(api, reports):
    """Fetch reports the way the frontend does"""
    result = {}
    for report in reports:
        stored = json.loads(report['content'])
        path = '/depot/' + stored['path']
        response = api.browser.get(path)
        assert response.status_code == 200
        content = response.data
        saved = api.browser.get(path + '?download=1')
        assert saved.data == content
        kind = report['contentType']
        result[kind] = {
            'headers': [response.headers.get(key) for key in (
                'Content-Type', 'Content-Disposition')],
            'download': saved.headers.get('Content-Disposition'),
            'content': {
                'docx': read_docx, 'pdf': read_pdf, 'json': json.loads,
                'txt': lambda data: data.decode('utf-8').splitlines()
            }[kind](content)}
    return result


@at('2026-03-04 18:10:00')
@pytest.mark.parametrize('name', [
    'sample_a1', 'sample_a_in', 'sample_a2', 'sample_a4', 'sample_c'])
def test_report_files(api, expect, name):
    visits = api.query('daily-reports', first=1, sampleIds=[ids[name]])
    samples = visits['patientVisits']['edges'][0]['node']['samples']
    sample, = [s for s in samples if s['id'] == ids[name]]
    result = download(api, sample['latestReports'])
    assert sorted(result) == ['docx', 'json', 'pdf', 'txt']
    expect('files-' + name, result)


@at('2026-03-04 18:15:00')
def test_proficiency_report_files(api, expect):
    result = api.query('one-proficiency-sample', id=ids['prof_in'])
    sample = result['proficiencySamples']['edges'][0]['node']
    result = download(api, sample['reports'])
    assert sorted(result) == ['json', 'pdf']
    expect('files-prof_in', result)


@at('2026-03-04 18:20:00')
def test_depot_access(app, api):
    visits = api.query('daily-reports', first=1, sampleIds=[ids['sample_a1']])
    sample = visits['patientVisits']['edges'][0]['node']['samples'][0]
    path = '/depot/' + json.loads(
        sample['latestReports'][0]['content'])['path']
    assert api.browser.get(path).status_code == 200
    assert app.test_client().get(path).status_code == 401
    assert api.browser.get('/depot/default/nothing').status_code == 404
    assert api.browser.head(path).status_code == 200


@at('2026-03-04 18:30:00')
def test_commands(app, api, cli, sequences, expect, tmp_path):
    def run(name, *args):
        target = tmp_path / name
        result = cli(name, *args, str(target))
        assert result.exit_code == 0, result.output
        with open(str(target)) as fp:
            return fp.read().splitlines()

    period = ['--start-date', '2024-01-01', '--stop-date', '2026-03-31']
    results = {
        'search': cli('patients', 'search', 'alphb', 'ann').output,
        'makeblastdb': cli('makeblastdb').exit_code,
        'export2hivdb': run('export2hivdb', *period),
        'export2hivdb-one': run('export2hivdb', '--ptnum', ids['b'], *period),
        'make-indel-report': run('make-indel-report', *period),
        'update-subtypes': cli('update-subtypes').output.splitlines()[-1:],
    }
    ptids = tmp_path / 'ptids.csv'
    ptids.write_text('ptnum,ptid\n{},5001\n{},5002\n{},5003\n'.format(
        ids['a'], ids['b'], ids['c']))
    assert cli('importptid', str(ptids)).exit_code == 0
    rows = tmp_path / 'rows.csv'
    rows.write_text('x,ptnum\nfirst,{}\nsecond,{}\n'.format(
        ids['c'], ids['a']))
    results['ptnum2ptid'] = run(
        'ptnum2ptid', '--first-line-header', '--column-index', '2',
        '--file-type', 'csv', str(rows))
    results['with-ptid'] = run('export2hivdb', *period)[:4]
    expect('commands', results)


@at('2026-03-04 19:00:00')
def test_errors(api, expect):
    """Status codes, and the data left beside an error"""
    def shape(status, result):
        assert all(e['message'] for e in result['errors'])
        return {'status': status, 'data': result.get('data'),
                'errors': len(result['errors'])}
    expect('errors', [shape(*api.post(*call)) for call in (
        # not a valid operation
        ('query { viewer { nothing } }', None),
        ('query {', None),
        ('', None),
        (mutation('createClinic'), {'input': {}}),
        (mutation('createPatient'), {'input': {
            'lastname': 'x', 'firstname': 'y', 'birthday': 'not a date',
            'mrids': []}}),
        # refused by the database
        (mutation('generateReport'), {'input': {
            'type': 'patient_sample', 'uid': '99999',
            'isRegeneratedReport': True}}),
    )])
    # the session is usable after an error
    duplicate = {'input': {'name': 'Sample Clinic'}}
    status, result = api.post(mutation('createClinic'), duplicate)
    assert status == 200
    assert result['data'] == {'createClinic': None}
    assert 'duplicate key' in result['errors'][0]['message']
    assert api.query('names', prefix='sample')['clinics']['edges']


@at('2026-03-04 19:10:00')
def test_sierra_failure(api, sierra, sequences):
    """Nothing is stored when Sierra is unavailable"""
    before = api.query('visits')
    sierra.failure = 502, b'<html>Bad gateway</html>'
    try:
        status, result = api.post(mutation('createPatientVisit'), {'input': {
            'ptnum': ids['c'], 'mrid': 'M-3001', 'collectedAt': '2026-03-04',
            'sample': sample_input(
                sequence=sequences['c_prrt'], filename='x', vnum='26V-9',
                receivedAt='2026-03-04')}})
    finally:
        sierra.failure = None
    assert status == 200
    assert result['data'] == {'createPatientVisit': None}
    assert len(result['errors']) == 1
    assert api.query('visits') == before


@at('2026-03-04 19:20:00')
def test_login_required(app, expect):
    stranger = Api(app, app.test_client())
    results = []
    for name, variables in (
            ('patients', {}), ('visits', {}), ('names', {}),
            ('positive-controls', {}), ('proficiency-samples', {}),
            ('audit-logs', {}), ('similar-sequences', {'naseq': 'ACGT'})):
        _, result = stranger.post(QUERIES[name], variables)
        assert not any((result['data']['viewer'] or {}).values())
        results.append([name, len(result['errors']),
                        result['errors'][0]['message'][:60]])
    for name, input_ in (
            ('createClinic', {'name': 'x'}),
            ('createPatient', {'lastname': 'x', 'firstname': 'x',
                               'birthday': '2000-01-01', 'mrids': []}),
            ('deleteReport', {'type': 'patient_sample', 'uid': '1',
                              'reportIds': ['1']})):
        _, result = stranger.post(mutation(name), {'input': input_})
        assert result['data'] == {name: None}
        results.append([name, len(result['errors']),
                        result['errors'][0]['message'][:60]])
    expect('login-required', results)


@at('2026-03-05 04:00:01')
def test_session_expires(api):
    """A session ends eight hours after the last request"""
    assert api.query('login-state')['userAuthenticated'] is False
