/**
 * ClinViro
 * Copyright (C) 2017 Stanford HIVDB team.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.

 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.

 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

import React from 'react';
import moment from 'moment';
import {Row, Col} from '../../fragments/grid';

import Breadcrumb from '@hivdb/ui/breadcrumb';
import Infobox from '@hivdb/ui/infobox';
import {DATE_FORMAT} from '../../../constants';

import BaseReports, {reportsFragment} from '../../fragments/reports';


export default class PatientReports extends React.Component {

  get patient() {
    return this.props.viewer.patients.edges[0].node;
  }

  get visit() {
    return this.props.viewer.patientVisits.edges[0].node;
  }

  get currentSample() {
    const {visit: {samples}} = this;
    const {params: {sampleId}} = this.props;
    for (const sample of samples) {
      if (sample.id === sampleId) {
        return sample;
      }
    }
    return null;
  }

  handleReportsUpdate() {
    this.props.router.replace(this.props.location);
  }

  render() {
    const {ptnum, visitId, sampleId} = this.props;
    const {patient, visit, currentSample} = this;
    const {reports} = currentSample;
    return <div>
      <Row><Col sm={12}>
        <Breadcrumb
         paths={[{
           to: '/',
           label: 'Home'
         }, {
           to: '/patients',
           label: 'Patients'
         }, {
           to: `/patients/patient-${ptnum}`,
           label: 'View patient'
         }, {
           to: `/patients/patient-${ptnum}/visits/${visitId}/sample-${sampleId}`,
           label: 'View visit'
         }, {
           to: `/patients/patient-${ptnum}/visits/${visitId}/sample-${sampleId}/reports`,
           label: 'View reports',
           isCurrent: true
         }]}/>
        <h1>Download resistance reports</h1>
        <p>
          List, download and re-generate patient resistance reports.
        </p>
      </Col></Row>
      <Row><Col sm={7}>
        <Infobox
         items={[{
           title: 'Patient name',
           value: patient.lastname + (patient.firstname ? `, ${patient.firstname}` : '')
         }, {
           title: 'DOB',
           value: moment(patient.birthday).format(DATE_FORMAT)
         }, {
           title: 'MRN',
           value: visit.mrid
         }, {
           title: 'Accession #',
           value: currentSample.vnum
         }, {
           title: 'Test code',
           value: currentSample.testCode
         }, {
           title: 'Collected on',
           value: moment(visit.collectedAt).format(DATE_FORMAT)
         }]} />
        <BaseReports
         reports={reports}
         type='patient_sample'
         uid={sampleId}
         onUpdate={this.handleReportsUpdate.bind(this)} />
      </Col></Row>
    </div>;
  }

}

export const patientReportsQuery = `
  query ($ptnum: ID, $visitId: ID) {
    viewer {
      patients(first: 1, ptnums: [$ptnum]) {
        edges {
          node {
            firstname
            lastname
            birthday
          }
        }
      }
      patientVisits(first: 1, ids: [$visitId]) {
        edges {
          node {
            mrid
            collectedAt
            samples {
              id
              vnum
              testCode
              reports { ...Reports }
            }
          }
        }
      }
    }
  }
  ${reportsFragment}
`;
