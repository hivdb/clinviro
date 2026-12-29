# ClinViro
# Copyright (C) 2017 Stanford HIVDB team.
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.

# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.

# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <http://www.gnu.org/licenses/>.

# -*- coding: utf-8 -*-
import os
import uuid
from io import BytesIO
from copy import deepcopy
from docx import Document
from docx.oxml.ns import qn
from docx.shared import Pt
from flask import render_template
from texttable import Texttable
from subprocess import Popen, PIPE
from flask import current_app as app

from .abstract import AbstractGenerator

LINE_WIDTH = 200

# A table of this many characters fills the page
PAGE_COLUMNS = 72
# Pandoc shrinks the tables wider than its page, and version 3 counts their
# borders too. So pandoc gets a page that no table fills, and the widths are
# scaled in fix_table_layout().
PANDOC_SCALE = 10


def fix_table_layout(table):
    """Choose explicitly which parts of the table style are applied

    Pandoc 3 turns the first column style off and the shading of every other
    column on, and fixes the column widths. Its first row option is kept.
    """
    tbl_pr = table._tbl.tblPr
    width = tbl_pr.find(qn('w:tblW'))
    if width is not None and width.get(qn('w:type')) == 'pct':
        # 5000 is the whole page
        pct = float(width.get(qn('w:w'))) * PANDOC_SCALE
        width.set(qn('w:w'), str(round(min(pct, 5000))))
        scale = PANDOC_SCALE * min(1, 5000 / pct)
        for column in table._tbl.tblGrid.iter(qn('w:gridCol')):
            twips = int(column.get(qn('w:w'))) * scale
            column.set(qn('w:w'), str(round(twips)))
    for layout in tbl_pr.findall(qn('w:tblLayout')):
        tbl_pr.remove(layout)
    look = tbl_pr.find(qn('w:tblLook'))
    if look is None:
        return
    first_row = look.get(qn('w:firstRow')) == '1'
    for name, value in (('firstRow', first_row), ('lastRow', False),
                        ('firstColumn', True), ('lastColumn', False),
                        ('noHBand', False), ('noVBand', True)):
        look.set(qn('w:' + name), '1' if value else '0')
    # The same options as a bit mask, for old versions of Word
    look.set(qn('w:val'), '04A0' if first_row else '0480')


def fix_list_indents(doc):
    """Put the bullets of a list at the left margin"""
    for level in doc.part.numbering_part.element.iter(qn('w:lvl')):
        indent = level.find('/'.join((qn('w:pPr'), qn('w:ind'))))
        if indent is not None:
            left = 720 * int(level.get(qn('w:ilvl'))) + 480
            indent.set(qn('w:left'), str(left))


class DOCXGenerator(AbstractGenerator):

    content_type = 'docx'
    mimetype = ('application/vnd.openxmlformats-'
                'officedocument.wordprocessingml.document')

    def table_mutation_types(self, genedr):
        table = Texttable(LINE_WIDTH)
        for muttype in genedr['mutation_types']:
            # len(cols) == 2
            row = [muttype['label']]
            muts = [mut['text'].replace('*', '\\*').replace('_', '\\_')
                    for mut in genedr['mutations']
                    if mut['type'] == muttype['name']]
            row.append(', '.join(muts) or 'None')
            table.add_row(row)
        return table.draw()

    def table_drug_levels(self, drug_levels):
        table = Texttable(LINE_WIDTH)
        for dlevel in drug_levels:
            # len(cols) == 2
            row = [
                '{fullname} ({name})'.format(**dlevel['drug']),
                dlevel['level_text']
            ]
            table.add_row(row)
        return table.draw()

    def table_mutation_scores(self, dcresult):
        dcname = dcresult['drug_class']['name']
        drug_levels = dcresult['drug_levels']
        table = Texttable()
        # Pandoc keeps the spaces of a centered header cell
        table.set_header_align(['l'] * (len(drug_levels) + 1))
        table.header([dcname] + [dlevel['drug']['name']
                                 for dlevel in drug_levels])
        total = {}
        for mutscore in dcresult['mutation_scores']:
            # len(cols) == len(drugs) + 1
            row = []
            row.append(' + '.join(mutscore['mutations']))
            for dlevel in drug_levels:
                dname = dlevel['drug']['name']
                score = mutscore['drug_scores'][dname]
                row.append(score)
                total[dname] = total.setdefault(dname, 0) + score
            table.add_row(row)
        if len(dcresult['mutation_scores']) != 1:
            row = []
            row.append('Total')
            for dlevel in drug_levels:
                row.append(total.get(dlevel['drug']['name'], 0))
            table.add_row(row)
        return table.draw()

    def table_prev_sequences(self, gene, prevseqs):
        table = Texttable()
        table.header([
            'Date', 'Accession #', 'Distance %', '{} Mutations'.format(gene)
        ])
        table.set_header_align(['l'] * 4)
        table.set_cols_dtype(['t'] * 4)
        for seq in prevseqs:
            # len(cols) == 4
            table.add_row([
                seq['collected_at'],
                seq['vnum'],
                '%0.2f' % (seq['distance'] * 100),
                seq['mutations']
            ])
        return table.draw()

    @staticmethod
    def fix_styles(input_docx):
        doc = Document(input_docx)
        mut_table_style = doc.styles['Mutation Score Table']
        kv_table_style = doc.styles['Key Value Table']
        fix_list_indents(doc)
        for table in doc.tables:
            fix_table_layout(table)
            if len(table.row_cells(0)) == 2:
                table.style = kv_table_style
                width = max(len(c.text) for c in table.column_cells(0))
                for cell in table.column_cells(0):
                    cell.width = width * Pt(8)
                width2 = max(len(c.text) for c in table.column_cells(1))
                for cell in table.column_cells(1):
                    cell.width = min(width2, (60 - width)) * Pt(8)
            else:
                table.style = mut_table_style
                if table.cell(0, 1).text == 'Accession #':
                    for i in range(3):
                        width = max(len(c.text) for c in table.column_cells(i))
                        for cell in table.column_cells(i):
                            cell.width = width * Pt(8.5)
        out = BytesIO()
        doc.save(out)
        return out.getvalue()

    def render(self, prepared_data):
        prepared_data = deepcopy(prepared_data)

        mdtext = render_template(
            'docx_report.markdown.jinja2',
            table_mutation_types=self.table_mutation_types,
            table_drug_levels=self.table_drug_levels,
            table_mutation_scores=self.table_mutation_scores,
            table_prev_sequences=self.table_prev_sequences,
            **prepared_data)
        return self.convert(mdtext)

    def convert(self, mdtext):
        stdoutdocx = '/tmp/clin-{}.docx'.format(uuid.uuid4())
        try:
            os.symlink('/dev/stdout', stdoutdocx)
            p = Popen([app.config['CMD_PANDOC'],
                       '-f', 'markdown+grid_tables',
                       '--columns', str(PAGE_COLUMNS * PANDOC_SCALE),
                       '-o', stdoutdocx, '--reference-doc',
                       app.config['PANDOC_REFERENCE_DOCX']],
                      stdout=PIPE, stdin=PIPE, stderr=PIPE)
            stdout, _ = p.communicate(mdtext.encode('utf-8'))
            return self.fix_styles(BytesIO(stdout))
        finally:
            try:
                os.remove(stdoutdocx)
            except FileNotFoundError:
                pass
