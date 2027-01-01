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

import {BACKEND_URL} from '../constants';

const URL = `${BACKEND_URL}/graphql`;
// Reports of large numbers of samples take their time
const TIMEOUT = 20 * 60 * 1000;
const RETRY_DELAYS = [1000, 3000];

async function send(query, variables) {
  const response = await fetch(URL, {
    method: 'POST',
    credentials: 'include',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({query, variables}),
    signal: AbortSignal.timeout(TIMEOUT)
  });
  if (!response.ok) {
    throw new Error(`The server answered with status ${response.status}.`);
  }
  return response.json();
}

function getData({data, errors}) {
  if (errors && errors.length > 0) {
    throw new Error(errors.map(({message}) => message).join('\n'));
  }
  return data;
}

/**
 * Asks the server for data. A failed request is sent again after a while.
 *
 * @param text - the query
 * @param variables - its variables, those that are `null` are left out
 */
export async function query(text, variables = {}) {
  variables = Object.fromEntries(
    Object.entries(variables).filter(([, value]) => (
      value !== null && value !== undefined
    ))
  );
  let result;
  for (const delay of [...RETRY_DELAYS, null]) {
    try {
      result = await send(text, variables);
      break;
    }
    catch (error) {
      if (delay === null || error.name === 'TimeoutError') {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  return getData(result);
}

/**
 * Changes data on the server. The request is sent only once, because it may
 * have had an effect even when it failed. The user gets to know the error.
 *
 * @param name - name of the mutation, such as "createPatient"
 * @param input - values of its input type
 * @param fields - what to return
 */
export async function mutate(name, input, fields) {
  const inputType = `${name[0].toUpperCase()}${name.slice(1)}Input`;
  try {
    const data = getData(await send(
      `mutation ($input: ${inputType}!) { ${name}(input: $input) { ${fields} } }`,
      {input}
    ));
    return data[name];
  }
  catch (error) {
    window.alert(
      'Something went wrong, your change may not have been saved:\n' +
      error.message
    );
    throw error;
  }
}
