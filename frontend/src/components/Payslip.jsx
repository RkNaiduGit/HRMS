import { useRef } from 'react';
import { X, Printer, Building2 } from 'lucide-react';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

const PAYSLIP_STYLES = `
  .payslip-container { font-family: 'Segoe UI', Arial, sans-serif; background:#fff; color:#1e293b; text-align: left; }
  .payslip-container * { box-sizing:border-box; }
  .payslip-container p, .payslip-container h1, .payslip-container h2, .payslip-container h3, .payslip-container h4 { margin: 0; padding: 0; }
  .payslip { max-width:780px; margin:0 auto; padding:32px; }
  .ps-header { display:flex; justify-content:space-between; align-items:flex-start; padding-bottom:20px; border-bottom:3px solid #6366f1; margin-bottom:24px; }
  .ps-logo { display:flex; align-items:center; gap:12px; }
  .ps-logo-icon { width:48px;height:48px;background:#6366f1;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:22px;font-weight:900; }
  .ps-company h1 { font-size:22px;font-weight:800;color:#0f172a; }
  .ps-company p { font-size:12px;color:#64748b;margin-top:2px; }
  .ps-meta { text-align:right; }
  .ps-meta h2 { font-size:18px;font-weight:700;color:#6366f1;letter-spacing:1px;text-transform:uppercase; }
  .ps-meta p { font-size:12px;color:#64748b;margin-top:4px; }
  .ps-period { background:#f1f5f9;border-radius:8px;padding:12px 16px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center; }
  .ps-period-label { font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.7px; }
  .ps-period-value { font-size:16px;font-weight:700;color:#0f172a; }
  .ps-period-status { background:#dcfce7;color:#15803d;padding:4px 12px;border-radius:20px;font-size:12px;font-weight:700; }
  .ps-period-status.pending { background:#fef9c3;color:#a16207; }
  .ps-period-status.hold { background:#fee2e2;color:#b91c1c; }
  .ps-details { display:grid;grid-template-columns:1fr 1fr;gap:0;margin-bottom:24px; text-align: left; }
  .ps-section { padding:16px; }
  .ps-section:first-child { border-right:1px solid #e2e8f0; }
  .ps-section h3 { font-size:11px;color:#6366f1;text-transform:uppercase;letter-spacing:.8px;font-weight:700;margin-bottom:12px; }
  .ps-field { display:flex;justify-content:space-between;margin-bottom:8px; }
  .ps-field-label { font-size:12px;color:#64748b; }
  .ps-field-value { font-size:12px;font-weight:600;color:#1e293b; text-align: right; }
  .ps-breakdown { border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;margin-bottom:24px; text-align: left; }
  .ps-breakdown-header { display:grid;grid-template-columns:1fr 1fr 1fr;background:#f8fafc;padding:10px 16px; }
  .ps-breakdown-header span { font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.6px; }
  .ps-breakdown-header span:last-child { text-align:right; }
  .ps-breakdown-row { display:grid;grid-template-columns:1fr 1fr 1fr;padding:12px 16px;border-top:1px solid #f1f5f9; }
  .ps-breakdown-row span { font-size:13px;color:#374151; }
  .ps-breakdown-row span:last-child { text-align:right;font-weight:600; }
  .ps-breakdown-row.positive span:last-child { color:#15803d; }
  .ps-breakdown-row.negative span:last-child { color:#dc2626; }
  .ps-net { background:#6366f1;color:#fff;display:flex;justify-content:space-between;align-items:center;padding:16px 20px;border-radius:8px;margin-bottom:24px; text-align: left; }
  .ps-net-label { font-size:14px;font-weight:600;opacity:.9; }
  .ps-net-value { font-size:24px;font-weight:800; }
  .ps-footer { border-top:1px solid #e2e8f0;padding-top:16px;display:flex;justify-content:space-between;align-items:flex-end; text-align: left; }
  .ps-footer small { font-size:11px;color:#94a3b8; }
  .ps-sign { text-align:center; }
  .ps-sign-line { width:140px;border-bottom:1px solid #94a3b8;margin:0 auto 6px; }
  .ps-sign small { font-size:11px;color:#64748b; }
`;

