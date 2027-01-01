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
import Dialog from '@hivdb/ui/dialog';

import querySierra from '../../../utils/sierra';
import style from './style.module.scss';


async function getMutations(sequence) {
  const {sequenceAnalysis: [result]} = await querySierra(`
    query getMutations($sequence: UnalignedSequenceInput!) {
      viewer {
        sequenceAnalysis(sequences: [$sequence]) {
          alignedGeneSequences(includeGenes: [PR, RT, IN]) {
            gene { name }
            mutations { shortText }
          }
        }
      }
    }
  `, {sequence: {header: 'seq', sequence}});
  return result.alignedGeneSequences.map(({gene, mutations}) => ({
    gene: gene.name,
    geneMuts: mutations.map(({shortText}) => shortText)
  }));
}


/** Dialog with the mutations of a sequence. */
export default function SequenceViewer({sequence, onClose}) {
  const [mutations, setMutations] = React.useState([]);

  React.useEffect(
    () => {
      let cancelled = false;
      getMutations(sequence).then(result => {
        if (!cancelled) {
          setMutations(result);
        }
      });
      return () => {
        cancelled = true;
      };
    },
    [sequence]
  );

  return <Dialog onClose={onClose} width="42rem">
    <div className={style.viewerInner}>
      {mutations.map(({gene, geneMuts}, idx) => (
        <div key={idx}>
          {gene} Mutations: {geneMuts.join(', ') ||
              <span className={style.empty}>EMPTY</span>}
        </div>
      ))}
    </div>
  </Dialog>;
}
