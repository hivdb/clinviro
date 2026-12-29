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

import {BrowserProtocol, createQueryMiddleware} from 'farce';
import {
  RedirectException, Route, createFarceRouter, createRender, makeRouteConfig,
  resolver
} from 'found';

import Home from './views/home';
import Layout from './views/layout';
import PageNotFound from './views/errors/page-not-found';
import patientRoutes from './views/patients/routes';
import userRoutes from './views/users/routes';
import positiveControlRoutes from './views/positive-controls/routes';
import proficiencySampleRoutes from './views/proficiency-samples/routes';
import QualityControlReport from './views/qc-report';
import {isAuthenticated} from './utils/session';

// Runs before any page asks for its data
function checkAuth({location: {pathname, search}}) {
  if (isAuthenticated() || pathname.startsWith('/users/log')) {
    return null;
  }
  const query = {};
  if (pathname !== '/') {
    query.r = pathname;
    query.q = search;
  }
  throw new RedirectException({pathname: '/users/login', query});
}

const routeConfig = makeRouteConfig(
  <Route path="/" getData={checkAuth} Component={Layout}>
    <Route Component={Home} />
    {patientRoutes}
    {userRoutes}
    {positiveControlRoutes}
    {proficiencySampleRoutes}
    <Route path="quality-control-report" Component={QualityControlReport} />
    <Route path=":path*" Component={PageNotFound} />
  </Route>
);

// The ready-made middleware of farce depends on an outdated parser
const queryMiddleware = createQueryMiddleware({
  parse: search => Object.fromEntries(new URLSearchParams(search)),
  stringify: query => new URLSearchParams(
    Object.entries(query).filter(([, value]) => value !== null && value !== undefined)
  ).toString()
});

const FarceRouter = createFarceRouter({
  historyProtocol: new BrowserProtocol(),
  historyMiddlewares: [queryMiddleware],
  routeConfig,
  render: createRender({})
});

export default function Router() {
  return <FarceRouter resolver={resolver} />;
}
