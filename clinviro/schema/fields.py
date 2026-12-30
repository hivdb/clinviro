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

from graphene_sqlalchemy import SQLAlchemyConnectionField, SQLAlchemyObjectType

from ..graphql_view import drop_nulls


class ConnectionField(SQLAlchemyConnectionField):
    """List of records without the generic `sort` and `filter` arguments"""

    def __init__(self, type_, **kwargs):
        super().__init__(type_, sort=None, filter=None, **kwargs)

    @classmethod
    def resolve_connection(cls, connection_type, model, info, args, resolved):
        return super().resolve_connection(
            connection_type, model, info, drop_nulls(args), resolved)


def relationship_field(relationship, registry, **kwargs):
    record_type = registry.get_type_for_model(relationship.mapper.entity)
    return ConnectionField(record_type.connection, **kwargs)


class RecordType(SQLAlchemyObjectType):
    """GraphQL type of a database table"""

    class Meta:
        abstract = True

    @classmethod
    def __init_subclass_with_meta__(cls, **options):
        super().__init_subclass_with_meta__(
            create_filters=False,
            connection_field_factory=relationship_field,
            **options)
