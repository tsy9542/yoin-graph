"""Build or check both Chinese faces. Requires Node, fonttools and brotli."""
import argparse
import subprocess
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

DOCS = Path(__file__).resolve().parents[1] / 'docs'
FONTS = DOCS / 'fonts'


def visible_chars():
    # Use the assembled catalogue. Search aliases and Japanese originals are
    # not labels in the Chinese UI and would add hundreds of unused glyphs.
    script = """
    import {catalog} from './catalog.js'
    console.log(JSON.stringify(catalog.map(({aliases, original, ...work}) => work)))
    """
    text = subprocess.check_output(['node', '--input-type=module', '-e', script],
                                   cwd=DOCS, encoding='utf8')
    data = {'catalog.js', 'extensiona.js', 'extensionb.js', 'notes.js'}
    for path in DOCS.iterdir():
        if path.suffix in {'.js', '.html', '.css'} and path.name not in data:
            text += path.read_text(encoding='utf8')
    # Latin text and UI symbols have separate fonts.
    return {ord(c) for c in text if ord(c) >= 0x3000 or c in '‧′※△★☆♀♥♪'}


def build(source, target, chars, weight):
    font = TTFont(source, recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs += [13, 14]
    options.hinting = False
    options.layout_features = []
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=chars)
    subsetter.subset(font)
    family = 'Yoin Rounded'
    postscript = 'YoinRounded-' + weight
    names = {1: family, 2: weight, 3: postscript + '-2.100',
             4: family + ' ' + weight, 6: postscript}
    for key, value in names.items():
        font['name'].setName(value, key, 3, 1, 0x409)
    cff = font['CFF '].cff
    cff.fontNames[0] = postscript
    top = cff.topDictIndex[0]
    top.FamilyName = family
    top.FullName = names[4]
    top.Weight = weight
    font.flavor = 'woff2'
    font.save(target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, help='GenSenRounded2 TW 2.100 OTF folder. Omit to check only.')
    args = parser.parse_args()
    chars = visible_chars()
    for key, weight in [('R', 'Regular'), ('B', 'Bold')]:
        target = FONTS / f'YoinRounded-{weight}.woff2'
        if args.source:
            build(args.source / f'GenSenRounded2TW-{key}.otf', target, chars, weight)
        font = TTFont(target)
        missing = chars - font.getBestCmap().keys()
        if missing:
            raise SystemExit(f"{target.name} missing: {''.join(map(chr, sorted(missing)))}")
        print(f'{target.name} covers all {len(chars)} required characters')


if __name__ == '__main__':
    main()
