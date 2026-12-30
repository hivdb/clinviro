from datetime import date, datetime, timezone

import pytest


@pytest.fixture
def hit(context):
    """One result of BLAST"""
    from clinviro.models.blastdb import BlastResult

    def create(patient_sample_id=None, proficiency_sample_id=None,
               positive_control_id=None, sequence_id=1, pident=99.0):
        return BlastResult(
            sequence_id, patient_sample_id, proficiency_sample_id,
            positive_control_id, datetime.now(timezone.utc), pident, 900, 9)
    return create


def test_similar_patients(make, hit):
    """Similar names or shared record numbers mean the same person"""
    ann = make.patient('Alpha', 'Ann', mrids=['M-1', 'M-2'])
    result = hit(make.sample(make.visit(ann)).id)

    def similar(*args, **kwargs):
        return result.is_patient_similar_to(make.patient(*args, **kwargs))
    assert result.is_patient_similar_to(ann)
    assert similar('Alphb', 'Ann', mrids=['M-30'])
    assert similar('Zeta', 'Zoe', mrids=['M-2'])
    assert not similar('Beta', 'Bob', mrids=['M-99'])
    assert not result.is_patient_similar_to(None)
    assert not hit(None, 1).is_patient_similar_to(ann)


@pytest.mark.parametrize('name_a,name_b,expected', [
    (('Alpha', 'Ann'), ('ALPHA', 'ann '), True),
    (('Alpha', 'Ann'), ('Alphb', 'Ann'), True),
    (('Alpha', 'Ann'), ('Aplha', 'Ann'), True),
    (('Alpha', 'Ann'), ('Ann', 'Alpha'), True),
    (('Garc\u00eda', 'Jos\u00e9'), ('Garcia', 'Jose'), True),
    (("O'Neil", 'Pat'), ('O\u2019Neil', 'Pat'), True),
    (('De La Cruz', 'Eva'), ('Delacruz', 'Eva'), True),
    (('Smith-Jones', 'Eva'), ('Smith Jones', 'Eva'), True),
    (('Johnson', 'Ann'), ('Johnston', 'Anne'), True),
    (('Beta', 'Maria'), ('Beta', 'Maria Elena'), True),
    # two typos in a short name
    (('Lee', 'Ann'), ('Lea', 'Ana'), False),
    (('Beta', 'Maria'), ('Beta', 'Robert'), False),
    (('Beta', 'Maria'), ('Gamma', 'Maria'), False),
    (('Beta', ''), ('Beta', 'Maria'), False),
    (('Beta', ''), ('Beta', ''), True)])
def test_similar_names(context, name_a, name_b, expected):
    from clinviro.models.common import is_name_similar
    assert is_name_similar(name_a, name_b) is expected
    assert is_name_similar(name_b, name_a) is expected


@pytest.mark.parametrize('mrid_a,mrid_b,expected', [
    ('1234567', '1234567', True),
    ('1234567', '1234568', True),
    ('1234567', '1234657', True),
    ('1234567', '123456', True),
    ('123-45-67', '1234567', True),
    ('0012345', '12345', True),
    ('m1234', 'M1234', True),
    ('1234567', '1234589', False),
    # neighbours, not typos
    ('M-1', 'M-2', False),
    ('-', '-', True),
    ('-', '0', False)])
def test_similar_record_numbers(context, mrid_a, mrid_b, expected):
    from clinviro.models.common import is_mrid_similar
    assert is_mrid_similar(mrid_a, mrid_b) is expected
    assert is_mrid_similar(mrid_b, mrid_a) is expected


def test_similar_record_number_of_a_patient(make, hit):
    ann = make.patient('Alpha', 'Ann', mrids=['1234567'])
    bob = make.patient('Beta', 'Bob', mrids=['7654321', '1234568'])
    assert hit(make.sample(make.visit(ann)).id).is_patient_similar_to(bob)


def test_blast_result_records(make, hit):
    sample = make.sample(make.visit(make.patient()))
    entered = datetime(2024, 1, 1, tzinfo=timezone.utc)
    proficiency = make.save(make.models.ProficiencySample(
        name='Panel', source='VQA', vnum='VQ-1', test_code='AVRT',
        received_at=date(2024, 1, 1), entered_at=entered))
    control = make.save(make.models.PositiveControl(
        note='POSCTL', lot_number='1', test_code='AVRT',
        specimen_type='plasma', entered_at=entered))
    one = hit(sample.id, sequence_id=sample.sequence_id)
    assert (one.type, one.patient_sample, one.sequence) == \
        ('patient_sample', sample, sample.sequence)
    assert (one.proficiency_sample, one.positive_control) == (None, None)
    one = hit(None, proficiency.id, sequence_id=None)
    assert (one.type, one.proficiency_sample, one.sequence) == \
        ('proficiency_sample', proficiency, None)
    one = hit(None, None, control.id)
    assert (one.type, one.positive_control, one.patient_sample) == \
        ('positive_control', control, None)


