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

import {FaExclamationTriangle} from '@react-icons/all-files/fa/FaExclamationTriangle';

import ErrorBox from '../views/errors/error-box';
import {query} from './graphql';

/**
 * Props of a `<Route>` whose page needs data. The previous page stays until the
 * data arrived. Every visit asks the server again, because other users may have
 * changed the data in the meantime.
 *
 * @param Component - The page. Its props are the variables, `viewer` with the
 *   data, and `params`, `location` and `router` of the current address.
 * @param text - the query
 * @param getVariables - makes the variables of the query from the parameters in
 *   the path and the location
 */
export default function queryPage(
  Component, text, getVariables = params => params
) {
  return {
    Component,
    async getData({params, location}) {
      const variables = getVariables(params, {location});
      try {
        return {variables, viewer: (await query(text, variables)).viewer};
      }
      catch (error) {
        console.error(error);
        return {error};
      }
    },
    render({props, data, match}) {
      if (!props || !data) {
        return undefined;
      }
      if (data.error) {
        return (
          <ErrorBox IconComponent={FaExclamationTriangle}>
            The data of this page can not be loaded. Please try again later.
          </ErrorBox>
        );
      }
      return (
        <Component
          {...data.variables}
          viewer={data.viewer}
          params={match.params}
          location={match.location}
          router={props.router}
        />
      );
    }
  };
}
