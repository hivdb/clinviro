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

import Loader from '@hivdb/ui/loader';

import useQuery from '../../../utils/use-query';
import PatientSampleInfobox, {patientSampleFragment} from './patient-sample-infobox';
import PositiveControlInfobox, {positiveControlFragment} from './positive-control-infobox';
import ProficiencySampleInfobox, {proficiencySampleFragment} from './proficiency-sample-infobox';

const QUERY = `
  query (
    $naseq: String, $removePositiveControls: Boolean, $ptnumExclude: ID
  ) {
    viewer {
      similarSequences(
        naseq: $naseq,
        removePositiveControls: $removePositiveControls,
        ptnumExclude: $ptnumExclude
      ) {
        type
        patientSample { ...PatientSampleInfobox }
        positiveControl { ...PositiveControlInfobox }
        proficiencySample { ...ProficiencySampleInfobox }
        pident
      }
    }
  }
  ${patientSampleFragment}
  ${positiveControlFragment}
  ${proficiencySampleFragment}
`;

const INFOBOXES = {
  patient_sample: PatientSampleInfobox,
  positive_control: PositiveControlInfobox,
  proficiency_sample: ProficiencySampleInfobox
};

/** Known samples whose sequence is almost the same as `naseq`. */
export default function SimilarSequences({
  naseq, removePositiveControls = false, ptnumExclude = null
}) {
  const data = useQuery(QUERY, {naseq, removePositiveControls, ptnumExclude});
  if (!data) {
    return <Loader />;
  }

  const {viewer: {similarSequences}} = data;
  const size = similarSequences.length;
  if (size === 0) {
    return <div>
      Good news, no similar sequence was found.
    </div>;
  }

  return <div>
    <p>I found {size} similar sequence{size > 1 ? 's' : ''}:</p>
    {similarSequences.map((node, idx) => {
      const SimilarInfobox = INFOBOXES[node.type];
      return (
        <SimilarInfobox {...node} key={idx} distance={100 - node.pident} />
      );
    })}
  </div>;
}
