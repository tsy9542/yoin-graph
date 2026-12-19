"""Offline SQLite build, validated news merge and deterministic Pages export. Python 3.10+."""
import argparse
import datetime as dt
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import tempfile
from urllib.parse import urlsplit, unquote

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
WEB = ROOT / ('dist' if (ROOT / 'dist').is_dir() and not (ROOT / 'docs' / 'index.html').exists() else 'docs')
LEDGER = DATA / 'events.json'
SCHEMA = """
PRAGMA foreign_keys = ON;
PRAGMA user_version = 1;
CREATE TABLE attribution(scope TEXT PRIMARY KEY, notice TEXT NOT NULL, link TEXT NOT NULL);
INSERT INTO attribution VALUES
 ('Bangumi-derived title fields','bangumi-data contributors, CC BY 4.0. Selected, grouped, converted and annotated.',
  'https://github.com/bangumi-data/bangumi-data/tree/111b53de5a5848552bb87ee8cd3f5229317e5fd4'),
 ('CC BY 4.0','Creative Commons Attribution 4.0 International','https://creativecommons.org/licenses/by/4.0/'),
 ('Other material','Yoin. Separate rights apply to editorial copy and linked works.',
  'https://github.com/tsy9542/yoin-graph/blob/main/LICENSE.md');
CREATE TABLE community(id INTEGER PRIMARY KEY, labels TEXT NOT NULL);
CREATE TABLE series(id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, original TEXT NOT NULL,
 year INTEGER, format TEXT, note TEXT, ja TEXT, en TEXT, community INTEGER REFERENCES community,
 central REAL, embedding TEXT);
CREATE INDEX titles ON series(title);
CREATE INDEX groups_idx ON series(community);
CREATE TABLE facet(series_id TEXT REFERENCES series, kind TEXT NOT NULL, value TEXT NOT NULL,
 PRIMARY KEY(series_id,kind,value)) WITHOUT ROWID;
CREATE INDEX by_tag ON facet(kind,value);
CREATE TABLE source(series_id TEXT REFERENCES series, provider TEXT NOT NULL, url TEXT NOT NULL,
 PRIMARY KEY(series_id,provider,url)) WITHOUT ROWID;
CREATE TABLE edge(a TEXT REFERENCES series,b TEXT REFERENCES series,
 weight REAL NOT NULL CHECK(weight > 0 AND weight <= 1),CHECK(a < b),PRIMARY KEY(a,b)) WITHOUT ROWID;
CREATE INDEX reverse_edge ON edge(b);
CREATE TABLE event(key TEXT PRIMARY KEY NOT NULL, type TEXT NOT NULL, region TEXT NOT NULL,
 date TEXT NOT NULL, end TEXT NOT NULL, zh TEXT NOT NULL, ja TEXT NOT NULL, en TEXT NOT NULL,
 source TEXT NOT NULL, url TEXT UNIQUE NOT NULL, verified TEXT NOT NULL,
 CHECK(region IN ('JP','TW','KR','WW')),CHECK(end='' OR end>=date));
CREATE INDEX local_dates ON event(region,date,end);
CREATE TABLE event_series(event_key TEXT REFERENCES event ON DELETE CASCADE,
 series_id TEXT REFERENCES series, position INTEGER NOT NULL,
 PRIMARY KEY(event_key,series_id), UNIQUE(event_key,position)) WITHOUT ROWID;
CREATE INDEX by_series ON event_series(series_id);
CREATE VIEW calendar AS SELECT series_id,title,event.* FROM event_series
 JOIN event ON event.key=event_key JOIN series ON series.id=series_id;
"""
FIELDS = 'key type region date end zh ja en source url verified'.split()
KINDS = {'popup','live','exhibit','cinema','release','notice','cancelled'}


def read(path):
    return json.loads(path.read_text('utf-8'))


def check(condition, reason):
    if not condition:
        raise ValueError(reason)


def date_ok(text, partial=False):
    check(re.fullmatch(r'[0-9]{4}(?:-[0-9]{2}){0,2}', text), 'date format')
    check(partial or len(text) == 10, 'day required')
    return dt.date.fromisoformat(text + {4:'-01-01', 7:'-01', 10:''}[len(text)])


def validate(row, hosts):
    check(isinstance(row, dict) and set(row) == set(FIELDS) | {'ids'}, 'fields')
    for k in FIELDS:
        val = row[k]
        check(isinstance(val, str) and val == val.strip() and (val or k == 'end')
              and len(val) <= (1024 if k == 'url' else 220)
              and not re.search(r'[\x00-\x1f\x7f<>\u2028-\u202e\u2066-\u2069]', val), k)
    check(re.fullmatch('[a-z0-9][a-z0-9-]{0,79}', row['key']), 'key')
    check(row['type'] in KINDS, 'type')
    check(isinstance(row['ids'], list) and 1 <= len(row['ids']) <= 60 and
          all(isinstance(i, str) for i in row['ids']), 'ids')
    url = urlsplit(row['url'])
    check(url.scheme == 'https' and url.netloc in hosts and url.netloc == url.hostname
          and not url.fragment and url.path.startswith('/') and row['url'].isascii() and not re.search(r'[\s\\"]', row['url'])
          and not re.search(r'[\x00-\x1f\\]', unquote(row['url'])), 'unapproved source')
    date_ok(row['verified'])
    start = date_ok(row['date'], partial=not row['end'])
    if row['end']:
        check(date_ok(row['end']) >= start, 'ending before start')
    if row['type'] in {'exhibit','popup','live'}:
        check(row['end'], 'missing last day')


