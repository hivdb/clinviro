"""The schema has to stay compatible with clinviro-frontend/schema.json"""
import json
import os

from .conftest import ROOT


def type_name(ref):
    if ref['kind'] == 'NON_NULL':
        return type_name(ref['ofType']) + '!'
    if ref['kind'] == 'LIST':
        return '[' + type_name(ref['ofType']) + ']'
    return ref['name']


def members(schema):
    """Every type, field, argument and enum value as one flat dictionary"""
    result = {}
    for one in schema['__schema']['types']:
        name = one['name']
        if name.startswith('__'):
            continue
        result[name] = one['kind']
        for interface in one.get('interfaces') or []:
            result[name + ' implements ' + interface['name']] = True
        for value in one.get('enumValues') or []:
            result['{}.{}'.format(name, value['name'])] = 'value'
        for field in one.get('inputFields') or []:
            result['{}.{}'.format(name, field['name'])] = \
                type_name(field['type'])
        for field in one.get('fields') or []:
            key = '{}.{}'.format(name, field['name'])
            result[key] = type_name(field['type'])
            for arg in field['args']:
                result['{}({})'.format(key, arg['name'])] = \
                    type_name(arg['type']), arg['defaultValue']
    return json.loads(json.dumps(result))


def test_schema(app, cli, tmp_path):
    target = tmp_path / 'schema.json'
    assert cli('export-relay-schema', str(target)).exit_code == 0
    with open(str(target)) as fp:
        actual = members(json.load(fp))
    with open(os.path.join(ROOT, 'clinviro-frontend', 'schema.json')) as fp:
        expected = members(json.load(fp))
    assert actual == expected
