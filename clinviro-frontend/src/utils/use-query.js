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

import {query} from './graphql';

/**
 * Hook that asks the server for data, again whenever the variables change.
 *
 * @returns the data, or `null` while it is loading and after an error
 */
export default function useQuery(text, variables) {
  const [result, setResult] = React.useState({key: null, data: null});
  const key = JSON.stringify(variables);

  React.useEffect(
    () => {
      let cancelled = false;
      query(text, JSON.parse(key))
        .then(data => {
          if (!cancelled) {
            setResult({key, data});
          }
        })
        .catch(error => console.error(error));
      return () => {
        cancelled = true;
      };
    },
    [text, key]
  );

  return result.key === key ? result.data : null;
}
