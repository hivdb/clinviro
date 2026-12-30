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

from datetime import datetime

import pytz
import graphene
from flask import current_app as app
from flask_login import login_required

from ..utils import get_numeric_id
from ..patient_sample import PatientSample
from ..proficiency_sample import ProficiencySample
from ..positive_control import PositiveControl
from ..enums import SampleType

db = app.db
models = app.models


class GenerateReport(graphene.ClientIDMutation):

    class Input:
        type = SampleType(required=True)
        uid = graphene.ID(required=True)
        is_regenerated_report = graphene.Boolean(required=True)

    patient_sample = graphene.Field(PatientSample)
    proficiency_sample = graphene.Field(ProficiencySample)
    positive_control = graphene.Field(PositiveControl)

    @staticmethod
    @login_required
    def mutate_and_get_payload(root, info, **input_):
        rtype = input_['type'].value
        uid = get_numeric_id(input_['uid'])
        is_regenerated_report = input_['is_regenerated_report']
        if rtype == 'patient_sample':
            sample = db.session.get(models.PatientSample, uid)
        elif rtype == 'proficiency_sample':
            sample = db.session.get(models.ProficiencySample, uid)
        else:
            sample = db.session.get(models.PositiveControl, uid)

        if rtype != 'patient_sample' or sample.amplifiable:
            sierra_result = sample.sierra_result
            sample.sequence.subtype = sierra_result['subtype']
            sample.sequence.genes = sierra_result['genes']
            db.session.flush()
            sample.generate_reports(
                datetime.now(pytz.utc), is_regenerated_report)
        else:
            sample.generate_reports(
                datetime.now(pytz.utc),
                is_regenerated_report=is_regenerated_report)
        db.session.flush()
        reports = sample.latest_reports
        log = models.AuditLog.for_current_user(
            'CREATE', 'REPORT',
            payload={
                'sample_type': rtype,
                'sample_id': uid,
                'is_regenerated_report': is_regenerated_report,
                'reports': [{
                    'report_id': r.id,
                    'created_at': r.created_at
                } for r in reports]
            }
        )
        db.session.add(log)
        db.session.commit()
        return GenerateReport(
            patient_sample=(
                sample if rtype == 'patient_sample' else None
            ),
            proficiency_sample=(
                sample if rtype == 'proficiency_sample' else None
            ),
            positive_control=(
                sample if rtype == 'positive_control' else None
            )
        )
