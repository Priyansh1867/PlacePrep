import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseStudentSpreadsheet, studentImportPayload } from '../services/studentRegistrationService.js';

test('sparse headers and unrelated columns are ignored; supported optional data survives', async () => {
  const headers = ['Father Name', , 'College Email Address *', 'Branch *', 'Student Full Name *', 'Current CGPA *', 'University Roll Number *', 'Graduation Batch *', 'Mobile Number (Optional)', 'Class 10 Percentage (Optional)', 'Class 12 Percentage (Optional)', 'University Registration Number (Optional)', 'Role'];
  const rows = [headers, ['Ignore this', '', 'new@college.edu', 'CSE', 'New Student', 8.2, 'R900', 2027, '9876543210', 92, 88, 'REG900', 'admin']];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Students');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  const result = await parseStudentSpreadsheet({ name: 'students.xlsx', size: buffer.length, arrayBuffer: async () => buffer }, []);
  assert.equal(result.error, undefined);
  assert.equal(result.summary.validRows, 1);
  const data = studentImportPayload(result.rows[0]);
  assert.equal(data.name, 'New Student'); assert.equal(data.phone, '9876543210');
  assert.equal(data.registrationNumber, 'REG900'); assert.equal(data.tenthPercentage, 92); assert.equal(data.twelfthPercentage, 88);
  assert.equal(data.role, undefined); assert.equal(data.fatherName, undefined);
});

test('required-only file registers without optional columns or unrelated-only rows', async () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['Name', 'Email', 'Roll No', 'Batch', 'Branch', 'CGPA', 'Notes'],
    ['New Student', 'new@college.edu', 'R900', 2027, 'CSE', 8.2, 'Ignore'],
    ['', '', '', '', '', '', 'Unrelated note']
  ]), 'Students');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  const result = await parseStudentSpreadsheet({ name: 'students.xlsx', size: buffer.length, arrayBuffer: async () => buffer }, []);
  assert.equal(result.summary.totalRows, 1); assert.equal(result.summary.validRows, 1);
  const payload = studentImportPayload(result.rows[0]);
  assert.equal(payload.phone, undefined); assert.equal(payload.tenthPercentage, undefined);
  assert.equal(payload.registrationNumber, undefined);
});

test('master sheet aliases use college email, RTU roll, AI&DS and percentage conversion with confirmed batch', async () => {
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
    ['RTU Roll No', 'Name of Student', 'College E-Mail', 'EMAIL ID (Personal)', 'Branch', 'B.Tech Aggregate (Percentage = Grade *10)', 'Contact No', '10th Percentage', '12th Percentage'],
    ['R01', 'First Student', 'first@college.edu', 'ignore@personal.edu', 'AI&DS', 85.6, '9876543210', 90, 88],
    ['R02', 'Second Student', 'second@college.edu', 'ignore2@personal.edu', 'AI&DS', 7.2]
  ]), 'Master');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  const result = await parseStudentSpreadsheet({ name: 'master.xlsx', size: buffer.length, arrayBuffer: async () => buffer }, [], { graduationBatch: '2027' });
  assert.equal(result.summary.validRows, 1); assert.equal(result.summary.invalidRows, 1);
  const payload = studentImportPayload(result.rows[0]);
  assert.equal(payload.email, 'first@college.edu'); assert.equal(payload.rollNumber, 'R01');
  assert.equal(payload.cgpa, 8.56); assert.equal(payload.graduationBatch, '2027');
  assert.equal(payload.branch, 'Artificial Intelligence and Data Science'); assert.equal(payload.phone, '9876543210');
  assert.match(result.rows[1].issue, /appears to contain CGPA/);
});
