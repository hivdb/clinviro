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
import {Link, useRouter} from 'found';
import {FaHourglassHalf} from '@react-icons/all-files/fa/FaHourglassHalf';

import ErrorBox from './error-box';

// Seconds
const COUNTDOWN = 5;

/**
 * Goes to another page after a few seconds, unless the user cancels it.
 *
 * @param to - path of the page
 * @param restartOn - the countdown starts again when this value changes,
 *   because the user is still working on the current page
 * @param children - name of the page
 */
export default function OptionalRedirect({to, restartOn, children}) {
  const {router} = useRouter();
  const [countdown, setCountdown] = React.useState(COUNTDOWN);
  const [cancelled, setCancelled] = React.useState(false);

  React.useEffect(
    () => {
      if (cancelled) {
        return undefined;
      }
      let rest = COUNTDOWN;
      setCountdown(rest);
      const interval = setInterval(() => {
        rest --;
        setCountdown(rest);
        if (rest === 0) {
          clearInterval(interval);
          router.push(to);
        }
      }, 1000);
      return () => clearInterval(interval);
    },
    [router, to, restartOn, cancelled]
  );

  if (cancelled) {
    return null;
  }

  const handleCancel = e => {
    e.preventDefault();
    setCancelled(true);
  };

  return (
    <ErrorBox narrow IconComponent={FaHourglassHalf}>
      The page will be redirect to{' '}
      <Link to={to}>{children}</Link>{' '}
      in {countdown} second{countdown > 1 ? 's' : ''}.<br />
      <a href="#" onClick={handleCancel}>
        Click here
      </a> to cancel it.
    </ErrorBox>
  );
}
