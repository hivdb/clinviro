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

import {createClinic} from '../../../mutations';

/** Add it to the query of a page, along with the variable `$ptnum: ID`. */
export const clinicSelectFragment = `
  fragment ClinicSelect on Viewer {
    clinics(contextualPtnum: $ptnum, first: 5000) {
      edges { node { id, name, isActive, canonical { id } } }
    }
  }
`;

const clinicToOption = ({id, name}) => ({value: id, label: name});

export default function ClinicSelect({viewer, value, onChange, ...props}) {
  const [newClinic, setNewClinic] = React.useState(null);

  const clinics = viewer.clinics.edges.map(({node}) => node);
  if (newClinic && !clinics.some(({id}) => id === newClinic.id)) {
    clinics.unshift(newClinic);
  }
  const options = clinics
    // Old names and closed clinics are only shown where they are used
    .filter(({id, isActive, canonical}) => (
      (isActive && !canonical) || id === value
    ))
    .map(clinicToOption);

  async function handleCreate({label}) {
    const flag = confirm(
      'This new clinic record will be added to the database ' +
      'immediately once you clicked "OK". Please confirm.'
    );
    if (!flag) {
      return;
    }
    const {clinic} = await createClinic({name: label});
    setNewClinic(clinic);
    onChange(clinicToOption(clinic));
  }

  return (
    <SelectInput
     {...props}
     options={options} value={value} onChange={onChange}
     onCreate={handleCreate}
     filterOption={({label}, input) => (
       label.toLowerCase().startsWith(input.trim().toLowerCase())
     )}
     name="clinic_id" label="Clinic" allowCreate />
  );
}
