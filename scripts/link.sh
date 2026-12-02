#!/bin/sh
set -e
DEST="$HOME/Library/Application Support/Local/addons/local-addon-mcp"
SRC="$(cd "$(dirname "$0")/.." && pwd)"
if [ -e "$DEST" ] || [ -L "$DEST" ]; then echo "Already exists: $DEST"; exit 0; fi
ln -s "$SRC" "$DEST"
echo "Linked $SRC -> $DEST. Restart Local, then enable the add-on in Add-ons > Installed."
