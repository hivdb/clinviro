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
import {concatFasta, parseFasta} from '@hivdb/bio/fasta';
import readFile from '@hivdb/files/read-file';
import {
  FormButtons, FormGroup, Messages, checkMessagesOnSubmit, hasMessageLevel
} from '@hivdb/forms';
import Button from '@hivdb/ui/button';
import Dialog, {useCloseDialog} from '@hivdb/ui/dialog';
import FileInput from '@hivdb/ui/file-input';

import querySierra from '../../../utils/sierra';
import CheckboxInput from './checkbox-input';
import style from './style.module.scss';


async function getSequenceMeta(header, sequence) {
  const {sequenceAnalysis: [result]} = await querySierra(`
    query getSequenceMeta($sequence: UnalignedSequenceInput!) {
      viewer {
        sequenceAnalysis(sequences: [$sequence]) {
          availableGenes { name }
          bestMatchingSubtype {
            name: displayWithoutDistance,
            distancePcnt
          }
        }
      }
    }
  `, {sequence: {header, sequence}});
  return {
    genes: result.availableGenes
      .map(({name}) => name)
      .filter(name => ['PR', 'RT', 'IN'].includes(name)),
    subtype: result.bestMatchingSubtype
  };
}

export function getSubtypeDesc({name, distancePcnt}) {
  if (distancePcnt) {
    return `${name} (${distancePcnt})`;
  } else {
    return name;
  }
}

export function testTestCode(testCode, genes) {
  if (!genes || genes.length === 0) {
    return null;
  }
  if (testCode === 'AVRT') {
    return genes.join('') === 'PRRT';
  }
  else if (testCode === 'AVIN') {
    return genes.join('') === 'IN';
  }
  return null;
}


class SequenceForm extends React.Component {

  constructor() {
    super(...arguments);
    this.state = this.initialState;
    this._delayTimeout = null;
    this._value = this.state.value;
  }

  get initialState() {
    if (!this.props.sequence) {
      return {
        value: '',
        genes: [],
        ready: false,
        invalid: false,
        subtype: null
      };
    }
    const {header, sequence, genes, subtype, fileName} = this.props.sequence;
    return {
      value: concatFasta(header, sequence), fileName,
      genes, subtype, ready: false, invalid: false
    };
  }

  get isChanged() {
    return (
      (this.state.value !== this.initialState.value) &&
      this.sequences.length > 0 && this.sequences[0].sequence.length > 0
    );
  }

  handleReset(e) {
    clearTimeout(this._delayTimeout);
    this._value = this.initialState.value;
    this.setState({fileName: undefined, ...this.initialState});
    e.preventDefault();
  }

  prepareSequence() {
    const [{header, sequence}] = this.sequences;
    const {genes, subtype, fileName} = this.state;
    return {header, sequence, genes, subtype, fileName};
  }

  handleSubmit(e) {
    e.preventDefault();
    checkMessagesOnSubmit(this.validate(), () => this.submit(), () => null);
  }

  submit() {
    const {onChange, closeDialog} = this.props;
    onChange(this.prepareSequence());
    closeDialog();
  }

  /** Shows a sequence and analyzes it, the result is also returned. */
  async setValue(value, fileName = this.state.fileName) {
    this.setState({
      value, fileName, genes: [], subtype: null,
      ready: false, invalid: false
    });
    this._value = value;
    const [seqobj] = parseFasta(value, fileName || 'Pasted');
    if (!seqobj || !seqobj.sequence) {
      return null;
    }
    const {header, sequence} = seqobj;
    const {genes, subtype} = await getSequenceMeta(header, sequence);
    if (this._value !== value) {
      // the user went on typing
      return null;
    }
    this.setState({
      genes, subtype, ready: true,
      invalid: genes.length === 0
    });
    return {header, sequence, genes, subtype, fileName};
  }

  async componentDidMount() {
    const {value, genes, subtype} = this.state;
    if (value && (genes.length === 0 || !subtype ||
                  subtype.name === '-' || !subtype.distancePcnt)) {
      const result = await this.setValue(value);
      if (result) {
        this.props.onChange(result);
      }
    }
  }

  componentWillUnmount() {
    clearTimeout(this._delayTimeout);
    this._value = null;
  }

  async handleFileInputChange([file]) {
    if (!file || !(/^text\/.+$|^$/.test(file.type))) {
      return;
    }
    clearTimeout(this._delayTimeout);
    if (await this.setValue(await readFile(file), file.name)) {
      // Take the sequence over right away, unless there is something to check
      this.setState({}, () => {
        if (!hasMessageLevel(this.validate(), 'warning')) {
          this.submit();
        }
      });
    }
  }

