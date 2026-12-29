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
import {FaSignOutAlt} from '@react-icons/all-files/fa/FaSignOutAlt';

import Loader from '@hivdb/ui/loader';

import {logoutUser} from '../../mutations';
import {setAuthenticated} from '../../utils/session';
import ErrorBox from '../errors/error-box';

export default function LogoutUser() {
  const [done, setDone] = React.useState(false);

  React.useEffect(
    () => {
      logoutUser().then(({userAuthenticated}) => {
        setAuthenticated(userAuthenticated);
        setDone(!userAuthenticated);
      }).catch(() => {
        // The user was told, and is still signed in
      });
    },
    []
  );

  if (!done) {
    return <Loader />;
  }

  return (
    <ErrorBox IconComponent={FaSignOutAlt}>
      You have been signed out of this account.
      Please close this window.
    </ErrorBox>
  );
}
