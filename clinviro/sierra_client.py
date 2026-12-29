# ClinViro
# Copyright (C) 2018 Stanford HIVDB team.
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.

# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.

# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <http://www.gnu.org/licenses/>.

import requests

SEQUENCE_ANALYSIS = """
query clinviro($sequences: [UnalignedSequenceInput]!) {
  viewer {
    sequenceAnalysis(sequences: $sequences) {
      ...F0
    }
  }
}
fragment F0 on SequenceAnalysis {
  %s
}
"""

CURRENT_VERSION = """
query clinviro {
  viewer {
    currentVersion { text, publishDate }
  }
}
"""


class SierraError(Exception):
    pass


class SierraClient:
    """The few calls of the Sierra web service that ClinViro needs

    The package sierrapy pins old versions of requests, urllib3 and others,
    so it cannot be installed beside up-to-date ones.
    """

    def __init__(self, url, timeout=300):
        self.url = url
        self.timeout = timeout

    def execute(self, query, variables=None):
        response = requests.post(
            self.url,
            json={'query': query, 'variables': variables or {}},
            headers={'User-Agent': 'clinviro'},
            timeout=self.timeout)
        try:
            result = response.json()
        except ValueError:
            result = {}
        errors = result.get('errors')
        if errors:
            raise SierraError(
                'Sierra GraphQL webservice returned errors:\n - ' +
                '\n - '.join(
                    str(e.get('message', 'Unknown server error'))
                    for e in errors))
        if not response.ok or not result.get('data'):
            raise SierraError(
                'Sierra GraphQL webservice is unavailable (HTTP {})'
                .format(response.status_code))
        return result['data']['viewer']

    def iter_sequence_analysis(self, sequences, query, step=20):
        for offset in range(0, len(sequences), step):
            result = self.execute(
                SEQUENCE_ANALYSIS % query,
                {'sequences': sequences[offset:offset + step]})
            yield from result['sequenceAnalysis']

    def sequence_analysis(self, sequences, query, step=20):
        return list(self.iter_sequence_analysis(sequences, query, step))

    def current_version(self):
        return self.execute(CURRENT_VERSION)['currentVersion']