  handleTextAreaChange(e) {
    const value = e.currentTarget.value;
    this._value = value;
    this.setState({
      value, genes: [], subtype: null, ready: false, invalid: false
    });
    clearTimeout(this._delayTimeout);
    this._delayTimeout = setTimeout(() => this.setValue(value), 1000);
  }

  get sequences() {
    const {value, fileName} = this.state;
    return parseFasta(value, fileName || 'Pasted');
  }

  validate() {
    const {testCode} = this.props;
    const {genes, subtype, invalid} = this.state;
    const {sequences} = this;
    let messages = [];
    if (sequences.length > 1) {
      messages.push({
        text: ('More than one sequences were found. ' +
               'Only the first sequence will be uploaded.'),
        level: 'warning'
      });
    }
    if (testTestCode(testCode, genes) === false) {
      messages.push({
        text: <span>
          Input sequence doesn't match current selected
          test code <strong>{testCode}</strong>.
        </span>,
        level: 'warning'
      });
    }
    if (invalid) {
      messages.push({
        text: 'Invalid sequence detected.',
        level: 'error'
      });
    }
    if (genes.length > 0) {
      messages.push({
        text: `Gene(s): ${genes.join(', ')}`,
        level: 'info'
      });
    }
    if (subtype) {
      messages.push({
        text: `Subtype: ${getSubtypeDesc(subtype)}`,
        level: 'info'
      });
    }
    return messages;
  }

  render() {
    const {readOnly, closeDialog} = this.props;
    const {value, ready, invalid, fileName} = this.state;
    const {isChanged} = this;
    const messages = this.validate();

    return <div className={style.sequenceForm}>
      <p>Choose FASTA file or paste sequence here.</p>
      <FormGroup>
        <FileInput
          onChange={this.handleFileInputChange.bind(this)}
          fileName={fileName || ''} disabled={readOnly}
          accept="text/plain,text/x-fasta,.fasta,.fas,.fna"
          btnStyle="default"
          name="upload" />
      </FormGroup>
      <FormGroup>
        <textarea
          rows="7" disabled={readOnly}
          onChange={this.handleTextAreaChange.bind(this)}
          name="sequence" value={value} />
      </FormGroup>
      <Messages messages={messages} />
      <FormButtons
        showSubmit={!readOnly && isChanged && ready && !invalid}
        onSubmit={this.handleSubmit.bind(this)}
        submitText="Upload"
        showReset={isChanged}
        onReset={this.handleReset.bind(this)}>
        {isChanged ? null :
          <Button onClick={closeDialog}>Close</Button>}
      </FormButtons>
    </div>;
  }

}

function SequenceDialogContent(props) {
  return <SequenceForm {...props} closeDialog={useCloseDialog()} />;
}


export default class SequenceInput extends React.Component {

  static defaultProps = {
    readOnly: false,
    onAmplifiableChange: () => null,
    messages: []
  }

  constructor() {
    super(...arguments);
    this.state = {showDialog: false};
  }

  openDialog() {
    this.setState({showDialog: true});
  }

  closeDialog() {
    this.setState({showDialog: false});
  }

  handleUnamplifiableChange(e) {
    const {onAmplifiableChange} = this.props;
    onAmplifiableChange(!e.currentTarget.checked);
  }

  handleChange(value) {
    const {onChange, onAmplifiableChange} = this.props;
    onAmplifiableChange(true);
    onChange(value);
  }

  clearSequence(e) {
    const {readOnly} = this.props;
    e.preventDefault();
    if (!readOnly) {
      this.props.onChange(null);
    }
  }

  render() {
    const {value, testCode, readOnly, isAmplifiable, messages} = this.props;
    const {showDialog} = this.state;

    return (
      <FormGroup>
        <label>Sequence:</label>
        <div className={style.inputWrapper}>
          <Button
            onClick={this.openDialog.bind(this)}>
            {readOnly ? 'Detail' : 'Upload'}...
          </Button>
          {value ?
            <span className={style.sequenceName}>
              {value.fileName || 'Untitled sequence'}
              &nbsp;{readOnly ? null : <a href="#" onClick={this.clearSequence.bind(this)}
                title="clear sequence">(×)</a>}
            </span> :
            <CheckboxInput
              className={style.pullRight} name="unamplifiable"
              checked={!isAmplifiable} disabled={readOnly}
              onChange={this.handleUnamplifiableChange.bind(this)}>
              Unamplifiable
            </CheckboxInput>
          }
          {showDialog ?
            <Dialog
              onClose={this.closeDialog.bind(this)}
              closeOnBlur={false}>
              <SequenceDialogContent
                sequence={value}
                {...{readOnly, testCode}}
                onChange={this.handleChange.bind(this)} />
            </Dialog> : null}
        </div>
        <Messages messages={messages} />
      </FormGroup>
    );

  }

}
