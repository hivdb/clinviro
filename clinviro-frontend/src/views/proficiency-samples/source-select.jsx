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

import {SelectInput} from '../fragments/forms';
import {PROFICIENCY_SAMPLE_SOURCES} from '../../constants';

/** Dropdown of the known sources, others can be typed in. */
export default function SourceSelect({value, onChange, ...props}) {
  const sources = !value || PROFICIENCY_SAMPLE_SOURCES.includes(value) ?
    PROFICIENCY_SAMPLE_SOURCES : [value, ...PROFICIENCY_SAMPLE_SOURCES];

  return (
    <SelectInput
     {...props}
     allowCreate
     options={sources.map(source => ({value: source, label: source}))}
     value={value}
     onChange={option => onChange(option ? option.value : null)}
     onCreate={({label}) => onChange(label)} />
  );
}
