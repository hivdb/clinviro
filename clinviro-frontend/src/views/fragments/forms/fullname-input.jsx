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

import {TextInput} from '@hivdb/forms';


export default function FullnameInput({onChange, ...props}) {

  function handleChange(value) {
    let [lastname, firstname] = value.split(/,/, 2);
    if (firstname) {
      firstname = firstname.replace(/^\s+/, '');
      if (firstname.length) {
        lastname = lastname && lastname.trim();
      }
      value = `${lastname}, ${firstname}`;
    }
    else {
      firstname = '';
    }
    value = value.replace(/^\s*,\s*$/, '');
    onChange({value, lastname, firstname});
  }

  return (
    <TextInput
     {...props}
     delimiter=", "
     placeholder={['Lastname', 'Firstname']}
     name="fullname" onChange={handleChange} />
  );
}
