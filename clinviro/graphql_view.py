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

import json
import traceback

from flask import Response, current_app as app, render_template, request
from flask.views import View
from graphql import GraphQLError, OperationType, get_operation_ast, parse


class BadRequest(Exception):

    def __init__(self, message, status=400, headers=None):
        super().__init__(message)
        self.status = status
        self.headers = headers


def drop_nulls(value):
    """Treat a null variable or input field like one that was left out

    GraphQL tells the two apart since graphql-core 3. The frontend sends null
    for every empty field, and the resolvers expect such fields to be absent.
    """
    if isinstance(value, dict):
        return {key: drop_nulls(val)
                for key, val in value.items() if val is not None}
    if isinstance(value, list):
        return [drop_nulls(val) for val in value]
    return value


def log_error(error):
    """Log where an error happened, but not its message

    The message of a database error contains the values of the record. These
    are patient data and don't belong in a log file.
    """
    original = error.original_error
    app.logger.error(
        'GraphQL error at %s: %s\n%s',
        '.'.join(str(key) for key in error.path or []),
        type(original).__name__,
        ''.join(traceback.format_tb(original.__traceback__)))


class GraphQLView(View):
    """Replacement of the abandoned package Flask-GraphQL"""

    methods = ['GET', 'POST']
    init_every_request = False

    def __init__(self, schema):
        self.schema = schema

    def dispatch_request(self):
        if self.wants_graphiql():
            return render_template('graphiql.html')
        try:
            result = self.execute(**self.parse_request())
        except BadRequest as e:
            return self.respond(
                {'errors': [{'message': str(e)}]}, e.status, e.headers)
        for error in result.errors or []:
            if error.original_error:
                log_error(error)
        # there is no data at all if the operation was not valid
        return self.respond(
            result.formatted, 400 if result.data is None else 200)

    @staticmethod
    def wants_graphiql():
        accepted = request.accept_mimetypes
        return (
            request.method == 'GET' and
            'raw' not in request.args and
            accepted['text/html'] > accepted['application/json'])

    @staticmethod
    def respond(data, status, headers=None):
        return Response(
            json.dumps(data), status, headers,
            content_type='application/json')

    @staticmethod
    def parse_request():
        body = {}
        if request.mimetype == 'application/graphql':
            body = {'query': request.get_data(as_text=True)}
        elif request.mimetype == 'application/json':
            body = request.get_json(silent=True)
            if not isinstance(body, dict):
                raise BadRequest('POST body sent invalid JSON.')
        elif request.form:
            body = request.form.to_dict()
        params = {**request.args.to_dict(), **body}
        query = params.get('query')
        if not query or not isinstance(query, str):
            raise BadRequest('Must provide query string.')
        variables = params.get('variables') or {}
        if isinstance(variables, str):
            try:
                variables = json.loads(variables)
            except ValueError:
                raise BadRequest('Variables are invalid JSON.')
        if not isinstance(variables, dict):
            raise BadRequest('Variables must be an object.')
        return {
            'query': query,
            'variables': variables,
            'operation_name': params.get('operationName') or None}

    def execute(self, query, variables, operation_name):
        if request.method == 'GET':
            try:
                operation = get_operation_ast(parse(query), operation_name)
            except GraphQLError:
                operation = None  # reported by the execution below
            if operation and operation.operation != OperationType.QUERY:
                raise BadRequest(
                    'Can only perform a {} operation from a POST request.'
                    .format(operation.operation.value),
                    405, {'Allow': 'POST'})
        return self.schema.execute(
            query,
            variables=drop_nulls(variables),
            operation_name=operation_name,
            context={'request': request})
