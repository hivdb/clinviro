"""flask import-old-reports: reads old PDF files and links them to samples"""
from datetime import date, datetime

import pytest
from reportlab.pdfgen.canvas import Canvas


@pytest.fixture
def module(context):
    from clinviro.commands import import_old_reports
    import_old_reports._CLINIC_CACHE.clear()
    return import_old_reports


def write_pdf(path, *lines):
    path.parent.mkdir(parents=True, exist_ok=True)
    canvas = Canvas(str(path))
    for idx, line in enumerate(lines):
        canvas.drawString(50, 800 - idx * 30, line)
    canvas.save()
    return str(path)


@pytest.mark.parametrize('vnum, expected', [
    ('12V-345', '12V-345'),
    ('12V345', '12V-345'),
    ('12V-345int', '12V-345'),
    ('12V345int', '12V-345'),
    ('ABC12int', 'ABC12'),
    ('ABC12', 'ABC12'),
    ('something else', 'something else'),
])
def test_normalize_vnum(module, vnum, expected):
    assert module.normalize_vnum(vnum) == expected


def test_extract_pdf_info(module, tmp_path):
    path = write_pdf(
        tmp_path / 'a.pdf',
        'HIV-1 Integrase Genotype',
        'Accession Number 12V345int (17)',
        'Clinic STANFORD MEDICAL Physician Example, Eve',
        'MR Number M-1',
        'Collection Date 01/10/2012')
    assert module.extract_pdf_info(path) == {
        'test_code': 'AVIN', 'vnum': '12V-345', 'ptnum': '17',
        'clinic': 'STANFORD MEDICAL', 'mrid': 'M-1',
        'collected_at': '01/10/2012'}


@pytest.mark.parametrize('clinic, expected', [
    ('STANFORD UNIVERSITY', 'STANFORD UNIVERSITY HOSPITAL'),
    ('STANFORD MEDICAL', 'STANFORD MEDICAL GROUP'),
    ('Sample Clinic', 'Sample Clinic'),
])
def test_extract_pdf_info_clinic(module, tmp_path, clinic, expected):
    path = write_pdf(tmp_path / 'a.pdf', 'HIV-1 RT/Prot Genotype',
                     'Accession Number 12V-1', 'Clinic ' + clinic)
    assert module.extract_pdf_info(path) == {
        'test_code': 'AVRT', 'vnum': '12V-1', 'clinic': expected}


def test_extract_pdf_info_of_other_file(module, tmp_path):
    path = write_pdf(tmp_path / 'a.pdf', 'A letter')
    assert module.extract_pdf_info(path) == {'test_code': 'AVRT'}


def test_find_patient(module, make):
    ann = make.patient(mrids=['M-1', 'M-shared'])
    bob = make.patient('Beta', 'Bob', mrids=['M-2', 'M-shared'])
    assert module.find_patient({'ptnum': str(bob.ptnum)}) is bob
    assert module.find_patient({'ptnum': '999', 'mrid': 'M-1'}) is ann
    assert module.find_patient({'mrid': 'M-2'}) is bob
    # not clear which of the two
    assert module.find_patient({'mrid': 'M-shared'}) is None
    assert module.find_patient({}) is None


def test_find_patient_sample(module, make):
    patient = make.patient()
    other = make.patient('Beta', 'Bob', mrids=['M-2'])
    first = make.visit(patient)
    second = make.visit(patient, date(2024, 2, 20))
    single = make.sample(first, 'V-1')
    prrt = make.sample(first, 'V-2')
    integrase = make.sample(first, 'V-2', test_code='AVIN')
    early = make.sample(first, 'V-3')
    late = make.sample(second, 'V-3')

    def find(**data):
        return module.find_patient_sample(patient, data)
    assert find(vnum='V-1') is single
    assert find(vnum='V-2', test_code='AVRT') is prrt
    assert find(vnum='V-2', test_code='AVIN') is integrase
    assert find(vnum='V-3', test_code='AVRT',
                collected_at='01/10/2024') is early
    assert find(vnum='V-3', test_code='AVRT',
                collected_at='02/20/2024') is late
    assert find(vnum='V-3', test_code='AVRT') is None
    assert find(vnum='V-4') is None
    assert module.find_patient_sample(other, {
        'vnum': 'V-3', 'collected_at': '01/10/2024'}) is None


def test_import(module, make, cli, tmp_path):
    clinic = make.clinic()
    visit = make.visit(make.patient())
    missing = make.sample(visit, '24V-1')
    failed = make.sample(visit, '24V-2', amplifiable=False, test_code='-')
    complete = make.sample(visit, '24V-3', reports=[make.models.Report(
        status='approved', content_type='pdf', created_at=datetime.now())])
    ids = [one.id for one in (missing, failed, complete)]

    def report(name, vnum, mrid='M-1'):
        write_pdf(tmp_path / 'for_physicians' / name,
                  'HIV-1 Integrase Genotype', 'Accession Number ' + vnum,
                  'Clinic Sample Clinic', 'MR Number ' + mrid)
    report('one.pdf', '24V-1')
    report('2024/two.pdf', '24V-2')
    report('three.pdf', '24V-3')
    report('no-patient.pdf', '24V-1', 'M-9')
    report('no-sample.pdf', '24V-9')
    report('CDC/ignored.pdf', '24V-1', 'M-ignored')
    result = cli('import-old-reports', str(tmp_path))
    assert result.exit_code == 0, result.output
    assert 'Patient not found: ' in result.output
    assert 'Patient sample not found: ' in result.output
    assert 'M-ignored' not in result.output

    make.db.session.expire_all()
    missing, failed, complete = [
        make.db.session.get(make.models.PatientSample, id_) for id_ in ids]
    report, = missing.reports
    assert (report.status, report.content_type) == ('approved', 'pdf')
    assert report.content.filename == 'one.pdf'
    assert report.content.file.read().startswith(b'%PDF')
    # only samples without a sequence get missing data
    assert missing.clinic is None
    assert (failed.test_code, failed.clinic.id) == ('AVIN', clinic.id)
    assert len(failed.reports) == 1
    assert len(complete.reports) == 1
    # a second run changes nothing
    assert cli('import-old-reports', str(tmp_path)).exit_code == 0
    assert make.models.Report.query.count() == 3


def test_import_saves_in_batches(module, make, cli, monkeypatch):
    commits = []
    monkeypatch.setattr(module, 'find_reports',
                        lambda *args: iter([{}] * 150))
    monkeypatch.setattr(module, 'populate_missing_data', lambda data: None)
    monkeypatch.setattr(module, 'populate_report', lambda data: None)
    monkeypatch.setattr(module.db.session, 'commit',
                        lambda: commits.append(1), raising=False)
    assert cli('import-old-reports', '/nowhere').exit_code == 0
    assert len(commits) == 2
