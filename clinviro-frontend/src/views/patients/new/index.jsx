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
import {Row, Col} from '../../fragments/grid';
import Breadcrumb from '@hivdb/ui/breadcrumb';
import {
  createPatient, createPatientVisit, previewPatientReport
} from '../../../mutations';
import PatientSampleEditForm, {
  patientSampleEditFormFragment
} from '../sample-edit-form';
import {isPatientVisitChanged} from '../comparisons';
import SuggestedPatients from '../suggested-patients';
import SimilarSequences from '../../fragments/similar-sequences';
import PreviewWindow from '../../../utils/preview-window';
import getReportURL from '../../../utils/report-url';

export default class NewPatient extends React.Component {

  constructor() {
    super(...arguments);
    this.state = this.initialState;
    this._delayedSearch = null;
    this._created = {key: null, ptnum: null};
  }

  componentWillUnmount() {
    clearTimeout(this._delayedSearch);
  }

  get initialState() {
    return {
      firstname: '',
      lastname: '',
      hasSimilarPatients: false,
      searchFullname: null,
      birthday: null,
      mrid: null,
      mridOptions: [],
      collectedAt: null,
      vnum: '',
      testCode: null,
      isAmplifiable: true,
      sequence: null,
      physicianId: null,
      clinicId: null,
      receivedAt: null,
      notes: '',
      labnotes: '',
      disabled: false
    };
  }

  get isChanged() {
    return isPatientVisitChanged(this.initialState, this.state);
  }

  handleChange(props) {
    const {fullname, mrid} = props;
    if (this._delayedSearch) {
      clearTimeout(this._delayedSearch);
    }
    const {searchFullname} = this.state;
    if (typeof(fullname) !== 'undefined' &&
        fullname !== searchFullname) {
      this._delayedSearch = setTimeout(() => (
        this.setState({searchFullname: fullname.trim()})
      ), 1000);
    }
    if (fullname && searchFullname) {
      this.setState({searchFullname: null});
    }
    if (typeof(mrid) === 'string') {
      this.setState({mridOptions: [{value: mrid, label: mrid}]});
    } else if (mrid === null) {
      this.setState({mridOptions: []});
    }
    this.setState(props);
  }

  prepareVisitProps() {
    const {mrid, collectedAt} = this.state;
    const {
      testCode, sequence, vnum, isAmplifiable, physicianId,
      clinicId, notes, labnotes, receivedAt
    } = this.state;
    const sample = {
      testCode, sequence, vnum, isAmplifiable, physicianId,
      clinicId, notes, labnotes, receivedAt
    };
    return {mrid, collectedAt, sample};
  }

  /** Creates the patient, once even if saving the visit has to be repeated. */
  async createPatient() {
    const {lastname, firstname, birthday, mrid} = this.state;
    const patient = {lastname, firstname, birthday, mrids: [mrid]};
    const key = JSON.stringify(patient);
    if (this._created.key !== key) {
      const {patient: {ptnum}} = await createPatient(patient);
      this._created = {key, ptnum};
    }
    return this._created.ptnum;
  }

  async handleSubmit(e) {
    e && e.preventDefault();
    const visitProps = this.prepareVisitProps();
    const previewWindow = new PreviewWindow();
    this.setState({disabled: true});
    try {
      const {
        patientVisit: {ptnum, id},
        patientSample: {latestReports}
      } = await createPatientVisit({
        ptnum: await this.createPatient(), ...visitProps
      });
      previewWindow.setLocation(getReportURL(latestReports, 'json'));
      this.props.router.push({
        pathname: `/patients/patient-${ptnum}/visits/${id}`,
        query: {
          redirect_to_new: 'yes'
        }
      });
    }
    catch (error) {
      previewWindow.close();
      this.setState({disabled: false});
    }
  }

  async handlePreview() {
    const previewWindow = new PreviewWindow();
    const {lastname, firstname, birthday} = this.state;
    this.setState({disabled: true});
    try {
      const {data} = await previewPatientReport({
        lastname, firstname, birthday, ...this.prepareVisitProps()
      });
      previewWindow.showPreview(data, () => this.handleSubmit());
    }
    catch (error) {
      previewWindow.close();
    }
    this.setState({disabled: false});
  }

  handleReset() {
    this.setState(this.initialState);
    if (this._delayedSearch) {
      clearTimeout(this._delayedSearch);
    }
    this._delayedSearch = null;
    this._created = {key: null, ptnum: null};
  }

  componentWillUnmount() {
    clearTimeout(this._delayedSearch);
  }

  handleSimilarPatientsChange({count}) {
    const hasSimilarPatients = count > 0;
    if (hasSimilarPatients !== this.state.hasSimilarPatients) {
      this.setState({hasSimilarPatients});
    }
  }

  render() {
    const {isChanged} = this;
    const {viewer} = this.props;
    const {
      searchFullname, lastname,
      firstname, sequence, ...props} = this.state;
    const fullname = firstname ? `${lastname}, ${firstname}` : lastname;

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
           to: `/patients/new-sample`,
           label: 'New patient and sample',
           isCurrent: true
         }]} />
        <h1>Create new patient & sample</h1>
        <p>
          Create a new patient along with a newly collected sample.
        </p>
      </Col></Row>
      <Row>
        <Col sm={12} md={7}>
          <PatientSampleEditForm
           {...{...props, viewer, fullname, sequence}}
           onChange={this.handleChange.bind(this)}
           showReset={isChanged}
           showPreview={isChanged}
           patientEditableByDefault={true}
           onSubmit={this.handleSubmit.bind(this)}
           onReset={this.handleReset.bind(this)}
           onPreview={this.handlePreview.bind(this)} />
        </Col>
        <Col sm={12} md={5}>
          {searchFullname ?
           <SuggestedPatients
            fullname={searchFullname}
            onChange={this.handleSimilarPatientsChange.bind(this)} /> : null}
          {sequence ? <SimilarSequences naseq={sequence.sequence} /> : null}
        </Col>
      </Row>
    </div>;
  }

}

export const newPatientQuery = `
  query ($ptnum: ID) {
    viewer { ...PatientSampleEditForm }
  }
  ${patientSampleEditFormFragment}
`;
