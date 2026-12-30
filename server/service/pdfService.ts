import PDFDocument from 'pdfkit';
import type { PayrollEntity } from '../entity/types.ts';
import { Money } from '../security/crypto.ts';

export function buildPayslipPdf(payroll: PayrollEntity): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const primary = '#0F172A';
    const accent = '#1D4ED8';
    const muted = '#475569';
    const border = '#CBD5E1';

    // Header
    doc.fillColor(accent).fontSize(11).font('Helvetica-Bold').text('PEOPLELEDGER', 48, 48);
    doc.fillColor(primary).fontSize(22).font('Helvetica-Bold').text('Employee Payslip', 48, 66);
    doc
      .fillColor(muted)
      .fontSize(10)
      .font('Helvetica')
      .text(`Pay Period: ${payroll.payroll_month}   |   Status: ${payroll.status}`, 48, 96);

    doc
      .fillColor(muted)
      .fontSize(9)
      .text(`Generated: ${new Date().toISOString().slice(0, 10)}`, 400, 66, {
        width: 147,
        align: 'right',
      });

    doc.moveTo(48, 122).lineTo(547, 122).strokeColor(border).lineWidth(1).stroke();

    // Employee Summary Block
    const topY = 140;
    doc.fillColor(muted).fontSize(9).font('Helvetica-Bold').text('EMPLOYEE NAME', 48, topY);
    doc
      .fillColor(primary)
      .fontSize(12)
      .font('Helvetica-Bold')
      .text(payroll.employee_name || 'Employee', 48, topY + 14);

    doc.fillColor(muted).fontSize(9).font('Helvetica-Bold').text('EMPLOYEE CODE', 240, topY);
    doc
      .fillColor(primary)
      .fontSize(11)
      .font('Helvetica')
      .text(payroll.employee_code || '-', 240, topY + 14);

    doc.fillColor(muted).fontSize(9).font('Helvetica-Bold').text('DEPARTMENT', 380, topY);
    doc
      .fillColor(primary)
      .fontSize(11)
      .font('Helvetica')
      .text(payroll.department_name || '-', 380, topY + 14);

    doc.fillColor(muted).fontSize(9).font('Helvetica-Bold').text('ROLE', 48, topY + 46);
    doc
      .fillColor(primary)
      .fontSize(11)
      .font('Helvetica')
      .text(payroll.job_title || '-', 48, topY + 60);

    if (payroll.finalized_at) {
      doc.fillColor(muted).fontSize(9).font('Helvetica-Bold').text('FINALIZED ON', 380, topY + 46);
      doc
        .fillColor(primary)
        .fontSize(11)
        .font('Helvetica')
        .text(payroll.finalized_at.slice(0, 10), 380, topY + 60);
    }

    // Breakdown Table
    let y = 250;
    doc.rect(48, y, 499, 28).fill('#F1F5F9');
    doc.fillColor(primary).fontSize(9).font('Helvetica-Bold');
    doc.text('COMPONENT', 60, y + 10);
    doc.text('CATEGORY', 290, y + 10);
    doc.text('AMOUNT (USD)', 430, y + 10, { width: 105, align: 'right' });

    y += 38;
    const rows: Array<{ label: string; category: string; amount: string; negative?: boolean }> = [
      { label: 'Basic Salary', category: 'Earnings', amount: Money.formatCurrency(payroll.basic_salary_cents) },
      { label: 'Allowances', category: 'Earnings', amount: Money.formatCurrency(payroll.allowances_cents) },
      { label: 'Bonuses', category: 'Earnings', amount: Money.formatCurrency(payroll.bonus_total_cents) },
      { label: 'Incentives', category: 'Earnings', amount: Money.formatCurrency(payroll.incentive_total_cents) },
      { label: 'Cash Perks (Included in Pay)', category: 'Earnings', amount: Money.formatCurrency(payroll.cash_perks_total_cents) },
      { label: 'Deductions', category: 'Deductions', amount: `- ${Money.formatCurrency(payroll.deductions_cents)}`, negative: true },
    ];

    for (const row of rows) {
      doc.fillColor(primary).fontSize(10).font('Helvetica').text(row.label, 60, y);
      doc.fillColor(muted).fontSize(10).text(row.category, 290, y);
      doc
        .fillColor(row.negative ? '#B91C1C' : primary)
        .font('Helvetica-Bold')
        .text(row.amount, 430, y, { width: 105, align: 'right' });
      y += 28;
      doc.moveTo(48, y - 6).lineTo(547, y - 6).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
    }

    // Net Pay Highlight Box
    y += 14;
    doc.rect(48, y, 499, 52).fill('#0F172A');
    doc.fillColor('#94A3B8').fontSize(9).font('Helvetica-Bold').text('NET PAYABLE', 64, y + 12);
    doc
      .fillColor('#FFFFFF')
      .fontSize(20)
      .font('Helvetica-Bold')
      .text(Money.formatCurrency(payroll.net_pay_cents), 320, y + 14, {
        width: 210,
        align: 'right',
      });

    // Informational Non-Cash Perks note
    y += 74;
    if (payroll.non_cash_perks_total_cents > 0) {
      doc
        .fillColor(muted)
        .fontSize(9.5)
        .font('Helvetica')
        .text(
          `Informational only: Non-cash perks valued at ${Money.formatCurrency(payroll.non_cash_perks_total_cents)} are excluded from Net Payable.`,
          48,
          y,
          { width: 499 },
        );
      y += 26;
    }

    doc
      .fillColor(muted)
      .fontSize(9)
      .font('Helvetica')
      .text(
        'Formula: Net Pay = Basic Salary + Allowances + Bonuses + Incentives + Cash Perks - Deductions.',
        48,
        y,
      );

    // Footer
    doc.moveTo(48, 760).lineTo(547, 760).strokeColor(border).lineWidth(0.5).stroke();
    doc
      .fillColor('#64748B')
      .fontSize(8.5)
      .text(
        'This is a computer-generated payslip from PeopleLedger Employee Management System.',
        48,
        772,
        { align: 'center', width: 499 },
      );

    doc.end();
  });
}
