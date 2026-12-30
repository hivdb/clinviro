"""How the answers of Sierra become the content of a report"""
from datetime import date, datetime, timezone
from types import SimpleNamespace

import pytest

from clinviro.codonutils import translate_codon


@pytest.fixture
def utils(context):
    from clinviro.reports import utils
    return utils


@pytest.mark.parametrize('codon, expected', [
    ('ATG', 'M'), ('TAA', '*'), ('AAR', 'K'), ('RTG', 'MV'),
    ('AT-', 'IM'), ('NNN', '*ACDEFGHIKLMNPQRSTVWY')])
def test_translate_codon(codon, expected):
    assert translate_codon(codon) == expected
    assert translate_codon(codon) == expected  # now from the table


def test_drug_levels(utils):
    drugs = [{'displayAbbr': name, 'fullName': name.lower()}
             for name in ('EFV', 'ABC')]
    result = utils.get_drug_levels(drugs, [
        {'drug': {'displayAbbr': 'EFV'}, 'level': 5, 'text': 'High-Level'}])
    assert [(one['drug']['name'], one['level_text']) for one in result] == \
        [('ABC', 'Susceptible'), ('EFV', 'High-Level')]


def test_validation_results(utils):
    result = utils.get_validation_results([
        {'level': 'NOTE', 'message': 'n'},
        {'level': 'NEW_LEVEL', 'message': 'x'},
        {'level': 'OK', 'message': 'fine'},
        {'level': 'WARNING', 'message': '3 were not sequenced or aligned'},
        {'level': 'CRITICAL', 'message': 'c'}])
    assert [(one['level_label'], one['message']) for one in result] == [
        ('Critical', 'c'), ('Note', 'n'), ('New level', 'x')]
    assert utils.get_validation_results(None) == []


@pytest.mark.parametrize('changes, approved', [
    ({}, True),
    # identical to the sequence of someone else
    ({'similar_sequences': [{'distance': 0}]}, False),
    # close to a recent sequence
    ({'similar_sequences': [
        {'distance': 1, 'collected_at': '06/01/2023'}]}, False),
    ({'similar_sequences': [
        {'distance': 1, 'collected_at': '06/01/2020'}]}, True),
    ({'similar_sequences': [{'distance': 1}]}, True),
    # too far from the earlier sequences of the same patient
    ({'previous_sequences': {'RT': [{'distance': 0.036}]}}, False),
    ({'previous_sequences': {'RT': [{'distance': 0.035}]}}, True),
    ({'report_type': 'profsample', 'collected_at': '',
      'received_at': '01/10/2024',
      'similar_sequences': [
          {'distance': 1, 'collected_at': '06/01/2023'}]}, False),
])
def test_auto_approved(utils, changes, approved):
    """A person has to look at the reports that may be a mix-up"""
    data = {'report_type': 'patient', 'collected_at': '01/10/2024'}
    data.update(changes)
    assert utils.prepare_auto_approved(data) == {'auto_approved': approved}


def test_similar_sequences(utils, monkeypatch):
    when = datetime(2024, 1, 12, 20, tzinfo=timezone.utc)
    common = {'entered_at': when, 'test_code': 'AVRT', 'received_at': None}
    patient = SimpleNamespace(
        clinic=None, vnum='V-1', visit=SimpleNamespace(
            patient=SimpleNamespace(fullname='Alpha, Ann'), mrid='M-1',
            collected_at=date(2024, 1, 10)), **common)
    proficiency = SimpleNamespace(
        name='Panel', source='VQA', vnum='VQ-1', **common)
    control = SimpleNamespace(note='POSCTL', lot_number='7', **common)
    monkeypatch.setattr(utils, 'prepare_codon_comparison',
                        lambda *args: {})
    monkeypatch.setattr(
        utils.app.models.blastdb.BlastResult, 'populate_alignments',
        lambda results: None)
    result = utils.prepare_similar_sequences([
        SimpleNamespace(type=kind, sequence_id=1, pident=99.0, **{kind: one})
        for kind, one in (('patient_sample', patient),
                          ('proficiency_sample', proficiency),
                          ('positive_control', control))], {})
    assert [one['type'] for one in result] == [
        'patient_sample', 'proficiency_sample', 'positive_control']
    assert (result[0]['clinic'], result[0]['name']) == ('-', 'Alpha, Ann')
    assert (result[1]['source'], result[2]['lot_number']) == ('VQA', '7')
    for one in result:
        assert one['received_at'] is None
        assert one['entered_at'] == '01/12/2024'
        assert one['distance'] == 1.0


def test_mutation_tables(context):
    from clinviro.reports.docx_generator import DOCXGenerator
    from clinviro.reports.txt_generator import TXTGenerator
    gene = {
        'gene': 'RT',
        'mutation_types': [{'name': 'NRTI', 'label': 'NRTI Mutations'},
                           {'name': 'Other', 'label': 'Other Mutations'}],
        'mutations': [{'text': 'T69S_SS', 'type': 'NRTI'},
                      {'text': 'K103*', 'type': 'Unknown'}]}
    table = DOCXGenerator().table_mutation_types(gene)
    assert 'T69S\\_SS' in table and 'None' in table
    table = TXTGenerator().table_mutation_types(gene).splitlines()
    assert table[0].split() == ['Gene', 'Mutation', 'Type']
    assert table[2].split() == ['RT', 'T69S_SS', 'NRTI', 'Mutations']
    assert table[3].split() == ['RT', 'K103*', 'Unknown']


def test_generators_need_a_content_type():
    from clinviro.reports.abstract import AbstractGenerator
    with pytest.raises(NotImplementedError):
        type('Broken', (AbstractGenerator,),
             {'content_type': None, 'mimetype': None})
    unfinished = type('Unfinished', (AbstractGenerator,),
                      {'content_type': 'x', 'mimetype': 'x/x'})
    assert unfinished() is unfinished()
    with pytest.raises(NotImplementedError):
        unfinished().render()


def test_new_lines_in_html(context):
    template = '{% autoescape true %}{{ text|nl2br }}{% endautoescape %}'
    assert context.jinja_env.from_string(template).render(text='<a>\nb') == \
        '&lt;a&gt;<br />b'
