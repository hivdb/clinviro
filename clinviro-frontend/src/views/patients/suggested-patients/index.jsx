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
import Infobox from '@hivdb/ui/infobox';
import Loader from '@hivdb/ui/loader';

import {DATE_FORMAT} from '../../../constants';
import useQuery from '../../../utils/use-query';

const QUERY = `
  query ($fullname: String) {
    viewer {
      patients(first: 5, nameFuzzymatch: $fullname) {
        edges {
          node {
            ptnum
            firstname
            lastname
            birthday
            visits(first: 100) { edges { node { collectedAt } } }
            medicalRecords { mrid }
          }
        }
      }
    }
  }
`;

/**
 * Known patients with a similar name, to prevent that a patient is added twice.
 *
 * @param fullname - name of the new patient
 * @param onChange - called with the number of patients that were found
 */
export default function SuggestedPatients({fullname, onChange}) {
  const data = useQuery(QUERY, {fullname});

  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => {
    onChangeRef.current = onChange;
  });
  React.useEffect(
    () => {
      if (data) {
        onChangeRef.current({count: data.viewer.patients.edges.length});
      }
    },
    [data]
  );

  if (!data) {
    return <Loader />;
  }

  const {viewer: {patients: {edges}}} = data;
  let title = 'I found some patients whom have similar names:';
  if (edges.length === 1) {
    title = 'I found one patient whom has similar/same name.';
  }
  else if (edges.length === 0) {
    title = 'No similar name patient was found.';
  }

  return <div>
    <p>{title}</p>
    {edges.map(({node}, idx) => {
      const visits = node.visits.edges;
      const visitsCount = visits.length;
      return <Infobox
       key={idx}
       linkTo={`/patients/patient-${node.ptnum}/new-sample`}
       hoverTip="select this patient"
       items={[{
         title: 'Name',
         value: `${node.lastname}, ${node.firstname}`
       }, {
         title: 'DOB',
         value: node.birthday ? moment(node.birthday).format(DATE_FORMAT) : '-'
       }, {
         title: 'MRN',
         titlePlural: 'MRNs',
         value: node.medicalRecords.map(({mrid}) => mrid)
       }, {
         value: visitsCount ? <span>
           Visited {visitsCount} time
           {visitsCount > 1 ? 's' : null}. The last visit
           date is {moment(
             visits[visitsCount - 1].node.collectedAt)
             .format(DATE_FORMAT)}.
         </span> : <span>Patient has no visit record so far.</span>
       }]} />;
    })}
  </div>;
}
