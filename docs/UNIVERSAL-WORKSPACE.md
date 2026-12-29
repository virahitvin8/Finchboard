# Universal workspace

Finchboard opens a general data workspace by default. Choose a dataset, import files or drop them onto the page. The Shark Tank archive remains available in the dataset selector.

## Analysis and editing

The importer detects numeric, time, category, identifier and text columns. Column settings let researchers correct roles and choose sum, mean, minimum, maximum or count. Measures, groups, periods and filters drive the cards, charts, notes and record table together. Rates default to unweighted means. Explicit paired ratios use sums of matching numerator and denominator rows. Review cohort definitions before interpreting a retention ratio.

Uploaded tables can be edited, added to or deleted from the workspace. Changes are saved in IndexedDB and reflected in the dashboard. Export CSV to keep a separate copy. Editing does not change the original file. Watched files and bundled examples require an editable copy.

CSV and XLSX imports run in a worker. CSV is read in chunks and supports comma, semicolon and tab separators. The browser workspace currently limits each table to 5 million cells, 256 columns and 1,048,576 rows. Oversized tables are rejected with an explanation. Available memory and browser storage impose additional limits. XLSX is loaded into memory. Browser storage may be cleared by the browser or user.

DOCX and PPTX tables are extracted where present. PDF table detection is conservative and approximate. Scans require OCR outside Finchboard. Document layouts, embedded media and formulas are not reconstructed. Spreadsheet formulas use saved results. Review detected tables against their sources.

## Local AI

Local AI uses Transformers.js and the Apache-2.0 [MiniLM model](https://huggingface.co/Xenova/all-MiniLM-L6-v2) for semantic column suggestions. The first use downloads model weights from Hugging Face. Column names are processed in a browser worker and are not sent to an inference API. The browser may cache model files. No paid API key is needed. Suggestions are reviewed before applying. The optional automatic mode adjusts numeric aggregation for sufficiently similar column names on new datasets. Similarity scores are not probabilities. Statistical detection works without the model.

## Component choices

| Job | Selected component | Reason |
| --- | --- | --- |
| Spreadsheet parsing | [SheetJS](https://git.sheetjs.com/SheetJS/sheetjs) | Browser and Node spreadsheet support. Use the official distribution. |
| Document text | [Mammoth](https://github.com/mwilliamson/mammoth.js), [PDF.js](https://github.com/mozilla/pdf.js), [JSZip](https://github.com/Stuk/jszip) | Extract DOCX text/tables, PDF text and PPTX XML. PDF table inference remains approximate. |
| Charts | [Chart.js](https://github.com/chartjs/Chart.js) | Lightweight interactive charts integrated with the existing interface. |
| Semantic analysis | [Transformers.js](https://github.com/huggingface/transformers.js) | Local embeddings without a paid inference service. Download only on opt-in. |
| Storage and processing | IndexedDB and Web Workers | Browser-native persistence and background parsing without a hosted database. |
| Larger analytical queries | [DuckDB-Wasm](https://github.com/duckdb/duckdb-wasm) | Evaluated for future SQL and larger-than-memory workflows. Not included in this build. |
| Dashboard frameworks | [Mosaic](https://github.com/uwdata/mosaic), [Dash](https://github.com/plotly/dash) | Evaluated. The existing static application avoids a Python server and additional framework runtime. |

## Hosting

GitHub Actions builds and publishes the static application to GitHub Pages. Visitors can open it without installing anything. Processing runs on each visitor's device. The site is available while the hosting provider serves it. Background jobs do not run when the tab is closed. Folder watching requires a supported browser and an open tab. Continuous unattended processing or shared workspaces require a separately hosted service.
