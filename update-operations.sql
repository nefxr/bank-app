-- Обновление структуры для существующей базы "bank":
-- новые типы операций (перевод другому клиенту, оплата услуг, начисление процентов).
-- Выполните этот файл в phpMyAdmin, если база уже создана старой версией bank.sql.

ALTER TABLE operations
  MODIFY op_type ENUM('deposit', 'withdrawal', 'transfer', 'transfer_client', 'payment', 'interest') NOT NULL;
