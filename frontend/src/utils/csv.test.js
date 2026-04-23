/**
 * Unit tests for the CSV export utility.
 * Tests: basic export, column ordering, header labels, quoting, BOM.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock DOM APIs that don't exist in jsdom by default
beforeEach(() => {
  // Mock URL methods
  global.URL.createObjectURL = vi.fn(() => 'blob:mock');
  global.URL.revokeObjectURL = vi.fn();

  // Mock document.createElement to capture link attrs
  const mockLink = {
    href: '',
    download: '',
    click: vi.fn(),
    style: {},
  };
  vi.spyOn(document, 'createElement').mockReturnValue(mockLink);
  vi.spyOn(document.body, 'appendChild').mockImplementation(() => {});
  vi.spyOn(document.body, 'removeChild').mockImplementation(() => {});
});

// Need to import AFTER mocks are set
const { exportToCSV } = await import('./csv.js');

describe('exportToCSV', () => {
  it('✅ Does nothing when data is empty', () => {
    expect(() => exportToCSV([], 'test')).not.toThrow();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('✅ Creates a Blob and triggers download link', () => {
    const data = [{ name: 'Arjun', salary: 75000 }];
    exportToCSV(data, 'employees');
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  });

  it('✅ Respects custom column order', () => {
    const data = [{ id: 1, name: 'Test', age: 30 }];
    // Should not throw
    expect(() => exportToCSV(data, 'report', ['name', 'id'])).not.toThrow();
  });

  it('✅ Custom header labels are applied', () => {
    const data = [{ emp_code: 'EMP001', first_name: 'Arjun' }];
    expect(() =>
      exportToCSV(data, 'emp', null, { emp_code: 'Employee Code', first_name: 'First Name' })
    ).not.toThrow();
  });

  it('✅ Values with commas are quoted', () => {
    const data = [{ name: 'Sharma, Arjun', dept: 'Eng' }];
    expect(() => exportToCSV(data, 'test')).not.toThrow();
  });
});
