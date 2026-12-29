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
import {FaExclamationTriangle} from '@react-icons/all-files/fa/FaExclamationTriangle';

import Button from '@hivdb/ui/button';
import ErrorBox from '../../errors/error-box';
import Breadcrumb from '@hivdb/ui/breadcrumb';
import ProficiencySampleEditForm from '../edit-form';
import {DATE_FORMAT} from '../../../constants';
import {isEditable} from '../../../utils/editable';
import {style as formStyle} from '../../fragments/forms';
import {updateProficiencySample, previewProficiencySampleReport} from '../../../mutations';
import PreviewWindow from '../../../utils/preview-window';
import getReportURL from '../../../utils/report-url';

import {isProficiencySampleChanged} from '../comparisons';

export default class OneProficiencySample extends React.Component {

  constructor() {
    super(...arguments);
    this.state = this.initialState;
  }

  _getInitialState(props) {
    const {
      viewer: {
        proficiencySamples: {
          edges: [{
            node
          }]
        }
      }
    } = props;
    let {
      name, source, vnum, testCode,
      sequence, notes, labnotes, receivedAt} = node;
    receivedAt = receivedAt ? moment(receivedAt) : null;
    notes = notes || '';
    labnotes = labnotes || '';
    return {
      name, source, vnum, testCode,
      sequence: {
        header: `${sequence.filename}-${receivedAt.format(DATE_FORMAT)}`,
        sequence: sequence.naseq,
        subtype: {
          name: sequence.subtype
        },
        genes: sequence.genes,
        fileName: sequence.filename
      },
      notes, labnotes, receivedAt,
      disabled: false
    };
  }

  get initialState() {
    return this._getInitialState(this.props);
  }

  get isApproved() {
    return this.props.viewer.proficiencySamples.edges[0].node.isApproved;
  }

  get isChanged() {
    return isProficiencySampleChanged(this.initialState, this.state);
  }

  handleChange(props) {
    this.setState(props);
  }

  handleReset() {
    setTimeout(() => (
      this.setState(this.initialState)
    ));
  }

  async handleSubmit(e) {
    e && e.preventDefault();
    const previewWindow = new PreviewWindow();
    const {id, router} = this.props;
    this.setState({disabled: true});
    try {
      const {
        updatedProficiencySample: sample
      } = await updateProficiencySample({id, ...this.state});
      previewWindow.setLocation(getReportURL(sample.latestReports, 'json'));
      router.push(`/proficiency-samples/profsample-${sample.id}`);
    }
    catch (error) {
      previewWindow.close();
      this.setState({disabled: false});
    }
  }

  async handlePreview() {
    const previewWindow = new PreviewWindow();
    this.setState({disabled: true});
    try {
      const {data} = await previewProficiencySampleReport(this.state);
      previewWindow.showPreview(data, () => this.handleSubmit());
    }
    catch (error) {
      previewWindow.close();
    }
    this.setState({disabled: false});
  }

  componentDidUpdate({viewer}) {
    if (viewer !== this.props.viewer) {
      // Saved, or another record
      this.setState(this.initialState);
    }
  }

  render() {
    const {id} = this.props;
    const readOnly = !isEditable();
    const {isChanged, isApproved} = this;

    return <div>
      <Row><Col sm={12}>
        <Breadcrumb
         paths={[{
           to: '/',
           label: 'Home'
         }, {
           to: '/proficiency-samples',
           label: 'Proficiency samples'
         }, {
           to: `/proficiency-samples/${id}`,
           label: 'View proficiency sample',
           isCurrent: true
         }]} />
        {!isApproved ?
         <ErrorBox narrow IconComponent={FaExclamationTriangle}>
           This sample has not been approved or auto-approved. Further review is required.
         </ErrorBox>: null}
        <h1>View proficiency sample</h1>
        <p>
          View and/or edit proficiency sample infomation.
          <Button
           className={formStyle.pullRight}
           btnStyle="info"
           to={`/proficiency-samples/profsample-${id}/reports`}>
            Download Report
          </Button>
        </p>
      </Col></Row>
      <Row>
        <Col sm={12} md={7}>
          <ProficiencySampleEditForm
           {...this.state}
           editableByDefault={false}
           submitText="Apply"
           showPreview={isChanged}
           showReset={isChanged}
           readOnly={readOnly}
           onSubmit={this.handleSubmit.bind(this)}
           onChange={this.handleChange.bind(this)}
           onReset={this.handleReset.bind(this)}
           onPreview={this.handlePreview.bind(this)} />
        </Col>
      </Row>
    </div>;
  }
}

export const oneProficiencySampleQuery = `
  query ($id: ID) {
    viewer {
      proficiencySamples(ids: [$id], first: 1) {
        edges {
          node {
            id
            name
            source
            vnum
            testCode
            isApproved
            sequence {
              naseq
              subtype
              genes
              filename
            }
            notes
            labnotes
            receivedAt
          }
        }
      }
    }
  }
`;
