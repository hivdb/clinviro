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
import BaseCheckboxInput from '@hivdb/ui/checkbox-input';

/** Checkbox with a text next to it, or with `noLabel` just the box. */
export default function CheckboxInput({
  noLabel = false, label, children, ...props
}) {
  const id = React.useId();
  return (
    <BaseCheckboxInput
     {...props} id={id} tabIndex={-1}
     aria-label={noLabel ? label : undefined}>
      {noLabel ? null : children || label}
    </BaseCheckboxInput>
  );
}
