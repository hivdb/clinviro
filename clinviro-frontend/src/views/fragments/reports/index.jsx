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
import {FaDownload} from '@react-icons/all-files/fa/FaDownload';
import {FaRegFileWord} from '@react-icons/all-files/fa/FaRegFileWord';
import {FaRegFilePdf} from '@react-icons/all-files/fa/FaRegFilePdf';
import {FaRegFileAlt} from '@react-icons/all-files/fa/FaRegFileAlt';
import {FaTrash} from '@react-icons/all-files/fa/FaTrash';

import Button from '@hivdb/ui/button';
import QueryList from '../query-list';
import {CheckboxInput} from '../forms';
import {isEditable} from '../../../utils/editable';
import {deleteReport, generateReport} from '../../../mutations';
import {TIME_FORMAT, BACKEND_URL} from '../../../constants';

import style from './style.module.scss';

const REGENERATION_WARNING_MSG = (
  'This operation will regenerate a new version of report for ' +
  'current viewing sample. All old reports will be still kept in ' +
  'the list below. Click "OK" to continue.');


const CONTENT_TYPES = {
  'patient_sample': ['pdf', 'docx', 'txt', 'json'],
  'proficiency_sample': ['pdf', 'json'],
  'positive_control': ['json']
};

const CONTENT_TYPE_LABELS = {
  'pdf': 'PDF',
  'docx': 'MS Word',
  'txt': 'Plain Text',
  'json': 'QC report'
};

const CONTENT_TYPE_ICONS = {
  'pdf': FaRegFilePdf,
  'docx': FaRegFileWord,
  'txt': FaRegFileAlt,
  'json': FaRegFileAlt
};

const CONTENT_TYPE_BTNSTYLE = {
  'pdf': 'primary',
  'docx': 'info2',
  'txt': 'warning',
  'json': 'info'
};

export default class BaseReports extends React.Component {

  get aggregatedReports() {
    const {reports} = this.props;
    let elements = {};
    for (const {id, contentType, content, createdAt} of reports) {
      if (!content) {
        continue;
      }
      const element = elements[createdAt] = elements[createdAt] || {
        createdAt,
        reportIds: []
      };
      element[contentType] = `/depot/${JSON.parse(content).path}`;
      element.reportIds.push(id);
    }
    return Object.values(elements);
  }

  constructor() {
    super(...arguments);
    this.state = {
      generating: false,
      isRegeneratedReport: this.aggregatedReports.length > 0
    };
  }
  
  handleIsRegeneratedReportChange(e) {
    this.setState({isRegeneratedReport: e.currentTarget.checked});
  }

  async handleGenerationButtonClick(e) {
    e.preventDefault();
    const {aggregatedReports} = this;
    if (aggregatedReports.length > 0 &&
        !confirm(REGENERATION_WARNING_MSG)) {
      return;
    }
    const {type, uid, onUpdate} = this.props;
    const {isRegeneratedReport} = this.state;
    this.setState({generating: true});
    try {
      await generateReport({type, uid, isRegeneratedReport});
      onUpdate();
    }
    finally {
      this.setState({generating: false});
    }
  }

  renderDownloadButton(type, child, key = 0, btnSize = 'small',
                       btnStyle = 'default', className = undefined) {
    child = child || <FaDownload />;
    // Plain text reports should be downloaded (under their human-readable
    // filename) rather than opened inline in the browser.
    const forceDownload = type === 'txt';
    return url => {
      if (url) {
        return <Button
         key={key} className={className}
         href={type !== 'json' ? (BACKEND_URL + url + (forceDownload ? '?download=1' : '')) : undefined}
         to={type === 'json' ? `/quality-control-report?data_url=${encodeURIComponent(url)}` : undefined}
         target={forceDownload ? '_self' : '_blank'}
         btnStyle={btnStyle}
         btnSize={btnSize}>{child}</Button>;
      } else if (btnSize === 'small') {
        return 'N/A';
      } else {
        return null;
      }
    };
  }

  handleDeleteReport(reportIds) {
    return async () => {
      const confirmed = confirm(
        "You are going to delete a report and the operation " +
        "is not reversible. Please confirm.");
      if (!confirmed) {
        return;
      }
      const {type, uid, onUpdate} = this.props;
      await deleteReport({type, uid, reportIds});
      onUpdate();
    };
  }

  renderDeleteButton(reportIds) {
    return <Button
      btnSize="small"
      btnStyle="default"
      title="Delete this report"
      onClick={this.handleDeleteReport(reportIds)}>
       <FaTrash />
    </Button>;
  }

  render() {
    const {type} = this.props;
    const {aggregatedReports: elements} = this;
    const latestReport = elements[0];
    const {generating, isRegeneratedReport} = this.state;
    const columns = [{
      name: 'createdAt',
      title: 'Version',
      valueDecorator: v => moment(v).format(TIME_FORMAT)
    }];
    for (const contentType of CONTENT_TYPES[type]) {
      columns.push({
        name: contentType,
        title: CONTENT_TYPE_LABELS[contentType],
        valueDecorator: this.renderDownloadButton(contentType)
      });
    }
    if (isEditable() && elements.length > 1) {
      columns.push({
        name: 'reportIds',
        title: 'Operation',
        valueDecorator: this.renderDeleteButton.bind(this)
      });
    }
    const formExtras = <div>
      <div className={style.buttonContainer}>
        {latestReport ? CONTENT_TYPES[type].map((ctype, idx) => {
          const Icon = CONTENT_TYPE_ICONS[ctype];
          return this.renderDownloadButton(
            ctype,
            <><Icon /> {CONTENT_TYPE_LABELS[ctype]}</>,
            idx, 'normal', CONTENT_TYPE_BTNSTYLE[ctype], style.mainDownloadButton
          )(latestReport[ctype]);
        }) : null}
        <Button
         onClick={this.handleGenerationButtonClick.bind(this)}
         disabled={generating}
         className={style.generationButton}
         btnStyle="primary">Generate Report</Button>
      </div>
      <div className={style.disclaimerCheckboxContainer}>
        <CheckboxInput
         className={style.disclaimerCheckbox}
         checked={isRegeneratedReport} name="is_regenerated_report"
         onChange={this.handleIsRegeneratedReportChange.bind(this)}>
          Add disclaimer for re-generated report
        </CheckboxInput>
      </div>
      {elements.length > 0 ? <p><br />
        Below lists all historical reports that generated for current viewing sample:
      </p> : null}
    </div>;
    return (
      <QueryList {...{elements, columns, formExtras}}
       placeHolder="No previous report was found." />
    );
  }

}

/** Add it to the query of a page. */
export const reportsFragment = `
  fragment Reports on Report {
    id
    contentType
    content
    createdAt
  }
`;