def test_populate_alignments(make, hit, monkeypatch):
    from clinviro.models import blastdb
    sent = []

    def align(sequences):
        sent.extend(sequences)
        return [{'alignedGeneSequences': [{
            'gene': {'name': 'RT'}, 'firstAA': 3,
            'alignedNAs': 'CCC', 'alignedAAs': 'P'}]}]
    monkeypatch.setattr(blastdb, 'align_sequences', align)
    sequence = make.sequence('CCC')
    identical = hit(1, sequence_id=sequence.id, pident=100.0)
    different = hit(1, sequence_id=sequence.id)
    blastdb.BlastResult.populate_alignments([identical, different])
    assert sent == [{'header': '1', 'sequence': 'CCC'}]
    assert identical.get_aligned_seqs('RT') == ('', '')
    # filled up to the start of the gene
    assert different.get_aligned_seqs('RT') == ('------CCC', '--P')


def test_no_reports_yet(context):
    models = context.models
    for sample in (models.PatientSample(), models.ProficiencySample(),
                   models.PositiveControl()):
        assert sample.latest_reports == []
        assert sample.is_approved is False


def test_latest_reports(make):
    """Only the reports of the last run, not the ones before it"""
    models = make.models
    times = [datetime(2024, 1, day, tzinfo=timezone.utc) for day in (1, 2)]
    reports = [
        models.Report(status=status, content_type=kind, created_at=when)
        for when, status in zip(times, ('approved', 'pending'))
        for kind in ('pdf', 'json')]
    sample = make.sample(make.visit(make.patient()), reports=reports)
    make.db.session.expire(sample)
    assert {r.created_at for r in sample.latest_reports} == {times[1]}
    assert len(sample.latest_reports) == 2
    assert not sample.is_approved


def test_sample_without_sequence(make):
    sample = make.sample(make.visit(make.patient()), amplifiable=False)
    sample.set_sequence('CCC', 'ignored.fasta')
    assert sample.sequence is None
    assert sample.sierra_result == {}
    assert sample.get_previous_sequences() == []
    assert sample.get_similar_sequences() == []


def test_previous_sequences(make, monkeypatch):
    from clinviro.models import patient_sample
    monkeypatch.setattr(patient_sample, 'align_sequences', lambda seqs: seqs)
    patient = make.patient()
    first = make.visit(patient)
    second = make.visit(patient, date(2024, 6, 1))
    make.sample(first, 'V-1')
    make.sample(first, 'V-failed', amplifiable=False)
    make.sample(first, 'V-late', received_at=date(2024, 7, 1))
    current = make.sample(second, 'V-2', received_at=date(2024, 6, 2))
    assert current.get_previous_sequences() == [{
        'header': 'V-1|01/10/2024|01/12/2024|AVRT', 'sequence': 'CCTCAA'}]


def test_patient_names_and_search(context):
    Patient = context.models.Patient
    assert Patient(lastname='Alpha', firstname='Ann').fullname == \
        'Alpha, Ann'
    assert Patient(lastname='Mononym', firstname='').fullname == 'Mononym'
    assert Patient(lastname='x', firstname='y').update_index() is None
    assert Patient.search('') == {'total': 0, 'scores': {}, 'patients': []}


def test_user(context):
    user = context.models.User(id=7, email='abcdefghij@mail.example.com')
    assert user.get_id() == '7'
    assert user.is_active and user.is_authenticated
    assert 'abcdefghij' not in user.masked_email
    assert user.masked_email.endswith('@*.com')


def test_current_version(context, monkeypatch):
    from clinviro.models import sierra
    monkeypatch.setattr(
        context.sierra_client, 'current_version',
        lambda: {'text': 'HIVDB_10.2', 'publishDate': '2026-04-26'})
    assert sierra.get_current_version() == {
        'algorithm_version': 'HIVDB_10.2', 'algorithm_date': '2026-04-26'}


def test_no_blast_databases(context, monkeypatch, tmp_path):
    from clinviro.models import blastdb
    for name in ('MAIN', 'INCR'):
        monkeypatch.setitem(
            context.config, 'BLAST_DB_' + name, str(tmp_path / name))
    assert blastdb.query_sequence('ACGT') == []


def test_migrations_can_be_reverted(make, cli):
    """The tables are gone after a downgrade, and the same after an upgrade"""
    from alembic.autogenerate import compare_metadata
    from alembic.migration import MigrationContext
    db = make.db
    db.session.remove()
    assert cli('db', 'downgrade', 'base').exit_code == 0
    try:
        assert db.inspect(db.engine).get_table_names() == ['alembic_version']
    finally:
        assert cli('db', 'upgrade').exit_code == 0
    with db.engine.connect() as conn:
        context = MigrationContext.configure(conn)
        assert compare_metadata(context, db.metadata) == []
