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

import {Route} from 'found';

import queryPage from '../../utils/query-page';
import PositiveControlQueryList, {
  positiveControlListQuery, preparePositiveControlQueryParams
} from './query-list';
import NewPositiveControl from './new';
import OnePositiveControl, {onePositiveControlQuery} from './one';
import PositiveControlReports, {positiveControlReportsQuery} from './reports';

const routes = (
  <Route path="positive-controls">
    <Route
     {...queryPage(
       PositiveControlQueryList, positiveControlListQuery,
       preparePositiveControlQueryParams
     )} />
    <Route path="new" Component={NewPositiveControl} />
    <Route
     path="posctl-:id"
     {...queryPage(OnePositiveControl, onePositiveControlQuery)} />
    <Route
     path="posctl-:id/reports"
     {...queryPage(PositiveControlReports, positiveControlReportsQuery)} />
  </Route>
);

export default routes;
