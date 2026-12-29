<img src="public/brand-mark.svg" width="64" height="64" alt="Finchboard mark">

# Finchboard

[Open Finchboard](https://virahitvin8.github.io/Finchboard/)

Finchboard turns uploaded spreadsheets and extracted document tables into an interactive data workspace. A new workspace starts empty. Import a file to generate charts, summaries and editable records. The Shark Tank archive is optional and loads only when opened.

## Workspace features

| Feature | Behavior |
| --- | --- |
| Interactive views | Change measures, groups, periods and filters to refresh charts and summaries. |
| Edit in place | Edit, add or delete table rows and edit extracted document sections. Saved changes update the workspace. |
| Downloads | Download original uploads, updated CSV/XLSX tables, reconstructed DOCX/PPTX/PDF documents, or a PDF dashboard report. |
| Local storage | Original uploads and edits are stored in the browser's IndexedDB until explicitly removed, subject to browser storage policies. Persistent storage is requested where supported. |
| Web updates | The app checks for new releases while open and offers an update button. Updating the app does not delete workspace records. |
| Private processing | Uploaded files are processed on the device in the hosted app. No paid inference API is required. |

Browser storage is device- and browser-specific. Browsers can deny persistence or clear data when storage is scarce or site data is reset. Download backups of important files. Finchboard has no account sync or remote backup. Older imports may lack an original file. Reconstructed document exports preserve extracted text and tables, while original layouts, images and formatting are not preserved. The original download retains the uploaded file unchanged.

## Using the workspace

Choose **Add files** or drop a file onto the workspace. CSV and XLSX tables are profiled automatically. DOCX, PDF and PPTX text and available tables are extracted. PDF table detection is approximate and scanned PDFs require OCR before import. Spreadsheet formulas use saved results. Use **Export PDF** in the workspace header for a report of the current view. Reports include a preview of visible records.

Select measures, groups, periods and filters to update the view. Use **Column settings** to review roles and aggregation. **Local AI** optionally downloads an open model for semantic suggestions. No paid inference API is required. The model processes column names on the device.

The browser limits each table to 5 million cells, 256 columns and 1,048,576 rows. Available memory and storage also apply. The optional Shark Tank archive loads only when opened from the navigation.

## Build and publish

~~~sh
npm ci
npm test
npm run build:web
~~~

The static build is written to `dist/`. GitHub Actions tests and publishes `main` to GitHub Pages. Each build generates a versioned service worker for app-shell caching and updates. A pending update is applied when the user selects **Update available**. The local development server is available with `npm start`. Do not expose it publicly.

Folder watching requires browser support and an open tab. Continuous unattended processing and shared workspaces require a separately hosted service. Browser storage can be cleared by the browser or user.

## Development notes

See [workspace architecture](docs/UNIVERSAL-WORKSPACE.md) and [research notes](docs/RESEARCH.md). MIT license. Dependencies retain their respective licenses.
