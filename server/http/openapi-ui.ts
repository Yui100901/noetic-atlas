/** Swagger UI is served independently of the main application. Use a theme
 * asset so the API explorer also works in offline desktop builds. */
export const docsTheme = {
  title: 'Noetic Atlas API',
  css: [
    {
      filename: 'noetic.css',
      content: String.raw`
.swagger-ui .info .title,
.swagger-ui .opblock-tag,
.swagger-ui .opblock .opblock-summary-path,
.swagger-ui .opblock-description-wrapper { overflow-wrap: anywhere; }
.swagger-ui .servers label { margin-right: 0; }
.swagger-ui .servers select { margin-right: 0; }
.swagger-ui .opblock .opblock-section-header { gap: 10px; flex-wrap: wrap; }
.swagger-ui .opblock .tab-header .tab-item { min-width: max-content; }
.swagger-ui .opblock .tab-item .opblock-title { padding-inline: 8px; }
.swagger-ui .opblock .try-out__btn { white-space: nowrap; }
@media (max-width: 760px) {
  .swagger-ui .wrapper { padding-inline: 12px; }
  .swagger-ui .topbar .topbar-wrapper {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 8px;
  }
  .swagger-ui .topbar .link img { height: 28px; }
  .swagger-ui .topbar .dark-mode-toggle { grid-area: 1 / 2; }
  .swagger-ui .topbar .download-url-wrapper { grid-column: 1 / -1; max-width: none; }
  .swagger-ui .topbar .download-url-wrapper .select-label { max-width: none; }
  .swagger-ui .topbar .download-url-wrapper .select-label span {
    flex: 0 0 auto;
    text-align: left;
    font-size: 14px;
  }
  .swagger-ui .info { margin-block: 24px; }
  .swagger-ui .info .title { font-size: 26px; }
  .swagger-ui .info .title > span { display: inline-block; }
  .swagger-ui .info p,
  .swagger-ui .opblock-description-wrapper p { line-height: 1.5; }
  .swagger-ui .scheme-container { padding-block: 14px; margin-bottom: 12px; }
  .swagger-ui .opblock-tag { font-size: 18px; padding: 10px 6px; }
  .swagger-ui .opblock .opblock-summary-method { min-width: 58px; font-size: 12px; }
  .swagger-ui .opblock .opblock-summary-control { min-width: 0; }
  .swagger-ui .opblock .opblock-section-header,
  .swagger-ui .opblock-description-wrapper,
  .swagger-ui .responses-inner,
  .swagger-ui .table-container,
  .swagger-ui .opblock-body .opblock-title_normal { padding: 12px; }
  .swagger-ui .opblock .opblock-section-header .btn { padding-inline: 10px; }
  .swagger-ui .opblock .responses-table,
  .swagger-ui .opblock .parameters { display: block; }
  .swagger-ui .opblock :is(.responses-table, .parameters) :is(thead, tbody) { display: block; }
  .swagger-ui .opblock :is(.responses-table, .parameters) tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: start;
    border-bottom: 1px solid #80808045;
    padding-block: 10px;
  }
  .swagger-ui .opblock :is(.responses-table, .parameters) :is(td, th) {
    width: auto;
    min-width: 0;
    padding: 2px 0;
    border: none;
    overflow-wrap: anywhere;
  }
  .swagger-ui .opblock .response-col_description,
  .swagger-ui .opblock .parameters-col_description { grid-area: 2 / 1 / 3 / -1; }
  .swagger-ui .opblock .parameters-col_name { grid-column: 1 / -1; }
  .swagger-ui .opblock .responses-inner select,
  .swagger-ui .opblock .parameters :is(input, select, textarea) { max-width: 100%; }
  .swagger-ui .opblock .model-example pre { overflow-x: auto; }
}
`,
    },
  ],
};

// Swagger's bundled SVG inserts this exact two-rule logo stylesheet. Allow
// only its hash. Keep the plugin's remaining CSP directives intact.
export function docsCsp(header: string) {
  return header.replace(
    "style-src 'self'",
    "style-src 'self' 'sha256-RL3ie0nH+Lzz2YNqQN83mnU0J1ot4QL7b99vMdIX99w='",
  );
}
