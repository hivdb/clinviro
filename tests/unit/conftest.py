from datetime import date, datetime, timezone

import pytest

from ..conftest import empty_tables


class Factory:
    """Makes records with made-up data; each call can change the fields"""

    def __init__(self, app):
        self.db = app.db
        self.models = app.models

    def save(self, *records):
        self.db.session.add_all(records)
        self.db.session.commit()
        return records[0]

    def clinic(self, name='Sample Clinic'):
        return self.save(self.models.Clinic(name=name, is_active=True))

    def physician(self, lastname='Example', firstname='Eve'):
        return self.save(self.models.Physician(
            lastname=lastname, firstname=firstname))

    def patient(self, lastname='Alpha', firstname='Ann', mrids=('M-1',),
                **fields):
        return self.save(self.models.Patient(
            lastname=lastname, firstname=firstname,
            birthday=date(1970, 1, 31),
            created_at=datetime(2024, 1, 1, tzinfo=timezone.utc),
            medical_records=[
                self.models.MedicalRecord(mrid=mrid) for mrid in mrids],
            **fields))

    def visit(self, patient, collected_at=date(2024, 1, 10)):
        return self.save(self.models.PatientVisit(
            patient=patient, mrid=patient.medical_records[0].mrid,
            collected_at=collected_at))

    def sequence(self, naseq='CCTCAA'):
        return self.save(self.models.Sequence(
            naseq=naseq, subtype='B', genes=['PR'], filename='x.fasta'))

    def sample(self, visit, vnum='24V-1', **fields):
        values = {
            'test_code': 'AVRT', 'specimen_type': 'plasma',
            'amplifiable': True, 'received_at': date(2024, 1, 12),
            'entered_at': datetime(2024, 1, 12, 18, tzinfo=timezone.utc)}
        values.update(fields)
        if values['amplifiable'] and 'sequence' not in values:
            values['sequence'] = self.sequence()
        return self.save(self.models.PatientSample(
            visit=visit, vnum=vnum, **values))

    def user(self, email='tester@example.com'):
        return self.save(self.models.User(
            email=email, password='secret',
            created_at=datetime(2024, 1, 1, tzinfo=timezone.utc)))


@pytest.fixture
def context(app):
    with app.app_context():
        yield app


@pytest.fixture
def make(context):
    """A database without records, and a factory to fill it"""
    empty_tables(context)
    yield Factory(context)
    context.db.session.rollback()
    context.db.session.remove()


@pytest.fixture
def graphql(app, make):
    """Send a query as a user who is signed in"""
    browser = app.test_client()
    user_id = str(make.user().id)
    with browser.session_transaction() as session:
        session['_user_id'] = user_id
        session['_fresh'] = True

    def send(query, **variables):
        response = browser.post(
            '/graphql', json={'query': query, 'variables': variables})
        result = response.get_json()
        assert 'errors' not in result, result
        return result['data']
    return send
