# ClinViro
# Copyright (C) 2017 Stanford HIVDB team.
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

import re
import unicodedata


GENE_CHOICES = [
    ('PR', 'PR'),
    ('RT', 'RT'),
    ('IN', 'IN'),
]


SPECIMEN_TYPE_CHOICES = [
    ('plasma', 'plasma'),
]


def escape_like_query(pattern, escape='\\'):
    return (pattern
            .replace('%', escape + '%')
            .replace('_', escape + '_'))


def edit_distance(left, right):
    """Number of typos between two short texts

    A typo is a changed, missing or extra character, or two neighbouring
    characters in the wrong order.
    """
    before, previous = None, list(range(len(right) + 1))
    for i, lchar in enumerate(left, 1):
        current = [i]
        for j, rchar in enumerate(right, 1):
            distance = min(
                previous[j] + 1,
                current[j - 1] + 1,
                previous[j - 1] + (lchar != rchar))
            if i > 1 and j > 1 and \
                    left[i - 2:i] == right[j - 1] + right[j - 2]:
                distance = min(distance, before[j - 2] + 1)
            current.append(distance)
        before, previous = previous, current
    return previous[-1]


def _get_words(text):
    """Words without accents, punctuation and letter case"""
    text = unicodedata.normalize('NFKD', text or '')
    text = ''.join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"['\u2019.]", '', text.lower())
    return re.findall(r'[^\W_]+', text)


def is_name_similar(name_a, name_b):
    """Tell if two (lastname, firstname) can be the same person"""
    (last_a, first_a), (last_b, first_b) = [
        [_get_words(part) for part in name] for name in (name_a, name_b)]
    text_a = ''.join(last_a + first_a)
    # the second one is for a lastname entered as the firstname
    for words_b in (last_b + first_b, first_b + last_b):
        text_b = ''.join(words_b)
        # two typos are too many for a short name
        limit = 2 if min(len(text_a), len(text_b)) >= 8 else 1
        if edit_distance(text_a, text_b) <= limit:
            return True
    # a middle name that was entered only once
    shared = min(len(first_a), len(first_b))
    return (shared > 0 and last_a == last_b and
            first_a[:shared] == first_b[:shared])


def is_mrid_similar(mrid_a, mrid_b):
    """Tell if two medical record numbers can be the same one"""
    if mrid_a == mrid_b:
        return True
    mrid_a, mrid_b = [
        ''.join(_get_words(mrid)).lstrip('0') for mrid in (mrid_a, mrid_b)]
    if not mrid_a or not mrid_b:
        return False
    if mrid_a == mrid_b:
        return True
    # short numbers are too close to each other to look for typos
    return (min(len(mrid_a), len(mrid_b)) >= 5 and
            edit_distance(mrid_a, mrid_b) <= 1)
