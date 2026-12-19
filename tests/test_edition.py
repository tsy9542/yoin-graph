"""Exercise the same Python-only merge as the scheduled publisher, without network."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class EditionTest(unittest.TestCase):
    def setUp(self):
        sandbox = tempfile.TemporaryDirectory()
        self.addCleanup(sandbox.cleanup)
        self.root = Path(sandbox.name)
        for folder in ['tools', 'data', 'docs']:
            (self.root/folder).mkdir()
        for f in ['tools/yoin_db.py', 'data/hosts.json', 'data/events.json', 'data/titles.tsv']:
            shutil.copyfile(ROOT/f, self.root/f)
        self.events = self.root/'data/events.json'
        self.web = self.root/'docs/edition.js'
        self.first = json.loads(self.events.read_text('utf-8'))[0]
        self.row = dict(self.first, key='valid-test', type='exhibit', date='2028-02-29',
                        end='2028-03-01', url='https://haikyu.jp/test/')
        self.execute()

    def execute(self, batch=None, fail=False, check=False):
        cmd = [sys.executable, 'tools/yoin_db.py', '--edition-only']
        if batch is not None:
            (self.root/'input.json').write_text(json.dumps(batch), 'utf-8')
            cmd += ['--apply', 'input.json']
        if check:
            cmd.append('--check')
        result = subprocess.run(cmd, cwd=self.root, capture_output=True)
        self.assertEqual(bool(result.returncode), fail, result.stderr)

    def contents(self):
        return (self.events.read_bytes(), self.web.read_bytes())

    def test_merge_is_idempotent_and_can_move_or_cancel_dates(self):
        before = self.contents()
        self.execute([self.row])
        after = self.contents()
        self.assertNotEqual(before, after)
        self.execute([self.row])
        self.assertEqual(after, self.contents())
        self.execute([dict(self.row, end='2028-05-31')])
        self.assertIn('2028-05-31', self.web.read_text())
        self.execute([dict(self.row, type='cancelled')])
        self.assertEqual(self.web.read_text().count('valid-test'), 1)
        self.execute(check=True)
        self.web.write_text('bad export')
        self.execute(check=True, fail=True)

    def test_failed_batch_never_replaces_published_files(self):
        old = self.contents()
        for patch in [{'date':'2027-02-29'}, {'date':'2028-02'}, {'end':'2027-01-01'},
                      {'ids':['unlisted-000']}, {'ids':['hero','hero']}, {'ja':''},
                      {'verified':'yesterday'}, {'zh':'<script>'}, {'en':'Title\r\nATTACH:x'},
                      {'key':self.row['key']}, {'key':self.first['key'],'verified':'2000-01-01'},
                      {'url':self.first['url']}, {'url':'http://haikyu.jp/'},
                      {'url':'https://haikyu.jp@other.com/'}, {'url':'https://haikyu.jp:443/'},
                      {'url':'https://haikyu.jp.example.com/'}, {'url':'https://haikyu.jp/%0afoo'}]:
            with self.subTest(patch=patch):
                row = dict(self.row, key='bad-test', url='https://haikyu.jp/bad/')
                self.execute([self.row, {**row, **patch}], fail=True)
                self.assertEqual(old, self.contents())
