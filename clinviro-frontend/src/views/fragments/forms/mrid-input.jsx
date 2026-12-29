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
import {GoArrowRight} from '@react-icons/all-files/go/GoArrowRight';
import {GoArrowDown} from '@react-icons/all-files/go/GoArrowDown';
import {
  FormButtons, FormGroup, Messages, ReadOnlyInput, SelectInput, ValueViewer
} from '@hivdb/forms';
import Button from '@hivdb/ui/button';
import Dialog, {useCloseDialog} from '@hivdb/ui/dialog';

import style from './style.module.scss';


function MergeMRIDForm({
  onSubmit, allMRIDs, unmergeableMRIDs, mridTo: initialMridTo, mridFrom
}) {
  const closeDialog = useCloseDialog();
  const [mridTo, setMridTo] = React.useState(initialMridTo);
  const isChanged = mridTo !== initialMridTo;

  function handleSubmit(e) {
    e.preventDefault();
    closeDialog();
    onSubmit(mridTo);
  }

  function handleReset(e) {
    e.preventDefault();
    setMridTo(initialMridTo);
  }

  return (
    <div>
      <h2>Merge MRNs</h2>
      <p>
        This medical record number is referred by at least one patient
        visit record. Therefore it can not be deleted but can only be
        merged into another MRN.
      </p>
      <p>
        Select the desired target MRN from the dropdown box below. Then
        click "Save" button to save your change. MRNs that are pending
        for merging operations are not selectable.
      </p>
      <p>
        This operation is not reversable once applied in the main form.
      </p>
      <ReadOnlyInput name="mrid_from" label="MRN" value={mridFrom} />
      <div className={style.arrowDown}>
        <GoArrowDown />
      </div>
      <SelectInput
       options={allMRIDs.map(mrid => ({
         value: mrid,
         label: mrid,
         isDisabled: mrid === mridFrom || unmergeableMRIDs.includes(mrid)
       }))}
       label="Merge to"
       name="mrid_to"
       value={mridTo}
       onChange={option => setMridTo(option ? option.value : null)} />
      <FormButtons
       submitText="Save"
       onSubmit={handleSubmit}
       onReset={handleReset}
       showSubmit={isChanged}
       showReset={isChanged}>
        {isChanged ? null : <Button onClick={closeDialog}>Close</Button>}
      </FormButtons>
    </div>
  );
}


/** Medical record numbers of a patient, which can be added and merged. */
export default class MRIDInput extends React.Component {

  static defaultProps = {
    editableByDefault: true,
    readOnly: false,
    messages: [],
    indelibleMRIDs: [],
    value: []
  }

  constructor() {
    super(...arguments);
    const {editableByDefault: editable} = this.props;
    this.state = {currentMergingMRID: null, editable};
    this.fieldRef = React.createRef();
    this.blurListener = this.blurListener.bind(this);
  }

  componentWillUnmount() {
    window.removeEventListener('click', this.blurListener);
  }

  // The number that is being typed is already a part of the value
  get valueCount() {
    const {value, activeValue} = this.props;
    if (activeValue) {
      return value.length - 1;
    }
    return value.length;
  }

  blurListener(e) {
    // Buttons of this field can be gone by now, so look at the path of the event
    if (!e.composedPath().includes(this.fieldRef.current)) {
      this.handleBlur();
    }
  }

  makeEditable() {
    this.setState({editable: true});
    setTimeout(() => {
      window.addEventListener('click', this.blurListener);
    });
  }

  handleBlur() {
    const {editableByDefault} = this.props;
    if (!editableByDefault) {
      this.setState({editable: false});
      window.removeEventListener('click', this.blurListener);
      this.addMRID();
    }
  }

  handleInputKeyDown(e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      this.addMRID();
    }
  }

  handleInputChange(e) {
    const {valueCount} = this;
    const {value, onChange} = this.props;
    const activeMRID = e.currentTarget.value;
    const cleanedValue = activeMRID.trim();
    if (cleanedValue && value.indexOf(cleanedValue) === -1) {
      onChange({activeMRID, mrids: value.slice(0, valueCount).concat([cleanedValue])});
    } else {
      onChange({activeMRID, mrids: value.slice(0, valueCount)});
    }
  }

  addMRID() {
    this.props.onChange({activeMRID: ''});
  }

  openDialog(mrid) {
    return e => {
      e.preventDefault();
      this.setState({currentMergingMRID: mrid});
    };
  }

  closeDialog() {
    this.setState({currentMergingMRID: null});
  }

  removeMRID(mrid) {
    return e => {
      e.preventDefault();
      const {value, onChange} = this.props;
      onChange({mrids: value.filter(one => one !== mrid)});
    };
  }

  mergeMRID(mrid) {
    return mridTo => {
      const {mergedMRIDs, onChange} = this.props;
      onChange({mergedMRIDs: {...mergedMRIDs, [mrid]: mridTo}});
    };
  }

  renderMRID(mrid) {
    const mergedTo = this.props.mergedMRIDs[mrid];
    return mergedTo ? <>
      <span className={style.mergeFrom}>{mrid}<GoArrowRight /></span>
      {mergedTo}
    </> : mrid;
  }

  renderAction(mrid) {
    const {indelibleMRIDs, mergedMRIDs} = this.props;
    if (this.valueCount < 2 || Object.values(mergedMRIDs).includes(mrid)) {
      return null;
    }
    return indelibleMRIDs.includes(mrid) ?
      <a href="#" onClick={this.openDialog(mrid)}>(merge to)</a> :
      <a href="#" onClick={this.removeMRID(mrid)}>(remove)</a>;
  }

  render() {
    const {valueCount} = this;
    const {activeValue, mergedMRIDs, messages, readOnly} = this.props;
    let {value} = this.props;
    const {editable, currentMergingMRID} = this.state;
    if (activeValue.trim().length > 0) {
      value = value.slice(0, valueCount);
    }

    return (
      <FormGroup>
        <label htmlFor="mrid">MRNs:</label>
        {editable ?
         <span className={style.multiple} ref={this.fieldRef}>
           {value.map((mrid, idx) => (
             <div key={idx} className={style.oneOfMultiple}>
               {this.renderMRID(mrid)}
               {this.renderAction(mrid)}
             </div>
           ))}
           <input
            type="text" id="mrid"
            value={activeValue}
            onChange={this.handleInputChange.bind(this)}
            onKeyDown={this.handleInputKeyDown.bind(this)}
            name="mrid" placeholder="000000000000000" />
           <Button onClick={this.addMRID.bind(this)}>+</Button>
           {currentMergingMRID ?
            <Dialog
             onClose={this.closeDialog.bind(this)}
             width="42rem">
              <MergeMRIDForm
               unmergeableMRIDs={Object.keys(mergedMRIDs)}
               allMRIDs={value}
               mridTo={mergedMRIDs[currentMergingMRID] || null}
               mridFrom={currentMergingMRID}
               onSubmit={this.mergeMRID(currentMergingMRID)} />
            </Dialog> : null}
         </span> :
         <ValueViewer
          readOnly={readOnly}
          className={style.valueViewer}
          makeEditable={this.makeEditable.bind(this)}>
           <span className={style.multiple}>
             {value.map((mrid, idx) => (
               <div key={idx} className={style.oneOfMultiple}>
                 {this.renderMRID(mrid)}
               </div>
             ))}
           </span>
         </ValueViewer>}
        <Messages messages={messages} />
      </FormGroup>
    );
  }
}
