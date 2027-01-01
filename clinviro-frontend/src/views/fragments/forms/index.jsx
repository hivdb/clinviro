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

import {
  Form, FormGroup, FormButtons, Messages, ReadOnlyInput, TextArea,
  TextInput, ValueViewer, checkMessagesOnSubmit, hasMessageLevel, useEditable
} from '@hivdb/forms';

import SelectInput from './select-input';
import FullnameInput from './fullname-input';
import DateInput from './date-input';
import BirthdayInput from './birthday-input';
import CheckboxInput from './checkbox-input';
import MRIDInput from './mrid-input';
import SequenceInput, {getSubtypeDesc, testTestCode} from './sequence-input';
import PhysicianSelect, {physicianSelectFragment} from './physician-select';
import ClinicSelect, {clinicSelectFragment} from './clinic-select';
import style from './style.module.scss';


export {
  Form, FormGroup, FormButtons, Messages, ReadOnlyInput, SelectInput, TextArea,
  TextInput, ValueViewer, FullnameInput, DateInput, BirthdayInput,
  CheckboxInput, MRIDInput, SequenceInput, PhysicianSelect, ClinicSelect,
  physicianSelectFragment, clinicSelectFragment,
  getSubtypeDesc, testTestCode, checkMessagesOnSubmit, hasMessageLevel,
  useEditable, style};
