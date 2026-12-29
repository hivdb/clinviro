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

import {createRoot} from 'react-dom/client';
import {FaExclamationTriangle} from '@react-icons/all-files/fa/FaExclamationTriangle';
import 'flexboxgrid/dist/flexboxgrid.min.css';

import './index.scss';
import Router from './routes';
import ErrorBox from './views/errors/error-box';
import {query} from './utils/graphql';
import {setAuthenticated} from './utils/session';

async function main() {
  const root = createRoot(document.getElementById('root'));
  try {
    const {viewer} = await query('query { viewer { userAuthenticated } }');
    setAuthenticated(viewer.userAuthenticated);
  }
  catch (error) {
    console.error(error);
    root.render(
      <ErrorBox IconComponent={FaExclamationTriangle}>
        The server can not be reached. Please try again later.
      </ErrorBox>
    );
    return;
  }
  root.render(<Router />);
}

main();
