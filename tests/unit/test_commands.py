"""The branches of the commands that the workflow test does not reach"""
import csv
from datetime import date, datetime, timezone

import pytest


def result_of(sample, **changes):
    """What Sierra answers for one sample"""
    result = {
        'inputSequence': {'header': str(sample.id)},
        'subtypeText': 'B (1.2%)',
        'bestMatchingSubtype': {'displayWithoutDistance': 'C'},
        'alignedGeneSequences': [{
            'gene': {'name': 'RT'}, 'firstAA': 1, 'lastAA': 2,
            'alignedNAs': 'CCC---', 'alignedAAs': 'P-',
            'mutations': [
                {'position': 69, 'AAs': 'S_SS', 'insertedNAs': 'AGTAGT'},
                {'position': 184, 'AAs': 'MV', 'insertedNAs': ''},
                {'position': 41, 'AAs': 'L', 'insertedNAs': ''}]}]}
    result.update(changes)
    return result


@pytest.fixture
def period():
    return ['--start-date', '2024-01-01', '--stop-date', '2024-12-31']


@pytest.fixture
def answer(context, monkeypatch):
    """Replace the answers of Sierra"""
    def replace(*results):
        monkeypatch.setattr(
            context.sierra_client, 'iter_sequence_analysis',
            lambda sequences, query, step=20: iter(results))
    return replace


def test_export2hivdb(make, cli, answer, period, tmp_path):
    for last, clinic in (('Alpha', 'KAISER SAN JOSE'),
                         ('Beta', 'POSITIVE CARE CLINIC'),
                         ('Gamma', 'Sample Clinic')):
        visit = make.visit(make.patient(last, mrids=['M-' + last]))
        make.sample(visit, "24V'1", clinic=make.clinic(clinic))
    # neither of these is exported
    make.sample(visit, 'V-failed', amplifiable=False)
    make.sample(visit, 'V-late', entered_at=datetime(
        2025, 2, 1, tzinfo=timezone.utc))
    model = make.models.PatientSample
    answer(*map(result_of, model.query.filter_by(vnum="24V'1")
                .order_by(model.id)))
    target = tmp_path / 'out.sql'
    result = cli('export2hivdb', *period, str(target))
    assert result.exit_code == 0, result.output
    sql = target.read_text()
    assert sql.count('INSERT INTO Kaiser') == 1
    assert sql.count('INSERT INTO POS') == 1
    assert sql.count("'24V''1'") == 3
    assert 'V-failed' not in sql and 'V-late' not in sql
    assert sql.count("(@sequence_id, 69, 'SS', 'AGTAGT')") == 3
    assert sql.count("(@sequence_id, 184, 'MV')") == 3
    assert "1, 2, 'CCC~~~', 'P~')" in sql


def test_export2hivdb_checks_the_order(make, cli, answer, period, tmp_path):
    sample = make.sample(make.visit(make.patient()))
    answer(result_of(sample, inputSequence={'header': '999'}))
    with pytest.raises(Exception, match="doesn't match result 999"):
        cli('export2hivdb', *period, str(tmp_path / 'out.sql'))


def test_make_indel_report(make, cli, period, tmp_path, monkeypatch):
    visit = make.visit(make.patient())
    for idx in range(10):
        make.sample(visit, 'V-{}'.format(idx))

    def result(sample):
        has_indel = sample.vnum == 'V-3'
        return {'data': {'drugResistance': [{
            'gene': {'name': 'RT'},
            'mutationsByTypes': [{'mutations': [
                {'text': 'T69S_SS', 'isIndel': has_indel},
                {'text': 'M184V', 'isIndel': False}]}]}]}}
    monkeypatch.setattr(
        make.models.PatientSample, 'sierra_result', property(result))
    target = tmp_path / 'out.tsv'
    output = cli('make-indel-report', *period, str(target)).output
    assert output == 'Examing 10 samples...\n. done\n'
    assert target.read_text().splitlines() == [
        'Ptnum\tName\tMRN\tCollectDate\tVNum\tTestCode\tIndels',
        '1\tAlpha, Ann\tM-1\t2024-01-10\tV-3\tAVRT\tRT:T69S_SS']


