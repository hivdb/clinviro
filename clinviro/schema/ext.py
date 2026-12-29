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

from graphene.types.json import JSONString
from graphene_sqlalchemy.converter import (convert_sqlalchemy_type,
                                           set_non_null_many_relationships)
from graphene_sqlalchemy.utils import column_type_eq
from depot.fields.sqlalchemy import UploadedFileField

# keep the schema the frontend was built for
set_non_null_many_relationships(False)


@convert_sqlalchemy_type.register(column_type_eq(UploadedFileField))
def convert_uploaded_file_to_string(type_arg, **kwargs):
    return JSONString
