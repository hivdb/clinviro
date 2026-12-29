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

import classNames from 'classnames';

/** The columns of flexboxgrid, whose styles are loaded in `src/index.jsx`. */
export function Grid({className, children}) {
  return <div className={classNames('container', className)}>{children}</div>;
}

export function Row({children}) {
  return <div className="row">{children}</div>;
}

export function Col({sm, md, children}) {
  return (
    <div className={classNames(sm && `col-sm-${sm}`, md && `col-md-${md}`)}>
      {children}
    </div>
  );
}
