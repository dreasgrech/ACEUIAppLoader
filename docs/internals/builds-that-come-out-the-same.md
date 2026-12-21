# Builds that come out the same

Why the repository pins line endings, so that a published checksum can be verified by someone rebuilding from source.

## The rule

`.gitattributes` pins the working tree to LF (`* text=auto eol=lf`).

Some of the packaged bytes are copied from the checkout as they are. They would otherwise follow each developer's `core.autocrlf`.

## Which files varied

The obvious answer is wrong.

| Files | How they get into the package | Did they vary? |
| --- | --- | --- |
| `cohtml.js`, `hud.html`, the bootstrap | written by the build from text-mode reads | no |
| the bundled apps under `apps/` | copied byte for byte | yes |

Converting the repository on 2026-09-17 shrank four packaged files:

| File | Bytes smaller |
| --- | --- |
| `sampler.js` | 845 |
| `profiler.css` | 650 |
| `capabilities.css` | 249 |
| `protofields.js` | 3 |

The last was a file with only three CRLF lines in it, which is the kind of thing nobody notices.

## It did not cost a commit

With `core.autocrlf=true`, git already stored LF in the index and converted on checkout. Only the working tree was ever CRLF, which is what leaked into the copied files.

`git ls-files --eol` reports `i/lf w/lf` afterwards, and the diff is empty for every file that was only converted.

`.gitattributes` is what stops the working tree going back to CRLF, here and on anyone else's clone.

## What it does not change

Nothing about the lookup. The paths, and so the padding and the record counts, are identical either way.

`ReproducibleBytesTests` pins it.

## See also

- [How it works](how-it-works.md)
