import json
import os
import re
import shutil
import tempfile

import pytest

from . import fake_sierra

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
EXPECTED = os.path.join(HERE, 'expected')
UPDATE = bool(os.environ.get('UPDATE_EXPECTED'))

TEST_DATABASE = os.environ.get(
    'TEST_DATABASE_SERVER', 'postgresql+psycopg2://postgres@127.0.0.1:5436')
TEST_ES = os.environ.get('TEST_ELASTICSEARCH_HOST', '127.0.0.1:9201')

SIERRA = fake_sierra.start()
WORKDIR = tempfile.mkdtemp(prefix='clinviro-tests-')

# has to be set before clinviro is imported
os.environ.update({
    'DATABASE_URI': TEST_DATABASE + '/clinviro_test',
    'ELASTICSEARCH_HOST': TEST_ES,
    'DEPOT_STORAGE_PATH': os.path.join(WORKDIR, 'depot'),
    'SIERRA_GRAPHQL': SIERRA.url,
    'SECRET_KEY': 'only-for-tests',
    'FLASK_APP': os.path.join(ROOT, 'clinviro', '__init__.py'),
})


def pytest_sessionfinish(session):
    shutil.rmtree(WORKDIR, ignore_errors=True)


def recreate_database():
    import sqlalchemy as sa
    engine = sa.create_engine(
        TEST_DATABASE + '/postgres', isolation_level='AUTOCOMMIT')
    with engine.connect() as conn:
        conn.execute(sa.text('DROP DATABASE IF EXISTS clinviro_test'))
        conn.execute(sa.text('CREATE DATABASE clinviro_test'))
    engine.dispose()


@pytest.fixture(scope='session')
def app():
    recreate_database()
    from clinviro import app
    for name in ('ALL', 'MAIN', 'INCR'):
        app.config['BLAST_DB_' + name] = \
            os.path.join(WORKDIR, 'blastdb', name.lower())
    with app.app_context():
        result = app.test_cli_runner().invoke(args=['db', 'upgrade'])
    assert result.exit_code == 0, result.output
    yield app


def empty_tables(app):
    """Remove all records and let the ids start from 1 again"""
    db = app.db
    names = ', '.join(t.name for t in db.metadata.sorted_tables)
    with db.engine.begin() as conn:
        conn.execute(db.text(
            'TRUNCATE {} RESTART IDENTITY CASCADE'.format(names)))


@pytest.fixture
def cli(app):
    def run(*args):
        result = app.test_cli_runner().invoke(args=list(args))
        if result.exception and \
                not isinstance(result.exception, SystemExit):
            raise result.exception
        return result
    return run


@pytest.fixture(scope='session')
def sierra():
    return SIERRA


@pytest.fixture(scope='session')
def sequences():
    with open(os.path.join(HERE, 'data', 'sequences.json')) as fp:
        return json.load(fp)


@pytest.fixture(scope='session')
def browser(app):
    """One browser session shared by the whole workflow"""
    return app.test_client()


UUID = re.compile(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-'
                  r'[0-9a-f]{12}')


def normalize(data):
    """Unwrap JSON strings, and hide the random ids of stored files"""
    if isinstance(data, dict):
        return {key: normalize(val) for key, val in data.items()}
    if isinstance(data, (list, tuple)):
        return [normalize(one) for one in data]
    if isinstance(data, str):
        if data[:1] == '{' and data[-1:] == '}':
            try:
                return {'(json)': normalize(json.loads(data))}
            except ValueError:
                pass
        return UUID.sub('<uuid>', data)
    return data


@pytest.fixture
def expect(request):
    """Compare a value with the one recorded from the old backend"""
    def check(name, value):
        module = request.module.__name__.rsplit('.', 1)[-1]
        path = os.path.join(EXPECTED, module, name + '.json')
        value = json.loads(json.dumps(normalize(value)))
        if UPDATE:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, 'w') as fp:
                json.dump(value, fp, indent=1, sort_keys=True)
                fp.write('\n')
            return
        with open(path) as fp:
            assert value == json.load(fp)
    return check
