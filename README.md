# Finchboard

**Open the public workspace** [Finchboard Studio](https://virahitvin8.github.io/Finchboard/)

Finchboard turns uploaded spreadsheets and extracted document tables into an adaptive workspace. It detects column roles, builds filtered charts and summaries, and lets you edit workspace rows. Marketing, farming and research examples are included alongside the Shark Tank archive. Uploads and edits stay in the current browser. Export CSV to keep a separate copy.

Optional Local AI uses an open model downloaded on first use. No paid inference API or account is required. See [Universal workspace](docs/UNIVERSAL-WORKSPACE.md) for component choices, limits, privacy and hosting behavior.

## Finchboard Studio

The illustrated Studio is available in two modes. The online build runs entirely in the browser, with files indexed in that browser's IndexedDB. Each visitor has an independent workspace. No uploaded documents are sent to a server.

~~~sh
npm ci
npm run build:web
~~~

The static output is in `dist/`. The GitHub Pages workflow builds, tests and publishes it from `main`. Enable GitHub Actions as the Pages source in repository settings. Folder watching in the browser requires File System Access API support and remains active while the tab is open. Use the local server below for continuous folder monitoring while the server runs.

The default board opens the bundled Shark Tank India Seasons 1–5 archive snapshot, with 789 reported pitches. Season, category and investor selections update the board. Record details link to the archive and include a local, dated follow-up tracker. The independent archive is unaudited and may contain errors. Current valuations and profits are not inferred from pitch figures. The separate illustrative demo is fictional.

The market garden and archive badges are original illustrations. Motion respects reduced-motion preferences. The symbolic shark badges do not represent photographic likenesses.

A local document dashboard for turning spreadsheets and office documents into interactive views. The server runs on Windows, macOS and Linux with Node.js 22 or newer.

## Run

~~~sh
npm ci
npm start
~~~

Open http://127.0.0.1:4173. Add files with the upload button or drop them into the workspace. Select a document to see its widgets. For tables, Finchboard creates an initial metric and chart. Use the filter controls to slice a table by season, category or any other column. Add further charts, metrics or tables with **Add widget**.

## Watch a folder

Set `FINCHBOARD_FOLDER` to an existing folder before starting. Direct child files are indexed on startup and reindexed when changed. The browser receives update events while the server runs.

PowerShell

~~~powershell
$env:FINCHBOARD_FOLDER = "C:\\path\\to\\research"
npm start
~~~

macOS or Linux

~~~sh
FINCHBOARD_FOLDER=/path/to/research npm start
~~~

For the private Shark Tank study in the parent workspace, point this setting at its `data` folder. Select `sharktank_s1_s5.csv` to open the deal floor. Season and category selectors update the cards, category chart, listed investors and company comparison. Company details expose the imported fields. No private study data is bundled here.

The study view recognizes columns named `season`, `name`, `industry` and `dealStatus`. It excludes non-deal amounts from deal totals and comparisons. The archive contains inconsistent values and should be checked against its sources. Current profitability and valuation cannot be inferred from an on-show offer. Investor cards show listed deal participation using an original decorative illustration.

The synthetic `examples/sample-sales.csv` provides a small general-purpose test file.

## Supported inputs

| Format | Output |
| --- | --- |
| XLSX | Each worksheet becomes a table. First nonempty row supplies headers. Saved formula results are used. |
| CSV | Table with quoted-field support. |
| DOCX | Extracted text preview. |
| PDF | Extracted text preview for text-based PDFs. |
| PPTX | Text from slides in file-number order. |

The browser limits individual tables to 5 million cells, 256 columns and 1,048,576 rows. Available device memory and storage also apply. Document text previews are capped and PDFs may require OCR. DOCX and PPTX tables are extracted and PDF table detection is approximate. Layout reconstruction and automatic interpretation of prose as quantitative data are not supported. Convert legacy DOC, XLS and PPT files to modern formats first. Uploads are snapshots. Folder watching provides live reindexing while the browser tab is open.

## Data and privacy

The local server binds to the loopback interface. Extracted records are stored in the ignored `workspace/` directory. Widget layouts are saved in browser local storage. Do not expose this development server to the internet. It has no user authentication or multi-user isolation. Files are processed locally. Only import files you trust.

## Development

~~~sh
npm test
~~~

Set `PORT` to override port 4173. The architecture and dependency research are documented in [the research report](docs/RESEARCH.md).

## License

MIT. See [LICENSE](LICENSE). Dependencies retain their own licenses.