export default function Payslip({ salary, employee, onClose }) {
  const printRef = useRef();

  const handlePrint = () => {
    const content = printRef.current.innerHTML;
    const printWindow = window.open('', '_blank', 'width=900,height=700');
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Payslip – ${employee?.first_name} ${employee?.last_name} – ${MONTHS[(salary?.month || 1) - 1]} ${salary?.year}</title>
          <style>
            * { margin:0; padding:0; box-sizing:border-box; }
            body { background:#fff; margin:0; padding:0; }
            ${PAYSLIP_STYLES}
            @media print { body { margin:0; } .payslip { padding:16px; } }
          </style>
        </head>
        <body class="payslip-container">${content}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 400);
  };

  const fmt = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  const gross = (Number(salary?.basic) + Number(salary?.allowances || 0)).toFixed(2);
  const period = `${MONTHS[(salary?.month || 1) - 1]} ${salary?.year}`;
  const statusClass = salary?.payment_status === 'Paid' ? '' : salary?.payment_status === 'On Hold' ? 'hold' : 'pending';

  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal" style={{ maxWidth: 700 }} onClick={e => e.stopPropagation()}>
        {/* Modal header */}
        <div className="modal-header">
          <span className="modal-title">Payslip Preview</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={handlePrint}>
              <Printer size={14} /> Print / Save PDF
            </button>
            <button className="btn-close" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        {/* Payslip body (this div gets printed) */}
        <div className="modal-body" style={{ padding: 0 }}>
          <style>{PAYSLIP_STYLES}</style>
          <div ref={printRef} className="payslip payslip-container" style={{ fontFamily: 'inherit' }}>
            {/* Header */}
            <div className="ps-header">
              <div className="ps-logo">
                <div className="ps-logo-icon">H</div>
                <div className="ps-company">
                  <h1>HRMS Corporation</h1>
                  <p>Human Resources Management System</p>
                </div>
              </div>
              <div className="ps-meta">
                <h2>Pay Slip</h2>
                <p>Payroll Period: {period}</p>
              </div>
            </div>

            {/* Period banner */}
            <div className="ps-period">
              <div>
                <div className="ps-period-label">Salary Period</div>
                <div className="ps-period-value">{period}</div>
              </div>
              <div>
                <div className="ps-period-label">Employee Code</div>
                <div className="ps-period-value">{employee?.emp_code || '—'}</div>
              </div>
              <div>
                <div className="ps-period-label">Date of Payment</div>
                <div className="ps-period-value">
                  {salary?.paid_on ? new Date(salary.paid_on).toLocaleDateString('en-IN') : '—'}
                </div>
              </div>
              <span className={`ps-period-status ${statusClass}`}>{salary?.payment_status}</span>
            </div>

            {/* Employee + Company Details */}
            <div className="ps-details">
              <div className="ps-section">
                <h3>Employee Details</h3>
                <div className="ps-field"><span className="ps-field-label">Name</span><span className="ps-field-value">{employee?.first_name} {employee?.last_name}</span></div>
                <div className="ps-field"><span className="ps-field-label">Department</span><span className="ps-field-value">{employee?.department_name || salary?.department_name || '—'}</span></div>
                <div className="ps-field"><span className="ps-field-label">Designation</span><span className="ps-field-value">{employee?.position || salary?.position || '—'}</span></div>
                <div className="ps-field"><span className="ps-field-label">Join Date</span><span className="ps-field-value">{employee?.join_date ? new Date(employee.join_date).toLocaleDateString('en-IN') : '—'}</span></div>
              </div>
              <div className="ps-section">
                <h3>Payroll Details</h3>
                <div className="ps-field"><span className="ps-field-label">Pay Period</span><span className="ps-field-value">{period}</span></div>
                <div className="ps-field"><span className="ps-field-label">Working Days</span><span className="ps-field-value">—</span></div>
                <div className="ps-field"><span className="ps-field-label">Payment Mode</span><span className="ps-field-value">Bank Transfer</span></div>
                <div className="ps-field"><span className="ps-field-label">PAN / Tax ID</span><span className="ps-field-value">—</span></div>
              </div>
            </div>

            {/* Earnings & Deductions */}
            <div className="ps-breakdown">
              <div className="ps-breakdown-header">
                <span>Description</span>
                <span>Type</span>
                <span>Amount</span>
              </div>
              <div className="ps-breakdown-row positive">
                <span>Basic Salary</span><span>Earning</span><span>{fmt(salary?.basic)}</span>
              </div>
              {Number(salary?.allowances) > 0 && (
                <div className="ps-breakdown-row positive">
                  <span>Allowances</span><span>Earning</span><span>{fmt(salary?.allowances)}</span>
                </div>
              )}
              <div className="ps-breakdown-row" style={{ background: '#fafafa' }}>
                <span style={{ fontWeight: 700 }}>Gross Earnings</span><span></span><span style={{ fontWeight: 700, textAlign: 'right' }}>{fmt(gross)}</span>
              </div>
              {Number(salary?.deductions) > 0 && (
                <div className="ps-breakdown-row negative">
                  <span>Total Deductions</span><span>Deduction</span><span>-{fmt(salary?.deductions)}</span>
                </div>
              )}
            </div>

            {/* Net Salary */}
            <div className="ps-net">
              <span className="ps-net-label">NET PAY (Take Home)</span>
              <span className="ps-net-value">{fmt(salary?.net_salary)}</span>
            </div>

            {/* Footer */}
            <div className="ps-footer">
              <div>
                <small>This is a system-generated payslip and does not require a signature.</small><br />
                <small>Generated on: {new Date().toLocaleString('en-IN')}</small>
              </div>
              <div className="ps-sign">
                <div className="ps-sign-line"></div>
                <small>Authorised Signatory</small>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
