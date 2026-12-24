# Reading PDFs

PDF to JPG, PDF to PNG, Sign PDF and the page picker in `pdf/` (Split and Rotate PDF, Delete and Reorder PDF Pages) draw pages with
pdf.js. For some PDFs, pdf.js needs more than its own code: a font for text that brings none, a character
map for Chinese, Japanese or Korean, or a decoder for JPEG 2000 or JBIG2.

**Every PDF loads the same.** What a PDF needs says something about it, such as its language, and a
request with a file's name would tell the server. So all of it is one file, `pdf-data.bin`, which each
tool loads with the first file, whatever that is. `pdf/src/reader/assets.ts` is the only place that
loads it. `app/e2e/pdf-data.e2e.ts` compares the requests for PDFs that each need another part.

Keep to this when you change it or add a tool:

- Call `start` once pdf.js itself has arrived, so that the first page doesn't have to wait, and again
  with each new file, in case the last download failed. Never call it because a page needs something.
- `read` waits for a file and never asks the server for it.
- If a file didn't come, pdf.js draws the page without it, wrongly and without a word. Compare `losses`
  before and after, and say that the page couldn't be shown.
- The color engine is part of the worker in `pdf/src/images/` instead, as pdf.js can't wait for it. It
  makes the images of PDF to JPG and PDF to PNG. The other tools don't use color profiles.
- Open every file that somebody adds with pdf.js, also one that the tool then turns away as damaged or
  protected. Start once the tool's own worker has loaded, before it says anything about the file.

What the server can still see: that somebody added a file to a tool, and, after a failed download, that
somebody pressed **Try again**, which only appears for a PDF that needed something. The upload field turns
away a file that doesn't call itself a PDF, such as `a.txt`, before anything is asked for.

## The File

`pnpm fonts` makes it, from pdf.js's package and our Liberation Sans, with `devscripts/pdf-data/`. It
takes out long repeats and zips the rest, so its size doesn't depend on the server. The page unpacks it
while it arrives (`pdf/src/reader/unpack.ts`) and can use each part as soon as it is there:

| Part                                    | Size           | For                                 |
| --------------------------------------- | -------------- | ----------------------------------- |
| Liberation Sans, regular and bold       | 217 and 172 KB | Arial and Helvetica                 |
| Foxit's fonts                           | 176 KB         | Times, Courier, Symbol and Dingbats |
| Decoders                                | 111 KB         | JPEG 2000 and JBIG2 pictures        |
| Liberation Sans, italic and bold italic | 176 and 160 KB | Arial and Helvetica                 |
| Character maps                          | 523 KB         | Chinese, Japanese and Korean        |

`orders` in `make.mts` has the order. What PDFs need most comes first, and the largest part last.
`pdf-data.sources.json`, next to the file, tells the page about licenses what is in it.

A new version of pdf.js can need other files. The specs in `devscripts/pdf-data/` fail if one that it
names isn't there.

## Check a Deployed Site

The server must send the file as it was built. Ask for it as a browser does:

```sh
site=https://trustytoolkit.com
file=$(basename app/dist/_astro/pdf-data*.bin | head -1)
curl -sS -H 'Accept-Encoding: gzip, br, zstd' -D - -o /tmp/pdf-data.bin "$site/_astro/$file"
cmp /tmp/pdf-data.bin "app/dist/_astro/$file" && echo same
```

- `same` means that all is well: about 1.5 MB, sent as it is. `app/dist` has to be the build that was
  deployed, or the name differs.
- With a `Content-Encoding` header, the server has compressed the file once more. The browser undoes
  that, so it still works, but it saves nothing.
- With `Content-Encoding: gzip` and `same`, the server has mistaken the file's own compression for its
  own. The browser then unpacks it once too often, and PDFs that need a part can't be shown. The server
  has to send `Content-Type: application/octet-stream` and no `Content-Encoding`.
