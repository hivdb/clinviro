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
import {FaExclamationTriangle} from '@react-icons/all-files/fa/FaExclamationTriangle';
import {FaCheckCircle} from '@react-icons/all-files/fa/FaCheckCircle';
import {Row, Col} from '../../fragments/grid';
import ExistingPatientSampleEditForm, {
  existingPatientSampleEditFormFragment
} from '../sample-edit-form/existing-patient';
import {isPatientVisitChanged} from '../comparisons';
import Breadcrumb from '@hivdb/ui/breadcrumb';
import Button from '@hivdb/ui/button';
import OtherSamples from '../other-samples';
import {isEditable} from '../../../utils/editable';
import OptionalRedirect from '../../errors/optional-redirect';
import ErrorBox from '../../errors/error-box';
import {updatePatientSample} from '../../../mutations';
import PreviewWindow from '../../../utils/preview-window';
import getReportURL from '../../../utils/report-url';

import style from '../style.module.scss';
import {style as formStyle} from '../../fragments/forms';

export default class OnePatientSample extends React.Component {

  constructor() {
    super(...arguments);
    this.state = this.initialState;
  }

  componentDidUpdate({viewer}) {
    if (viewer !== this.props.viewer) {
      // Saved, or another record
      this.setState(this.initialState);
    }
  }

  get redirectToNew() {
    return !!((this.props.location.query || {}).redirect_to_new);
  }

  get initialState() {
    const {ptnum, viewer} = this.props;
    let {params: {sampleId}} = this.props;
    const visit = viewer.patientVisits.edges[0].node;
    const allSamples = visit.samples.map(sample => ({
      id: sample.id,
      vnum: sample.vnum,
      testCode: sample.testCode,
      isAmplifiable: sample.amplifiable,
      isApproved: sample.isApproved,
      sequence: sample.amplifiable ? {
        header: sample.vnum,
        sequence: sample.sequence.naseq,
        subtype: {
          name: sample.sequence.subtype
        },
        genes: sample.sequence.genes,
        fileName: sample.sequence.filename
      } : null,
      physicianId: sample.physician ? sample.physician.id : null,
      clinicId: sample.clinic ? sample.clinic.id : null,
      receivedAt: sample.receivedAt ? moment(sample.receivedAt) : null,
      notes: sample.notes || '',
      labnotes: sample.labnotes || ''
    }));
    let sample, samples = [];

    // find current sample
    for (const s of allSamples) {
      if (s.id === sampleId) {
        sample = s;
      }
      else {
        samples.push(s);
      }
    }
    // or display the first sample
    if (!sample) {
      sample = samples.shift();
    }
    sampleId = sample.id;
    delete sample.id;
    return {
      ptnum,
      mrid: visit.mrid,
      collectedAt: moment(visit.collectedAt),
      ...sample,
      sampleId,
      samples,
      manuallyApproved: false
    };
  }

  get isChanged() {
    return isPatientVisitChanged(this.initialState, this.state);
  }

  handleChange(props) {
    this.setState(props);
  }

  /** Resolves to whether the sample was saved. */
  async handleSubmit(e) {
    e && e.preventDefault();
    const {
      sampleId, mrid, manuallyApproved, collectedAt, ...sample
    } = this.state;
    const previewWindow = new PreviewWindow();
    try {
      const {
        updatedPatientVisit: {ptnum, id: visitId},
        updatedPatientSample: {id, latestReports}
      } = await updatePatientSample({
        sampleId, mrid, manuallyApproved, collectedAt, sample
      });
      previewWindow.setLocation(getReportURL(latestReports, 'json'));
      this.props.router.push(
        `/patients/patient-${ptnum}/visits/${visitId}/sample-${id}`
      );
      return true;
    }
    catch (error) {
      previewWindow.close();
      return false;
    }
  }

  handleReset(e) {
    this.setState(this.initialState);
    e && e.preventDefault();
  }

  render() {
    const {isChanged, redirectToNew} = this;
    const {viewer, visitId} = this.props;
    const readOnly = !isEditable();
    const {ptnum, samples, sampleId, isApproved, testCode, ...props} = this.state;
    const extraCount = samples.length;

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
           to: `/patients/patient-${ptnum}/visits/${visitId}`,
           label: 'View visit',
           isCurrent: true
         }]} />
        {redirectToNew && isApproved ?
         <OptionalRedirect to="/patients/new-sample" restartOn={this.state}>
           new sample creation page
         </OptionalRedirect> : null}
        {isApproved ?
         <ErrorBox narrow IconComponent={FaCheckCircle} success>
           This sample has been approved or auto-approved for reporting out.
         </ErrorBox> :
         <ErrorBox narrow IconComponent={FaExclamationTriangle}>
           This sample has not been approved or auto-approved. Further review is required.
         </ErrorBox>}
        <h1>View patient visit &amp; sample</h1>
        <p>
          View and/or edit patient visit &amp; sample.
          {testCode == 'AVRT' || testCode == 'AVIN' ?
           <Button
            className={formStyle.pullRight}
            to={`/patients/patient-${ptnum}/visits/${visitId}/sample-${sampleId}/reports`}
            btnStyle="info">
             Download Report
           </Button> : <>
             <br />
             This is an archived sample and no report is available. Please visit{' '}
             <a className={style.link} href="/archived_reports/">
               <strong>{window.location.origin}/archived_reports/</strong>
             </a> for archived report(s).
           </>}
        </p>
      </Col></Row>
      <Row>
        <Col sm={12} md={7}>
          <ExistingPatientSampleEditForm
           {...{viewer, ptnum, sampleId, testCode, ...props}}
           allowManualApprovement={!isApproved}
           onChange={this.handleChange.bind(this)}
           showReset={isChanged}
           showPreview={isChanged}
           editableByDefault={false}
           // TODO: change to readOnly once allowed editing patient
           patientReadOnly={true}
           readOnly={readOnly}
           onSubmit={this.handleSubmit.bind(this)}
           onReset={this.handleReset.bind(this)} />
        </Col>
        <Col sm={12} md={5}>
          {extraCount ? <p>
            There {extraCount > 1 ?
              `are ${extraCount} more extra samples` :
              'is one more extra sample'} collected
            on the same day.
          </p> : null}
          <OtherSamples
           allowCreate={true}
           {...{ptnum, visitId, samples}} />
        </Col>
      </Row>
    </div>;
  }

}

export const oneSampleQuery = `
  query ($ptnum: ID, $visitId: ID) {
    viewer {
      ...ExistingPatientSampleEditForm
      patientVisits(first: 1, ids: [$visitId]) {
        edges {
          node {
            id
            mrid
            collectedAt
            samples {
              id
              sequence {
                naseq
                subtype
                genes
                filename
              }
              vnum
              amplifiable
              testCode
              isApproved
              physician { id }
              clinic { id }
              receivedAt
              notes
              labnotes
            }
          }
        }
      }
    }
  }
  ${existingPatientSampleEditFormFragment}
`;
