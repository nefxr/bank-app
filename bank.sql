-- =====================================================
-- База данных "bank" для веб-приложения учёта счетов,
-- операций, кредитов, депозитов и финансовой отчётности.
-- СУБД: MySQL / MariaDB (phpMyAdmin)
-- =====================================================

CREATE DATABASE IF NOT EXISTS bank
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE bank;

-- Таблица "clients" (клиенты и сотрудники банка)
CREATE TABLE IF NOT EXISTS clients (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  last_name   VARCHAR(100) NOT NULL,
  first_name  VARCHAR(100) NOT NULL,
  email       VARCHAR(150) NOT NULL,
  password    VARCHAR(255) NOT NULL,
  role        ENUM('client', 'employee') NOT NULL DEFAULT 'client',
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_clients_email (email)
) ENGINE = InnoDB;

-- Таблица "accounts" (счета клиентов)
CREATE TABLE IF NOT EXISTS accounts (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  client_id      INT UNSIGNED NOT NULL,
  account_number VARCHAR(20) NOT NULL,
  currency       VARCHAR(3) NOT NULL DEFAULT 'RUB',
  balance        DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  opened_at      DATE NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_accounts_number (account_number),
  KEY idx_accounts_client_id (client_id),
  CONSTRAINT fk_accounts_client
    FOREIGN KEY (client_id) REFERENCES clients (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB;

-- Таблица "operations" (операции по счетам)
CREATE TABLE IF NOT EXISTS operations (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  account_id  INT UNSIGNED NOT NULL,
  op_type     ENUM('deposit', 'withdrawal', 'transfer', 'transfer_client', 'payment', 'interest') NOT NULL,
  amount      DECIMAL(15, 2) NOT NULL,
  op_date     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  description VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_operations_account_id (account_id),
  KEY idx_operations_op_date (op_date),
  CONSTRAINT fk_operations_account
    FOREIGN KEY (account_id) REFERENCES accounts (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB;

-- Таблица "credits" (заявки на кредиты)
CREATE TABLE IF NOT EXISTS credits (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  client_id    INT UNSIGNED NOT NULL,
  product_name VARCHAR(100) NOT NULL,
  amount       DECIMAL(15, 2) NOT NULL,
  term_months  INT UNSIGNED NOT NULL,
  rate         DECIMAL(5, 2) NOT NULL,
  status       ENUM('new', 'approved', 'rejected') NOT NULL DEFAULT 'new',
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_credits_client_id (client_id),
  CONSTRAINT fk_credits_client
    FOREIGN KEY (client_id) REFERENCES clients (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB;

-- Таблица "deposits" (заявки на депозиты)
CREATE TABLE IF NOT EXISTS deposits (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  client_id    INT UNSIGNED NOT NULL,
  product_name VARCHAR(100) NOT NULL,
  amount       DECIMAL(15, 2) NOT NULL,
  term_months  INT UNSIGNED NOT NULL,
  rate         DECIMAL(5, 2) NOT NULL,
  status       ENUM('new', 'approved', 'rejected') NOT NULL DEFAULT 'new',
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_deposits_client_id (client_id),
  CONSTRAINT fk_deposits_client
    FOREIGN KEY (client_id) REFERENCES clients (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE = InnoDB;

-- =====================================================
-- Тестовые данные
-- Пароль для всех учётных записей: 123456
-- =====================================================

INSERT INTO clients (last_name, first_name, email, password, role) VALUES
  ('Иванов',  'Иван',    'client@bank.ru',  '$2y$10$fcqt4EMWscPchmiG2KoXd.RzF66GxjypDSi5hDonI1BcCpuc2fH3u', 'client'),
  ('Петрова', 'Мария',   'maria@bank.ru',   '$2y$10$fcqt4EMWscPchmiG2KoXd.RzF66GxjypDSi5hDonI1BcCpuc2fH3u', 'client'),
  ('Сидоров', 'Алексей', 'sidorov@bank.ru', '$2y$10$fcqt4EMWscPchmiG2KoXd.RzF66GxjypDSi5hDonI1BcCpuc2fH3u', 'client'),
  ('Колегова','Анна',    'employee@bank.ru','$2y$10$fcqt4EMWscPchmiG2KoXd.RzF66GxjypDSi5hDonI1BcCpuc2fH3u', 'employee');

INSERT INTO accounts (client_id, account_number, currency, balance, opened_at) VALUES
  (1, '40817810000000000001', 'RUB', 150000.00, '2025-01-15'),
  (1, '40817810000000000002', 'USD', 2500.00,   '2025-03-02'),
  (2, '40817810000000000003', 'RUB', 87400.50,  '2025-02-10'),
  (3, '40817810000000000004', 'EUR', 4100.00,   '2025-04-21'),
  (3, '40817810000000000005', 'RUB', 5000.00,   '2025-06-05');

INSERT INTO operations (account_id, op_type, amount, op_date, description) VALUES
  (1, 'deposit',    200000.00, '2025-07-01 10:15:00', 'Пополнение зарплатного счёта'),
  (1, 'withdrawal',  50000.00, '2025-07-03 12:40:00', 'Снятие наличных в банкомате'),
  (1, 'transfer',    30000.00, '2025-07-10 09:05:00', 'Перевод на счёт М. Петровой'),
  (2, 'deposit',      3000.00, '2025-07-05 14:20:00', 'Пополнение валютного счёта'),
  (3, 'deposit',     90000.00, '2025-07-02 11:30:00', 'Пополнение счёта'),
  (3, 'withdrawal',   2600.00, '2025-07-08 16:45:00', 'Оплата услуг'),
  (4, 'deposit',      4000.00, '2025-07-04 13:00:00', 'Пополнение счёта'),
  (4, 'transfer',     1200.00, '2025-07-12 17:25:00', 'Перевод другому клиенту'),
  (5, 'deposit',      7000.00, '2025-07-06 08:50:00', 'Начисление процентов'),
  (5, 'withdrawal',   2000.00, '2025-07-14 19:10:00', 'Снятие наличных');

INSERT INTO credits (client_id, product_name, amount, term_months, rate, status) VALUES
  (1, 'Потребительский кредит', 500000.00, 36, 14.90, 'new'),
  (2, 'Автокредит',             900000.00, 60, 12.50, 'approved');

INSERT INTO deposits (client_id, product_name, amount, term_months, rate, status) VALUES
  (2, 'Вклад «Надёжный»', 300000.00, 12, 9.50, 'new'),
  (3, 'Вклад «Накопительный»', 150000.00, 6, 8.20, 'approved');
