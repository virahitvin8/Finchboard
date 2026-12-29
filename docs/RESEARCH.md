# Architecture and dependency research

## Studio visual and hosting research

The companion studio uses [React Kawaii](https://github.com/elizabetdev/react-kawaii) under MIT. Its SVG components are rendered at build time in five characters and three moods. [Sharp](https://github.com/lovell/sharp) creates transparent PNG and flattened JPG exports. The market garden and shark badges are original SVG illustrations. Animation is provided by CSS and respects reduced-motion settings. The badges are symbolic illustrations and do not depict individual investors.

The default board includes a factual subset of the existing [independent Shark Tank India archive](https://sharktankindia.com/). It contains 789 pitch records across five seasons. The archive is not an official or audited source. Pitch-time figures, on-show outcomes and listed investors are not proof of completed investments or current performance. The snapshot omits descriptive prose and preserves per-record source links. Investor aliases are expanded and obvious amount prefixes removed during export. Follow-up entries are entered by the researcher and stored on the current device.

To regenerate the snapshot from the original workspace, run `node scripts/build-archive.mjs path/to/sharktank_s1_s5.json`. The committed snapshot is sufficient to build the site without the original workspace.

| Project | Decision |
| --- | --- |
| [Motion](https://github.com/motiondivision/motion) | Evaluated for animation. CSS keyframes keep the small decorative motions lightweight and support reduced motion. |
| [Mozilla PDF.js](https://github.com/mozilla/pdf.js) | Used for browser-side PDF text extraction with a local worker. |
| [browser-fs-access](https://github.com/GoogleChromeLabs/browser-fs-access) | Evaluated for file access. Native directory handles are used for optional live folder monitoring. Browser support varies. |
| [idb](https://github.com/jakearchibald/idb) | Evaluated for persistence. Native IndexedDB transactions are sufficient for the current document store. |
| [Astro](https://github.com/withastro/astro) | Evaluated for static delivery. The existing vanilla interface is bundled with esbuild and deployed to Pages. |
| [Deploy Pages](https://github.com/actions/deploy-pages) | Publishes the tested static build via GitHub Actions. |

Online documents remain in the visitor's browser. Folder access requires permission and stops when the tab closes. The local server provides an independent watcher for longer-running use. Hosting uptime depends on the hosting provider.

## Findings

| Area | Selected project | Role and trade-off |
| --- | --- | --- |
| Spreadsheets | [ExcelJS](https://github.com/exceljs/exceljs) | Reads XLSX worksheets and saved cell values. Formula recalculation is outside the importer. |
| Word | [Mammoth](https://github.com/mwilliamson/mammoth.js) | Extracts DOCX text. Layout and images are not preserved in the text view. |
| PDF | [pdf-parse](https://github.com/mehmet-kozan/pdf-parse) | Extracts text from PDFs. Scans require a separate OCR step. |
| Slides | [JSZip](https://github.com/Stuk/jszip) and [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser) | Reads text from PPTX slide XML. Visual rendering and presentation order metadata are not implemented. |
| Visualization | [Chart.js](https://github.com/chartjs/Chart.js) | Renders responsive charts. Data grouping is performed by Finchboard. |

## Design decisions

The application uses a local Node server for parsing and storage. This lets a user explicitly configure a folder for monitoring, which a normal browser page cannot continuously access on its own. Server-sent events inform the browser when indexed content changes. Uploaded documents are snapshots and watched documents are refreshed when their source changes.

The dashboard uses numeric-column detection to suggest initial widgets. A user can choose measures, grouping columns and chart types. Filtering operates on the selected table. A metric displays a sum, so the meaning of that sum depends on the source data. Ratios and valuations should not automatically be interpreted as profit.

## Verification and remaining limits

The automated tests cover CSV quoting, XLSX sheets and cached formulas, slide text extraction and invalid formats. Document extraction is deliberately limited to text for non-tabular formats. A hosted collaborative deployment would require authentication, access controls, secure file isolation, resource limits and an appropriate persistence layer.

## Shark Tank study

The parent workspace contains a separate research dataset. Its claims and verification dates should be checked against linked sources before publication. Finchboard does not independently verify business facts, infer profitability from valuation, or automatically retrieve current funding information.
