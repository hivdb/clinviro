"""Arguments of the API that the frontend does not use at the moment"""
from datetime import date, datetime, timezone

import pytest

VISITS = '''query($%s: %s) { viewer { patientVisits(%s: $%s) {
  edges { node { mrid collectedAt } } } } }'''


@pytest.fixture
def visits(make, graphql):
    """Two visits of different patients, and a function to search for them"""
    for last, first, clinic, day in (
            ('Alpha', 'Ann', 'North Clinic', 10),
            ('Beta', 'Bob', 'South Clinic', 20)):
        visit = make.visit(make.patient(last, first, mrids=['M-' + last]),
                           date(2024, 1, day))
        make.sample(visit, clinic=make.clinic(clinic),
                    received_at=date(2024, 1, day + 1))

    def search(name, kind, value):
        query = VISITS % (name, kind, name, name)
        data = graphql(query, **{name: value})
        return [edge['node']['mrid'] for edge
                in data['viewer']['patientVisits']['edges']]
    return search


@pytest.mark.parametrize('name, kind, value, expected', [
    ('ptnums', '[ID]', ['1'], ['M-Alpha']),
    ('ptnums', '[ID]', [], ['M-Alpha', 'M-Beta']),
    ('ids', '[ID]', ['2'], ['M-Beta']),
    ('namePrefix', 'String', 'alp', ['M-Alpha']),
    ('namePrefix', 'String', 'Bob', ['M-Beta']),
    ('clinicPrefix', 'String', 'south', ['M-Beta']),
    ('mrid', 'String', 'M-Alpha', ['M-Alpha']),
    ('collectedAtStart', 'DateTime', '2024-01-15T00:00:00', ['M-Beta']),
    ('collectedAtEnd', 'DateTime', '2024-01-15T00:00:00', ['M-Alpha']),
    ('receivedAtStart', 'DateTime', '2024-01-15T00:00:00', ['M-Beta']),
])
def test_visits(visits, name, kind, value, expected):
    assert visits(name, kind, value) == expected


def test_audit_logs(make, graphql):
    user = make.models.User.query.one()
    other = make.user('other@example.com')
    make.save(*[make.models.AuditLog(one, 'CREATE', 'CLINIC', {'by': one.id})
                for one in (user, other)])
    query = '''query($id: ID) { viewer { auditLogs(userId: $id) {
      edges { node { payload } } } } }'''
    logs = graphql(query, id=str(other.id))['viewer']['auditLogs']['edges']
    assert len(logs) == 1
    assert len(graphql(query)['viewer']['auditLogs']['edges']) == 2


@pytest.mark.parametrize('kind', ['patient_sample', 'proficiency_sample',
                                  'positive_control'])
def test_delete_report(make, graphql, kind):
    models = make.models
    when = datetime(2024, 1, 1, tzinfo=timezone.utc)
    own, foreign = [models.Report(
        status='pending', content_type='pdf', created_at=when)
        for _ in range(2)]
    if kind == 'patient_sample':
        sample = make.sample(make.visit(make.patient()), reports=[own])
    elif kind == 'proficiency_sample':
        sample = make.save(models.ProficiencySample(
            name='Panel', source='VQA', vnum='VQ-1', test_code='AVRT',
            received_at=date(2024, 1, 1), entered_at=when, reports=[own]))
    else:
        sample = make.save(models.PositiveControl(
            note='POSCTL', lot_number='1', test_code='AVRT',
            specimen_type='plasma', entered_at=when, reports=[own]))
    make.save(foreign)
    own_id, foreign_id = str(own.id), str(foreign.id)
    result = graphql(
        '''mutation($input: DeleteReportInput!) {
          deleteReport(input: $input) { deletedReportIds } }''',
        input={'type': kind, 'uid': str(sample.id),
               'reportIds': [own_id, foreign_id]})
    # the report of another sample stays
    assert result['deleteReport']['deletedReportIds'] == [own_id]
    make.db.session.expire_all()
    assert [str(r.id) for r in models.Report.query] == [foreign_id]
    log = models.AuditLog.query.one()
    assert (log.operation_type.value, log.target.value) == \
        ('DELETE', 'REPORT')


def test_variables_of_forms(app):
    query = '{ viewer { userAuthenticated } }'
    client = app.test_client()
    for variables, status in (('{"a": null}', 200), ('{', 400), ('[1]', 400)):
        response = client.post(
            '/graphql', data={'query': query, 'variables': variables})
        assert response.status_code == status, variables


def test_late_extensions_run_at_once(app):
    """The app exists already, so there is nothing to wait for"""
    from clinviro.app import app_extension
    seen = []

    @app_extension
    def register(one):
        seen.append(one)
        return one
    assert seen == [app]
