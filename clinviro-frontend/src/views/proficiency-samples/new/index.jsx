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

import {createProficiencySample, previewProficiencySampleReport} from '../../../mutations';
import SimilarSequences from '../../fragments/similar-sequences';
import Breadcrumb from '@hivdb/ui/breadcrumb';
import ProficiencySampleEditForm from '../edit-form';
import PreviewWindow from '../../../utils/preview-window';
import getReportURL from '../../../utils/report-url';

import {isProficiencySampleChanged} from '../comparisons';

export default class NewProficiencySample extends React.Component {

  constructor() {
    super(...arguments);
    this.state = this.initialState;
  }

  _getInitialState() {
    return {
      name: '',
      source: null,
      vnum: '',
      testCode: null,
      sequence: null,
      notes: '',
      labnotes: '',
      receivedAt: null,
      disabled: false
    };
  }

  get initialState() {
    return this._getInitialState();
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
    this.setState({disabled: true});
    try {
      const {
        proficiencySample: sample
      } = await createProficiencySample(this.state);
      previewWindow.setLocation(getReportURL(sample.latestReports, 'json'));
      this.props.router.push(`/proficiency-samples/profsample-${sample.id}`);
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

  render() {
    const {isChanged} = this;
    const {sequence} = this.state;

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
           to: `/proficiency-samples/new`,
           label: 'New proficiency sample',
           isCurrent: true
         }]} />
        <h1>Create proficiency sample</h1>
        <p>Create a new proficiency sample.</p>
      </Col></Row>
      <Row>
        <Col sm={12} md={7}>
          <ProficiencySampleEditForm
           {...this.state}
           editableByDefault={true}
           submitText="Submit"
           showPreview={isChanged}
           showReset={isChanged}
           onSubmit={this.handleSubmit.bind(this)}
           onChange={this.handleChange.bind(this)}
           onReset={this.handleReset.bind(this)}
           onPreview={this.handlePreview.bind(this)} />
        </Col>
        <Col sm={12} md={5}>
          {sequence ? <SimilarSequences naseq={sequence.sequence} /> : null}
        </Col>
      </Row>
    </div>;
  }
}
