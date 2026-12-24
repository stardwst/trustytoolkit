# Reading PDFs

PDF to JPG, PDF to PNG, Sign PDF and the page picker in `pdf/` (Split and Rotate PDF, Delete and Reorder PDF Pages) draw pages with
pdf.js. For some PDFs, pdf.js needs more than its own code: a font for text that brings none, a character
map for Chinese, Japanese or Korean, or a decoder for JPEG 2000 or JBIG2.

**Every PDF loads the same.** What a PDF needs says something about it, such as its language, and a
request with a file's name would tell the server. So all of it is one file, `pdf-data.bin`, which each
tool loads with the first file, whatever that is. Only `pdf/src/reader/download.worker.ts` loads it.
`app/e2e/pdf-data.e2e.ts` compares the requests for PDFs that each need another part.

Keep to this when you change it or add a tool:

- Call `start` once pdf.js itself has arrived, so that the first page doesn't have to wait, and again
  with each new file. Never call it because a page needs something.
- If the download fails, or nothing of it comes for 15 seconds, it is tried again after 2, 5, 15, 30, 60,
  120 and 300 seconds, each a little longer by chance. Then it stops, and at once if the server doesn't
  have the file (404 or 410). A hidden tab waits until somebody sees it, and a connection that is back
  brings a try at once. None of this depends on the PDF, or on whether there still is one.
- Once it has stopped, everybody gets a message and a button, `LoadAgain`, whether or not their PDF needs
  anything. That somebody presses it is something the server sees, like any other thing a person does.
  A message about a page that misses something never has a button.
- The library belongs to the page. The download has a worker of its own, which nothing ends or holds up:
  not a page that can't be drawn, not another PDF, not one that keeps the page busy. A tool's worker
  borrows from the library (`pdf/src/reader/lending.ts`).
- `read` waits for a file and never asks the server for it. After a moment, the page says that fonts are
  loading, but only if the PDF waits for one.
- If something didn't come, pdf.js draws the page without it, wrongly and without a word, and keeps the
  result. So draw with `use` of `openPdf` (`pdf/src/reader/open.ts`). It notices, opens the file anew for
  that page alone, and rejects with `Missing` if that doesn't help. Wait for `whole` then, and draw again.
- Have one document at a time in a worker of pdf.js. As long as one is open, pdf.js remembers a decoder
  that didn't come, and draws the next document without it.
- Don't let the number of requests depend on what became of a PDF. PDF to JPG and PDF to PNG take a new worker
  after ten conversions, and count those that failed too.
- The color engine is part of the worker in `pdf/src/images/` instead, as pdf.js can't wait for it. It
  makes the images of PDF to JPG and PDF to PNG. The other tools don't use color profiles.
- Open every file that somebody adds with pdf.js, also one that the tool then turns away as damaged or
  protected. Start once the tool's own worker has loaded, before it says anything about the file.

What the server can still see: that somebody added a file to a tool. The upload field turns away a file
that doesn't call itself a PDF, such as `a.txt`, before anything is asked for. And if somebody closes the
tab as soon as they have their result, the download breaks off at a point that depends on how long their PDF
took. A page can't change that.

pdf.js has ways of its own to ask the server, which go past the library. If a decoder doesn't start, it
imports a script that does the same. In PDF to JPG, `folder` in `src/assets.ts` makes the browser refuse
that. The other tools give pdf.js no address. Look for `fetch`, `import(`, `XMLHttpRequest` and `new Worker`
in its two scripts when you take a new version.

## The File

`pnpm fonts` makes it, from pdf.js's package and our Liberation Sans, with `devscripts/pdf-data/`. It
takes out long repeats and zips the rest, so its size doesn't depend on the server. A worker unpacks it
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
