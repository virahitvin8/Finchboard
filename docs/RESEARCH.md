# Architecture and dependency research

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
