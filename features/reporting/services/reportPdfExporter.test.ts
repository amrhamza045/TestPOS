import { buildReportPdfHtml, parseCsvRows } from './reportPdfExporter';

describe('reportPdfExporter', () => {
  it('parses quoted CSV rows correctly', () => {
    const csv = 'Section,Label,Value\nSummary,"Total, Sales",120.50\nSummary,"Quoted ""Note""",10';
    const rows = parseCsvRows(csv);
    expect(rows).toEqual([
      ['Section', 'Label', 'Value'],
      ['Summary', 'Total, Sales', '120.50'],
      ['Summary', 'Quoted "Note"', '10'],
    ]);
  });

  it('builds RTL Arabic HTML with escaped values', () => {
    const html = buildReportPdfHtml({
      title: 'تقرير المبيعات <test>',
      subtitle: '2026-12-24',
      csv: 'Section,Label\nSummary,مبيعات',
      filename: 'sales-report.csv',
      language: 'ar',
      isRtl: true,
      generatedLabel: 'تاريخ الإنشاء',
    });

    expect(html).toContain('lang="ar" dir="rtl"');
    expect(html).toContain('تقرير المبيعات &lt;test&gt;');
    expect(html).toContain('<td>مبيعات</td>');
    expect(html).toContain('تاريخ الإنشاء');
  });
});
