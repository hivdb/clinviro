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
import {SelectInput} from '@hivdb/forms';

import {createPhysician} from '../../../mutations';

/** Add it to the query of a page, along with the variable `$ptnum: ID`. */
export const physicianSelectFragment = `
  fragment PhysicianSelect on Viewer {
    physicians(contextualPtnum: $ptnum, first: 5000) {
      edges { node { id, lastname, firstname } }
    }
  }
`;

function physicianToOption({id, lastname, firstname}) {
  return {
    value: id,
    label: firstname ? `${lastname}, ${firstname}` : lastname
  };
}

// The names, whatever spaces are around the comma
const normalize = name => (
  name.split(/,/, 2).map(s => s.trim()).join(', ').toLowerCase()
);

export default function PhysicianSelect({viewer, onChange, ...props}) {
  const [newPhysician, setNewPhysician] = React.useState(null);

  const physicians = viewer.physicians.edges.map(({node}) => node);
  if (newPhysician && !physicians.some(({id}) => id === newPhysician.id)) {
    physicians.unshift(newPhysician);
  }

  async function handleCreate({label}) {
    const flag = confirm(
      'This new physician record will be added to the database ' +
      'immediately once you clicked "OK". Please confirm.'
    );
    if (!flag) {
      return;
    }
    const [lastname, firstname] = label.split(/,/, 2);
    const {physician} = await createPhysician({lastname, firstname});
    setNewPhysician(physician);
    onChange(physicianToOption(physician));
  }

  return (
    <SelectInput
     {...props}
     options={physicians.map(physicianToOption)}
     onChange={onChange}
     onCreate={handleCreate}
     isValidNewOption={label => (
       label.split(',').filter(n => n.trim()).length === 2
     )}
     isSameOption={({label}, input) => label.toLowerCase() === normalize(input)}
     filterOption={({label}, input) => (
       label.toLowerCase().startsWith(normalize(input))
     )}
     name="physician_id" label="Physician" allowCreate />
  );
}
