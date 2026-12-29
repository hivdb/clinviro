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
import PatientQueryList, {patientListQuery, preparePatientQueryParams} from './query-list';
import NewPatient, {newPatientQuery} from './new';
import OnePatient, {onePatientQuery} from './one';
import NewSample, {newSampleQuery} from './new-sample';
import OneSample, {oneSampleQuery} from './one-sample';
import Reports, {patientReportsQuery} from './reports';
import DailyReports, {dailyReportsQuery, prepareDailyReportsQueryParams} from './daily-reports';

const routes = (
  <Route path="patients">
    <Route
     {...queryPage(PatientQueryList, patientListQuery, preparePatientQueryParams)} />
    <Route path="new-sample" {...queryPage(NewPatient, newPatientQuery)} />
    <Route
     path="daily-reports"
     {...queryPage(DailyReports, dailyReportsQuery, prepareDailyReportsQueryParams)} />
    <Route path="patient-:ptnum">
      <Route {...queryPage(OnePatient, onePatientQuery)} />
      <Route path="new-sample" {...queryPage(NewSample, newSampleQuery)} />
      <Route
       path="visits/:visitId/sample-:sampleId/reports"
       {...queryPage(Reports, patientReportsQuery)} />
      <Route
       path="visits/:visitId/sample-:sampleId"
       {...queryPage(OneSample, oneSampleQuery)} />
      <Route
       path="visits/:visitId"
       {...queryPage(OneSample, oneSampleQuery)} />
    </Route>
  </Route>
);

export default routes;
