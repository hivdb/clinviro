"""Behaviour that is new since the upgrade, so without recorded answers"""
import io
import logging

import pytest
from pdfminer.high_level import extract_text

from clinviro.graphql_view import drop_nulls


@pytest.fixture
def report():
    return {
        'report_type': 'patient', 'is_regenerated_report': False,
        'generated_at': '03/02/2026 10:00', 'generated_by': 't@example.com',
        'patient': {'ptnum': 1, 'lastname': 'Alpha', 'firstname': 'Ann',
                    'birthday': '01/31/1970', 'mrid': 'M-1'},
        'clinic': {'name': 'Sample Clinic'},
        'physician': {'lastname': 'Example', 'firstname': 'Eve'},
        'test_code': 'AVRT', 'specimen_type': 'plasma', 'vnum': '26V-1',
        'collected_at': '03/01/2026', 'received_at': '03/02/2026',
        'entered_at': '03/02/2026 10:00', 'notes': None, 'labnotes': None,
        'amplifiable': False}


def test_special_characters_in_pdf(app, report):
    """These names used to end in an XML error instead of a report"""
    from clinviro.reports import PDFGenerator
    report['clinic']['name'] = 'Smith & Sons <West>'
    report['patient']['lastname'] = 'A&B'
    report['physician']['lastname'] = 'C<D'
    report['notes'] = 'x < 5 & y\nsecond line'
    with app.app_context():
        content = PDFGenerator().render(report)
    text = extract_text(io.BytesIO(content))
    for expected in ('Smith & Sons <West>', 'A&B', 'C<D', 'x < 5 & y',
                     'second line'):
        assert expected in text
    assert '&amp;' not in text


def test_errors_are_logged_without_values(app, caplog):
    """Error messages can hold patient data; the log must not"""
    with caplog.at_level(logging.ERROR):
        response = app.test_client().post('/graphql', json={'query': '''
            mutation { loginUser(input: {
              email: "Secret\\u0000Name", password: "Secret"
            }) { userAuthenticated } }'''})
    assert response.get_json()['errors']
    assert 'GraphQL error at loginUser' in caplog.text
    assert 'user_authorization.py' in caplog.text
    assert 'Secret' not in caplog.text


def test_drop_nulls():
    assert drop_nulls({'a': None, 'b': [{'c': None, 'd': 0}], 'e': ''}) == \
        {'b': [{'d': 0}], 'e': ''}


def test_edit_distance(app):
    from clinviro.models.common import edit_distance
    assert edit_distance('Alpha, Ann', 'Alpha, Ann') == 0
    assert edit_distance('Alpha, Ann', 'Alphb, Ann') == 1
    assert edit_distance('Alpha', 'Alph') == 1
    assert edit_distance('kitten', 'sitting') == 3
    assert edit_distance('', 'abc') == 3
    assert edit_distance('1243', '1234') == 1


def test_docx_table_layout(app):
    """The look of the tables must not depend on the version of pandoc"""
    from docx import Document
    from docx.oxml.ns import qn
    from clinviro.reports.docx_generator import DOCXGenerator, PAGE_COLUMNS
    # one table that fills half of the page, one that is too wide
    for columns, pct in ((PAGE_COLUMNS // 2, '2500'),
                         (PAGE_COLUMNS * 2, '5000')):
        cell = columns // 3 - 3
        border = '+' + ('-' * (cell + 2) + '+') * 3
        row = '|' + ' {} |'.format('x'.ljust(cell)) * 3
        lines = [border, row, border.replace('-', '='), row, border]
        with app.app_context():
            content = DOCXGenerator().convert('\n'.join(lines))
        table, = Document(io.BytesIO(content)).tables
        properties = table._tbl.tblPr
        assert properties.find(qn('w:tblW')).get(qn('w:w')) == pct
        assert properties.find(qn('w:tblLayout')) is None
        look = properties.find(qn('w:tblLook'))
        assert {name: look.get(qn('w:' + name)) for name in (
            'firstRow', 'lastRow', 'firstColumn', 'lastColumn',
            'noHBand', 'noVBand', 'val')} == {
                'firstRow': '1', 'lastRow': '0', 'firstColumn': '1',
                'lastColumn': '0', 'noHBand': '0', 'noVBand': '1',
                'val': '04A0'}


def test_hash_password(app, cli):
    result = cli('hash-password', '--password', 'a secret')
    assert result.exit_code == 0
    hashed = result.output.strip()
    with app.app_context():
        context = app.models.User.__table__.c.password.type.context
        assert context.verify('a secret', hashed)
        assert not context.verify('another', hashed)
        # hashes made by the command that the README used to give
        assert context.verify('password', 'FxrfCVBMYiUxs')


def test_blast_errors_are_not_ignored(app):
    """No result because of an error looked like no similar sequence"""
    from clinviro.models.blastdb import BlastError, run_blast
    with pytest.raises(BlastError):
        run_blast(['blastn', '-db', '/nowhere/missing'], '>a\nACGT\n')
