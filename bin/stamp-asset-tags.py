#!/usr/bin/env python3
"""Write the ?v= version tags into an assembled site.

Usage: bin/stamp-asset-tags.py <site folder>

Each tag becomes the first 10 characters of the file's SHA-256, so a tag changes
only when its file does. Run it on the assembled copy, never on portal/ or ui/
(source pages keep ?v=auto), and run it last: a file edited after stamping would
keep the tag of its old contents.
"""
import hashlib
import re
import sys
from pathlib import Path

PAGES = ('index.html', 'sim/index.html')
TAG = re.compile(r'((?:src|href)="([^"?#:]+\.(?:js|css))\?v=)[^"]*"')


def main(site):
    stamped = {}
    for name in PAGES:
        page = Path(site, name)
        if not page.is_file():
            sys.exit(f'stamp-asset-tags: missing page: {page}')

        def stamp(match):
            prefix, ref = match.groups()
            if ref == 'release.js':  # the deploy stamps it with the build number
                return match.group(0)
            asset = page.parent / ref
            if not asset.is_file():
                sys.exit(f'stamp-asset-tags: {page} tags a file that does not exist: {ref}')
            return f'{prefix}{hashlib.sha256(asset.read_bytes()).hexdigest()[:10]}"'

        text = TAG.sub(stamp, page.read_bytes().decode('utf-8'))
        left = re.search(r'[^\s"\'=]+\.(?:js|css)\?v=auto', text)
        if left:
            sys.exit(f'stamp-asset-tags: {page} still has ?v=auto: {left.group(0)}')
        stamped[page] = text

    # Written only after every page passed, so a failure leaves nothing half done.
    for page, text in stamped.items():
        page.write_bytes(text.encode('utf-8'))
        print(f'stamped {page}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit('usage: stamp-asset-tags.py <site folder>')
    main(sys.argv[1])