def merge(db, rows, hosts, patch=False):
    check(isinstance(rows, list), 'expected an array')
    seen = set()
    for row in rows:
        validate(row, hosts)
        key = row['key']
        check(key not in seen, 'duplicate key in batch')
        seen.add(key)
        prior = db.execute('SELECT region,verified FROM event WHERE key=?', (key,)).fetchone()
        if prior:
            check(patch and row['region'] == prior[0] and row['verified'] >= prior[1],
                  'stale or conflicting update')
            before = {r[0] for r in db.execute(
                'SELECT series_id FROM event_series WHERE event_key=?', (key,))}
            check(before.intersection(row['ids']), 'cannot repurpose an existing event')
            db.execute('DELETE FROM event WHERE key=?', (key,))
        db.execute('INSERT INTO event VALUES (?,?,?,?,?,?,?,?,?,?,?)', [row[k] for k in FIELDS])
        db.executemany('INSERT INTO event_series VALUES (?,?,?)',
                       ((key, sid, i) for i, sid in enumerate(row['ids'])))


def populate(db, edition_only):
    if edition_only:
        rows = [x.split('\t') for x in (DATA/'titles.tsv').read_text('utf-8').splitlines()]
        db.executemany('INSERT INTO series(id,title,original) VALUES (?,?,?)', rows)
        return
    snap = json.loads(subprocess.check_output(['node', 'tools/snapshot.mjs'], cwd=ROOT))
    db.executemany('INSERT INTO community VALUES (?,?)',
                   ((i, ' '.join(g['labels'])) for i, g in enumerate(snap['communities'])))
    for w in snap['works']:
        sid = w['id']
        db.execute('INSERT INTO series VALUES (?,?,?,?,?,?,?,?,?,?,?)',
                   (sid, w['title'], w['original'], w.get('year'), w.get('format'), w['note'],
                    *(w['translated'] or [None, None]), w['community'], w['central'],
                    json.dumps(w['embedding'])))
        db.executemany('INSERT INTO facet VALUES (?,?,?)', sorted({
            (sid, k, v) for k in ['genre','story','mood','aliases','media'] for v in w[k]}))
        db.executemany('INSERT INTO source VALUES (?,?,?)',
                       ((sid, p, url) for p, url in w['sources']))
    db.executemany('INSERT INTO edge VALUES (?,?,?)', snap['edges'])


def export(db):
    rows = []
    for row in db.execute('SELECT * FROM event ORDER BY date,key'):
        item = dict(zip(FIELDS, row))
        item['ids'] = [r[0] for r in db.execute(
            'SELECT series_id FROM event_series WHERE event_key=? ORDER BY position', (row[0],))]
        rows.append(item)
    check(rows, 'empty edition')
    compact = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
    return {LEDGER: json.dumps(rows, ensure_ascii=False, indent=2) + '\n',
            WEB/'edition.js': '// Generated by tools/yoin_db.py. Edit the ledger.\n'
                             'export const records=' + compact + '\n'}


def build(args):
    hosts = set(read(DATA/'hosts.json'))
    check(all(re.fullmatch('[a-z0-9.-]+', host) for host in hosts), 'invalid allowlist')
    cache = ROOT/'.cache'
    cache.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=cache) as temp:
        path = Path(temp)/'yoin.sqlite'
        db = sqlite3.connect(path)
        try:
            db.executescript(SCHEMA)
            # All accepted changes are reconstructed from versioned, reviewable data.
            with db:
                populate(db, args.edition_only)
                merge(db, read(LEDGER), hosts)
                if args.apply:
                    merge(db, read(args.apply), hosts, True)
                check(not db.execute('PRAGMA foreign_key_check').fetchone(), 'broken reference')
                check(db.execute('PRAGMA integrity_check').fetchone() == ('ok',), 'integrity failed')
                outputs = export(db)
                if not args.edition_only:
                    titles = db.execute('SELECT id,title,original FROM series ORDER BY rowid')
                    outputs[DATA/'titles.tsv'] = ''.join('\t'.join(r)+'\n' for r in titles)
                counts = {k: db.execute('SELECT count(*) FROM '+k).fetchone()[0] for k in
                          ['series','community','edge','facet','source','event','event_series']}
        finally:
            db.close()
        for dest, text in outputs.items():
            if args.check:
                check(dest.read_bytes() == text.encode(), 'out of date: '+dest.name)
            else:
                (Path(temp)/dest.name).write_bytes(text.encode())
        if not args.check:
            for dest in outputs:
                (Path(temp)/dest.name).replace(dest)
            if not args.edition_only:
                path.replace(cache/'yoin.sqlite')
        print(json.dumps(counts))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    change = parser.add_mutually_exclusive_group()
    change.add_argument('--check', action='store_true', help='Compare only, without replacing files')
    change.add_argument('--apply', type=Path, help='Batch of new or corrected announcements')
    parser.add_argument('--edition-only', action='store_true', help='Use versioned title index, Python only')
    build(parser.parse_args())
