-- HRMS Database Schema
-- (Database creation is managed via Hostinger hPanel)

-- Roles
CREATE TABLE IF NOT EXISTS roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name ENUM('super_admin','hr_manager','employee') UNIQUE NOT NULL
);

-- Users (auth accounts)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_id INT NOT NULL,
  employee_id INT DEFAULT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (role_id) REFERENCES roles(id)
);

-- Departments
CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  manager_name VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Employees (PII fields stored encrypted)
CREATE TABLE IF NOT EXISTS employees (
  id INT AUTO_INCREMENT PRIMARY KEY,
  emp_code VARCHAR(20) UNIQUE NOT NULL,
  first_name VARCHAR(50) NOT NULL,
  last_name VARCHAR(50) NOT NULL,
  email TEXT NOT NULL,           -- AES-256 encrypted
  phone TEXT,                    -- AES-256 encrypted
  national_id TEXT,              -- AES-256 encrypted
  department_id INT,
  position VARCHAR(100),
  salary DECIMAL(12,2),
  join_date DATE,
  status ENUM('Active','Inactive','On Leave') DEFAULT 'Active',
  face_descriptor TEXT DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL
);

-- Attendance
CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  date DATE NOT NULL,
  check_in TIME,
  check_out TIME,
  status ENUM('Present','Absent','Late','Half Day','Holiday') DEFAULT 'Present',
  location VARCHAR(255) DEFAULT NULL,
  ip_address VARCHAR(45) DEFAULT NULL,
  image_path VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  UNIQUE KEY unique_attendance (employee_id, date)
);

-- Leaves
CREATE TABLE IF NOT EXISTS leaves (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  leave_type ENUM('Annual','Sick','Casual','Maternity','Paternity','Emergency','Unpaid') NOT NULL,
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  reason TEXT,                   -- AES-256 encrypted
  status ENUM('Pending','Approved','Rejected') DEFAULT 'Pending',
  applied_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE
);

-- Salary (all monetary fields encrypted)
CREATE TABLE IF NOT EXISTS salary (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  month TINYINT NOT NULL,
  year INT NOT NULL,
  basic TEXT NOT NULL,           -- AES-256 encrypted
  allowances TEXT DEFAULT NULL,  -- AES-256 encrypted
  deductions TEXT DEFAULT NULL,  -- AES-256 encrypted
  net_salary TEXT NOT NULL,      -- AES-256 encrypted
  paid_on DATETIME DEFAULT NULL,
  payment_status ENUM('Pending','Paid','On Hold') DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
  UNIQUE KEY unique_salary (employee_id, month, year)
);

-- -----------------------------------------------
-- Seed Data
-- -----------------------------------------------

-- Roles
INSERT IGNORE INTO roles (name) VALUES ('super_admin'), ('hr_manager'), ('employee');

-- Departments
INSERT IGNORE INTO departments (name, description, manager_name) VALUES
('Engineering',    'Software development and infrastructure', 'John Smith'),
('Human Resources','People management and recruitment',       'Sarah Johnson'),
('Finance',        'Accounting, budgeting and payroll',       'Michael Chen'),
('Marketing',      'Brand management and campaigns',          'Emily Davis'),
('Operations',     'Logistics and day-to-day operations',     'Robert Wilson');

-- Default admin user (password: Admin@123)
INSERT IGNORE INTO users (name, email, password_hash, role_id) VALUES
('Super Admin', 'admin@hrms.com',
 '$2b$10$D0zT9OPARNKVyWwJFtawReWu6q3FTP9/.dhg2BfoJnkqf1/xAzlK2', 1);

-- HR Manager (password: Hr@12345)
INSERT IGNORE INTO users (name, email, password_hash, role_id) VALUES
('HR Manager', 'hr@hrms.com',
 '$2b$10$W8grugXa8UwMDgZ1NszOleTENtWLgU0csoPpFBt8aa2GH2AP8zB4y', 2);