def test_importptid_keeps_existing_ids(make, cli, tmp_path):
    patient = make.patient(hivdb_ptid=5)
    source = tmp_path / 'in.csv'
    source.write_text('ptnum,ptid\n{},6\n'.format(patient.ptnum))
    with pytest.raises(Exception, match='Cannot change PtID of patient 1'):
        cli('importptid', str(source))
    make.db.session.rollback()
    assert patient.hivdb_ptid == 5


def test_ptnum2ptid(make, cli, tmp_path):
    # more than the 200 patients of a batch
    make.save(*[make.models.Patient(
        lastname='x', firstname='y', hivdb_ptid=1000 + idx,
        created_at=datetime(2024, 1, 1, tzinfo=timezone.utc))
        for idx in range(1, 251)])
    source, target = tmp_path / 'in', tmp_path / 'out'
    source.write_text(''.join('{} row\n'.format(i) for i in range(1, 251)))
    assert cli('ptnum2ptid', str(source), str(target)).exit_code == 0
    with open(str(target)) as fp:
        rows = list(csv.reader(fp, delimiter='\t'))
    patients = {str(p.ptnum): p for p in make.models.Patient.query}
    assert rows == [[str(patients[str(i)].hivdb_ptid), 'row']
                    for i in range(1, 251)]


def test_ptnum2ptid_without_rows(make, cli, tmp_path):
    source, target = tmp_path / 'in', tmp_path / 'out'
    source.write_text('')
    result = cli('ptnum2ptid', '--file-type', 'tsv', str(source), str(target))
    assert result.exit_code == 0
    assert target.read_text() == ''


def test_ptnum2ptid_without_id(make, cli, tmp_path):
    make.sample(make.visit(make.patient()))
    source = tmp_path / 'in'
    source.write_text('1\n')
    with pytest.raises(Exception, match='No PtID was found for patient 1'):
        cli('ptnum2ptid', str(source), str(tmp_path / 'out'))


def test_update_subtypes(make, cli, answer, monkeypatch):
    good, bad = make.sequence('AAA'), make.sequence('CCC')
    answer(result_of(good), result_of(bad, bestMatchingSubtype={}))
    result = cli('update-subtypes')
    assert result.exit_code == 0
    make.db.session.expire_all()
    assert (good.subtype, bad.subtype) == ('C', 'B')
    assert 'Sequence 2 seems not aligned correctly' in result.output


def test_update_subtypes_checks_the_order(make, cli, answer):
    sequence = make.sequence()
    answer(result_of(sequence, inputSequence={'header': '7'}))
    with pytest.raises(RuntimeError, match="doesn't match: 1 vs 7"):
        cli('update-subtypes')


def test_sequences_are_read_in_chunks(make):
    from clinviro.commands.update_subtypes import yield_sequences_chunk
    for _ in range(4):
        make.sequence()
    assert [len(c) for c in yield_sequences_chunk(2)] == [2, 2]
    assert [len(c) for c in yield_sequences_chunk(3)] == [3, 1]


def test_patient_index(make, cli):
    from clinviro.commands.patients import INDEX, es
    es.indices.delete(index=INDEX, ignore_unavailable=True)
    make.patient('Alpha')
    for args in ([], ['--autoremove']):
        result = cli('patients', 'create-index', *args)
        assert result.output == 'Indices created for patient 1.\n'
    make.patient('Beta')
    assert cli('patients', 'create-index', '--autoremove').output == \
        'Indices created for patients 1 - 2.\n'


def test_patient_index_without_old_one(make, cli):
    from clinviro.commands.patients import INDEX, es
    es.indices.delete(index=INDEX, ignore_unavailable=True)
    result = cli('patients', 'create-index', '--autoremove')
    assert (result.exit_code, result.output) == (0, '')


def test_patient_index_in_batches(make, cli):
    make.save(*[make.models.Patient(
        lastname='Name{}'.format(idx), firstname='', birthday=date(2000, 1, 1),
        created_at=datetime(2024, 1, 1, tzinfo=timezone.utc))
        for idx in range(200)])
    assert cli('patients', 'create-index', '--autoremove').output == \
        'Indices created for patients 1 - 200.\n'
    make.patient()
    assert cli('patients', 'create-index', '--autoremove').output == \
        'Indices created for patients 1 - 200.\n' \
        'Indices created for patient 201.\n'
