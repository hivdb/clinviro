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

import moment from 'moment';
import {DateInput as BaseDateInput} from '@hivdb/forms';

const toDate = value => value ? value.toDate() : undefined;

/** Field for a day, with moment objects as values. */
export default function DateInput({
  value, onChange, minDate, maxDate, openToDate, highlightDates, ...props
}) {
  return (
    <BaseDateInput
     {...props}
     value={value && value.isValid() ? value.toDate() : null}
     onChange={date => onChange(date && moment(date))}
     minDate={toDate(minDate)}
     maxDate={toDate(maxDate)}
     openToDate={toDate(openToDate)}
     highlightDates={highlightDates && highlightDates.map(toDate)} />
  );
}
